'use client'

import { Fragment, useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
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

  if (!triggerRect) return null
  if (suggestions.length === 0 && !loading && !error && !emptyMessage) return null

  // Position the popover relative to the trigger character, clamped to the
  // viewport. Flip above the trigger when there isn't enough room below, so the
  // suggestion list stays on-screen near the bottom edge.
  const popoverMaxWidth = Math.min(320, window.innerWidth - 16)
  const left = Math.min(triggerRect.left, window.innerWidth - popoverMaxWidth - 8)
  const spaceBelow = window.innerHeight - triggerRect.bottom
  const positionAbove = spaceBelow < POPOVER_MAX_HEIGHT && triggerRect.top > spaceBelow
  const style: React.CSSProperties = {
    position: 'fixed',
    left: `${Math.max(8, left)}px`,
    zIndex: 50,
    maxWidth: `${popoverMaxWidth}px`,
    maxHeight: `${POPOVER_MAX_HEIGHT}px`,
    ...(positionAbove
      ? { bottom: `${window.innerHeight - triggerRect.top + 4}px` }
      : { top: `${triggerRect.bottom + 4}px` }),
  }

  const renderOption = (suggestion: TriggerSuggestion, index: number) => (
    <button
      key={suggestion.value}
      ref={index === selectedIndex ? selectedRef : undefined}
      type="button"
      role="option"
      aria-selected={index === selectedIndex}
      className={cn(
        'prompt-area-button text-foreground flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm',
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
          <div className="text-muted-foreground truncate text-xs">{suggestion.description}</div>
        )}
      </div>
    </button>
  )

  return (
    <div
      ref={popoverRef}
      className={cn(
        'min-w-[200px] overflow-y-auto',
        'bg-popover rounded-xl border p-2 shadow-md',
        'animate-in fade-in-0 zoom-in-95',
      )}
      style={style}
      role="listbox"
      aria-label={`${triggerChar} suggestions`}>
      {loading ? (
        <div
          role="option"
          aria-selected={false}
          className="text-muted-foreground px-3 py-2 text-sm">
          Loading suggestions...
        </div>
      ) : error ? (
        <div role="option" aria-selected={false} className="text-destructive px-3 py-2 text-sm">
          {error}
        </div>
      ) : suggestions.length === 0 && emptyMessage ? (
        <div
          role="option"
          aria-selected={false}
          className="text-muted-foreground px-3 py-2 text-sm">
          {emptyMessage}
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
