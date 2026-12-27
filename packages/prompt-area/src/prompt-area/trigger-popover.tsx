'use client'

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { joinClasses } from './join-classes'
import type { TriggerSuggestion } from './types'

type TriggerPopoverProps = {
  suggestions: TriggerSuggestion[]
  loading: boolean
  error?: string | null
  emptyMessage?: string
  selectedIndex: number
  onSelect: (suggestion: TriggerSuggestion) => void
  onDismiss: () => void
  triggerRect: DOMRect | null
  /** Called when anything on the page scrolls or the window resizes, to update `triggerRect`. */
  onScroll?: (e: Event) => void
  triggerChar: string
}

// Single source of truth for the popover height: drives both the flip-above
// calculation and the maxHeight style.
const POPOVER_MAX_HEIGHT = 240

type SuggestionGroup = {
  label?: string
  /** Index of the group's first suggestion in the flat list. */
  start: number
  items: TriggerSuggestion[]
}

/** Splits the flat list into runs with the same `group`, keeping its order. */
function groupSuggestions(suggestions: TriggerSuggestion[]): SuggestionGroup[] {
  const groups: SuggestionGroup[] = []
  suggestions.forEach((suggestion, start) => {
    const last = groups[groups.length - 1]
    if (last && last.label === suggestion.group) last.items.push(suggestion)
    else groups.push({ label: suggestion.group, start, items: [suggestion] })
  })
  return groups
}

/** The CSS `zoom` of an element, with that of its ancestors. (Safari has no `currentCSSZoom`.) */
function getZoom(el: Element | null): number {
  let zoom = 1
  for (; el; el = el.parentElement) zoom *= Number(getComputedStyle(el).zoom) || 1
  return zoom
}

/**
 * Floating popover that displays trigger suggestions.
 * Positioned relative to the trigger character location in the editor.
 */
export function TriggerPopover({
  suggestions,
  loading,
  error,
  emptyMessage,
  selectedIndex,
  onSelect,
  onDismiss,
  triggerRect,
  onScroll,
  triggerChar,
}: TriggerPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null)
  const selectedRef = useRef<HTMLButtonElement>(null)

  // Scroll selected item into view
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex])

  // Click outside to dismiss
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target
      if (popoverRef.current && target instanceof Node && !popoverRef.current.contains(target)) {
        onDismiss()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onDismiss])

  // Stay at the trigger
  useEffect(() => {
    if (!onScroll) return
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [onScroll])

  // Show the list in the browser's top layer: a dialog that is centered with a
  // transform would otherwise shift it, and `overflow: hidden` would clip it.
  // Browsers without popovers show it in place. Its DOM parent stays the same,
  // so a modal dialog still counts a click on it as a click inside.
  const [zoom, setZoom] = useState(1)
  const attach = useCallback((el: HTMLDivElement | null) => {
    popoverRef.current = el
    setZoom(getZoom(el))
    if (el?.showPopover && !el.popover) {
      el.popover = 'manual'
      el.showPopover()
    }
  }, [])

  if (!triggerRect) return null
  // Shown in place of the list
  const status = loading
    ? 'Loading suggestions...'
    : error || (suggestions.length === 0 && emptyMessage)
  if (suggestions.length === 0 && !status) return null

  // Position the popover relative to the trigger character, clamped to the
  // viewport. Flip above the trigger when there isn't enough room below, so the
  // suggestion list stays on-screen near the bottom edge.
  // Styles are multiplied by the page's CSS `zoom`, but what the browser measured
  // already includes it.
  const viewWidth = window.innerWidth / zoom
  const viewHeight = window.innerHeight / zoom
  const triggerTop = triggerRect.top / zoom
  const triggerBottom = triggerRect.bottom / zoom
  const popoverMaxWidth = Math.min(320, viewWidth - 16)
  const left = Math.min(triggerRect.left / zoom, viewWidth - popoverMaxWidth - 8)
  const spaceBelow = viewHeight - triggerBottom
  const positionAbove = spaceBelow < POPOVER_MAX_HEIGHT && triggerTop > spaceBelow
  const style: React.CSSProperties = {
    position: 'fixed',
    left: Math.max(8, left),
    zIndex: 50,
    maxWidth: popoverMaxWidth,
    maxHeight: POPOVER_MAX_HEIGHT,
    ...(positionAbove ? { bottom: viewHeight - triggerTop + 4 } : { top: triggerBottom + 4 }),
  }

  const renderOption = (suggestion: TriggerSuggestion, index: number) => (
    <button
      key={suggestion.value}
      ref={index === selectedIndex ? selectedRef : undefined}
      type="button"
      role="option"
      aria-selected={index === selectedIndex}
      className={joinClasses(
        'group/option prompt-area-button text-foreground flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm',
        // Leaves room for the group heading when scrolled to with the arrow keys.
        suggestion.group && 'scroll-mt-9',
        'hover:bg-accent cursor-pointer transition-colors',
        index === selectedIndex && 'bg-accent',
      )}
      onMouseDown={(e) => {
        e.preventDefault() // Prevent blur on the editor
        onSelect(suggestion)
      }}>
      {suggestion.icon && <span className="mt-0.5 shrink-0">{suggestion.icon}</span>}
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{suggestion.label}</div>
        {suggestion.description && (
          <div
            className={joinClasses(
              'group-hover/option:text-foreground/60 truncate text-xs',
              // The usual gray is too faint on the gray of the selected row.
              index === selectedIndex ? 'text-foreground/60' : 'text-muted-foreground',
            )}>
            {suggestion.description}
          </div>
        )}
      </div>
    </button>
  )

  return (
    <div
      ref={attach}
      className={joinClasses(
        // Undo the browser's own centering of popovers.
        'inset-auto m-0',
        'min-w-[200px] overflow-y-auto',
        'bg-popover border-border rounded-xl border p-1 shadow-md',
        'animate-in fade-in-0 zoom-in-95',
      )}
      style={style}
      role="listbox"
      aria-label={`${triggerChar} suggestions`}>
      {status ? (
        <div
          role="option"
          aria-selected={false}
          className={`${error && !loading ? 'text-destructive' : 'text-muted-foreground'} px-3 py-2 text-sm`}>
          {status}
        </div>
      ) : (
        groupSuggestions(suggestions).map(({ label, start, items }) => {
          const options = items.map((suggestion, i) => renderOption(suggestion, start + i))
          if (!label) return <Fragment key={start}>{options}</Fragment>
          return (
            <div key={start} role="group" aria-label={label}>
              <div
                aria-hidden="true"
                className="text-muted-foreground truncate px-3 pt-2 pb-1 text-xs font-medium">
                {label}
              </div>
              {options}
            </div>
          )
        })
      )}
    </div>
  )
}
