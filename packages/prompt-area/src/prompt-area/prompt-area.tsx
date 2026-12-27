'use client'

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { joinClasses, setsTextSize } from './join-classes'
import type { PromptAreaProps, PromptAreaHandle } from './types'
import { allFeatures, type PromptAreaFeatures } from './features'
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect'
import { usePromptAreaCore } from './use-prompt-area'
import { afterFocusLeaves } from './use-prompt-area-events'

/**
 * Whether the editor's rendered height is at its `max-height`. Both values are
 * read as resolved pixels (so `70dvh` and mid-transition heights are handled);
 * a `max-height` that does not resolve to pixels reports false.
 */
function isAtMaxHeight(el: HTMLElement): boolean {
  const { height, maxHeight } = getComputedStyle(el)
  if (!/^[\d.]+px$/.test(maxHeight)) return false
  // Browsers snap the used height to a fraction of a pixel (1/64 in Chromium).
  return parseFloat(height) >= parseFloat(maxHeight) - 0.1
}

/**
 * PromptArea - A lightweight rich text input with trigger support.
 *
 * Uses contentEditable to support inline chips (immutable pills) for
 * mentions, commands, and other triggered tokens. Each trigger character
 * can be configured to show a dropdown or fire a callback.
 *
 * @example
 * ```tsx
 * const [segments, setSegments] = useState<Segment[]>([])
 *
 * <PromptArea
 *   value={segments}
 *   onChange={setSegments}
 *   triggers={[
 *     { char: '@', position: 'any', mode: 'dropdown', onSearch: searchUsers },
 *     { char: '/', position: 'start', mode: 'dropdown', onSearch: searchCommands },
 *     { char: '#', position: 'any', mode: 'dropdown', onSearch: searchTags },
 *   ]}
 *   placeholder="Type a message..."
 *   onSubmit={handleSubmit}
 *   autoGrow
 * />
 * ```
 */
export const PromptArea = /* @__PURE__ */ forwardRef<PromptAreaHandle, PromptAreaProps>(
  function PromptArea(props, ref) {
    return <PromptAreaCore {...props} handleRef={ref} features={allFeatures} />
  },
)

type PromptAreaCoreProps = PromptAreaProps & {
  /** Not named `ref`: React 18 doesn't pass that to a function component. */
  handleRef: React.Ref<PromptAreaHandle>
  /** Must stay the same object. */
  features: PromptAreaFeatures
}

/** PromptArea with the given features only. See `createPromptArea`. */
export function PromptAreaCore({
  features,
  value,
  placeholder,
  className,
  disabled = false,
  minHeight = 80,
  maxHeight,
  autoFocus = false,
  autoGrow = false,
  'aria-label': ariaLabel,
  'data-test-id': dataTestId,
  images = [],
  imagePosition = 'above',
  onImagePaste,
  onFilesAdd,
  dropLabel,
  onImageRemove,
  onImageClick,
  files = [],
  filePosition = 'above',
  onFileRemove,
  onFileClick,
  uploadStatus,
  onKeyDown,
  onBlur,
  spellCheck,
  'aria-describedby': ariaDescribedBy,
  handleRef,
  // The rest is for the editor itself.
  ...editorProps
}: PromptAreaCoreProps) {
  const { suggestions: suggestionList, attachments, animatedPlaceholder } = features
  const addFiles = attachments && onFilesAdd
  const {
    editorRef,
    activeTrigger,
    suggestions,
    suggestionsLoading,
    suggestionsError,
    selectedSuggestionIndex,
    handleInput,
    handleKeyDown,
    handleClick,
    handleMouseDown,
    selectSuggestion,
    dismissTrigger,
    handle,
    triggerRect,
    placeDropdown,
    eventHandlers,
  } = usePromptAreaCore(
    {
      ...editorProps,
      value,
      disabled,
      onImagePaste: addFiles ? undefined : onImagePaste,
      onFilesAdd: disabled ? undefined : addFiles,
    },
    features,
  )

  // Expose imperative handle via ref
  useImperativeHandle(handleRef, () => handle, [handle])

  // Auto-focus on mount
  useEffect(() => {
    if (autoFocus) {
      editorRef.current?.focus()
    }
  }, [autoFocus, editorRef])

  // -----------------------------------------------------------------------
  // Auto-grow: expand on focus/input, shrink on blur
  // -----------------------------------------------------------------------

  const [isFocused, setIsFocused] = useState(false)
  const [editorHeight, setEditorHeight] = useState<number | undefined>(undefined)

  const syncHeight = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    // At the cap with overflowing content, scrollHeight already is the content
    // height, so skip the height:auto step: it lays out the whole prompt twice.
    // Still store the height, so the editor can grow if the cap is raised later.
    if (isAtMaxHeight(el)) {
      const cappedScrollHeight = el.scrollHeight
      if (cappedScrollHeight > el.clientHeight) {
        setEditorHeight(cappedScrollHeight)
        return
      }
    }
    // Temporarily set height to auto so scrollHeight reflects true content height
    el.style.height = 'auto'
    const contentHeight = el.scrollHeight
    el.style.height = `${contentHeight}px`
    setEditorHeight(contentHeight)
  }, [editorRef])

  // One height measurement per frame: the input handler and the value-change
  // effect both request a sync on every keystroke, and each measurement is a
  // forced reflow of the whole editor (the height:auto dance invalidates
  // layout, then scrollHeight reads it). Coalescing them into a single
  // pre-paint rAF callback halves the per-keystroke reflows without a
  // visible frame at a stale height.
  const heightRaf = useRef(0)
  const scheduleSyncHeight = useCallback(() => {
    if (heightRaf.current) return
    heightRaf.current = requestAnimationFrame(() => {
      heightRaf.current = 0
      syncHeight()
    })
  }, [syncHeight])

  // A layout effect, so the pending measurement is gone before the next frame:
  // run after the editor closed, it writes a height that React never corrects.
  useIsomorphicLayoutEffect(() => {
    return () => {
      cancelAnimationFrame(heightRaf.current)
      // Clear the guard too: StrictMode's dev double-mount runs this
      // cleanup and re-runs the effect on the same component instance, and
      // a stale id would latch scheduleSyncHeight closed forever.
      heightRaf.current = 0
    }
  }, [isFocused])

  const handleFocus = () => {
    if (!autoGrow) return
    setIsFocused(true)
    syncHeight()
  }

  const handleInputWithGrow = () => {
    handleInput()
    if (autoGrow && isFocused) {
      scheduleSyncHeight()
    }
  }

  // Re-measure on value changes (chip insertion, undo/redo, programmatic updates)
  useEffect(() => {
    if (autoGrow && isFocused) {
      scheduleSyncHeight()
    }
  }, [value, autoGrow, isFocused, scheduleSyncHeight])

  // Re-measure when the width changes, because the text wraps differently
  useIsomorphicLayoutEffect(() => {
    const el = editorRef.current
    if (!autoGrow || !isFocused || !el || !window.ResizeObserver) return
    let width = el.offsetWidth
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === width) return
      width = el.offsetWidth
      scheduleSyncHeight()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [autoGrow, isFocused, editorRef, scheduleSyncHeight])

  // -----------------------------------------------------------------------
  // Overflow indicator: detect when collapsed content is clipped
  // -----------------------------------------------------------------------

  const [hasOverflow, setHasOverflow] = useState(false)

  useEffect(() => {
    if (!autoGrow) return

    const checkOverflow = () => {
      const el = editorRef.current
      if (el) setHasOverflow(!isFocused && el.scrollHeight > el.clientHeight)
    }

    // Delay the check so the CSS height transition (150ms) finishes first;
    // on initial mount there is no transition so the check still runs quickly.
    const delay = isFocused ? 0 : 160
    const timer = setTimeout(checkOverflow, delay)
    return () => clearTimeout(timer)
  }, [autoGrow, isFocused, value, editorRef])

  // -----------------------------------------------------------------------
  // Compute editor style
  // -----------------------------------------------------------------------

  const editorStyle: React.CSSProperties = { minHeight: `${minHeight}px` }
  if (autoGrow) {
    Object.assign(editorStyle, {
      height: `${(isFocused && editorHeight) || minHeight}px`,
      // Respect an explicit maxHeight; otherwise fall back to a viewport-relative
      // cap so the editor never grows past the screen.
      maxHeight: maxHeight ? `${maxHeight}px` : '70dvh',
      overflowY: isFocused ? 'auto' : 'hidden',
      // `min-height` is eased so consumers that animate it (e.g. the compact
      // prompt area's collapse/expand) morph smoothly instead of snapping.
      // `height` is eased only for the collapse on blur. While focused it snaps
      // to the content: easing it at the cap would be invisible, yet would lay
      // out the whole prompt again on every frame of the transition.
      transition: `${isFocused ? '' : 'height 150ms ease-out, '}min-height 240ms cubic-bezier(0.33, 1, 0.68, 1)`,
    } satisfies React.CSSProperties)
  } else if (maxHeight) {
    editorStyle.maxHeight = `${maxHeight}px`
    editorStyle.overflowY = 'auto'
  }

  // Run a consumer's onKeyDown first; if it calls preventDefault, skip all of
  // PromptArea's built-in key handling (submit, trigger nav, etc.).
  const handleKeyDownCombined = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e)
    if (!e.defaultPrevented) handleKeyDown(e)
  }

  // Forward blur to the consumer (with relatedTarget) alongside the internal
  // trigger-dismiss / auto-grow-shrink handling.
  const handleBlurCombined = (e: React.FocusEvent<HTMLDivElement>) => {
    onBlur?.(e)
    eventHandlers.onBlur()
    if (!autoGrow) return
    // Only shrink if focus truly left the component
    afterFocusLeaves(editorRef, () => {
      setIsFocused(false)
      setEditorHeight(undefined)
    })
  }

  const isEmpty =
    value.length === 0 || (value.length === 1 && value[0].type === 'text' && value[0].text === '')

  const imageStrip =
    attachments && images.length > 0 ? (
      <attachments.ImageStrip
        images={images}
        onRemove={onImageRemove}
        onClick={onImageClick}
        uploadStatus={uploadStatus}
        className={imagePosition === 'above' ? 'pb-2' : 'pt-2'}
      />
    ) : null

  const fileStrip =
    attachments && files.length > 0 ? (
      <attachments.FileStrip
        files={files}
        onRemove={onFileRemove}
        onClick={onFileClick}
        uploadStatus={uploadStatus}
        className={filePosition === 'above' ? 'pb-2' : 'pt-2'}
      />
    ) : null

  // Typography (font-size/line-height) lives on the container, not the editor, so
  // it cascades to the editor AND the placeholder overlays — and a consumer can
  // override all three at once via `className` (e.g. `text-base leading-6`).
  const content = (
    <>
      {imagePosition === 'above' && imageStrip}
      {filePosition === 'above' && fileStrip}

      {/* Editor + placeholder wrapper */}
      <div className="relative">
        <div
          ref={editorRef}
          contentEditable={!disabled}
          suppressContentEditableWarning
          role="textbox"
          aria-label={ariaLabel ?? 'Text input'}
          aria-multiline="true"
          aria-disabled={disabled || undefined}
          aria-describedby={ariaDescribedBy}
          data-test-id={dataTestId}
          spellCheck={spellCheck}
          className={joinClasses(
            'prompt-area-editor',
            'w-full min-w-0 break-words whitespace-pre-wrap outline-none',
            disabled && 'cursor-not-allowed opacity-50',
          )}
          style={editorStyle}
          onFocus={handleFocus}
          onInput={handleInputWithGrow}
          onKeyDown={handleKeyDownCombined}
          onMouseDown={handleMouseDown}
          onClick={handleClick}
          {...eventHandlers}
          onBlur={handleBlurCombined}
        />

        {/* Overflow gradient indicator – visible when auto-grow is collapsed and content is clipped */}
        {autoGrow && hasOverflow && !isFocused && (
          <div
            aria-hidden="true"
            className="pointer-events-auto absolute right-0 bottom-0 left-0 cursor-pointer"
            style={{
              height: 32,
              background:
                'linear-gradient(transparent, color-mix(in srgb, var(--prompt-area-surface, var(--background)) 80%, transparent), var(--prompt-area-surface, var(--background)))',
            }}
            onClick={() => editorRef.current?.focus()}
          />
        )}

        {/* Placeholder overlay */}
        {isEmpty &&
          placeholder &&
          (animatedPlaceholder && Array.isArray(placeholder) ? (
            <animatedPlaceholder.Placeholder texts={placeholder} />
          ) : (
            <div
              className="pointer-events-none absolute top-0 left-0 select-none"
              style={{ color: 'var(--prompt-area-placeholder, var(--muted-foreground))' }}
              aria-hidden="true">
              {Array.isArray(placeholder) ? placeholder[0] : placeholder}
            </div>
          ))}
      </div>

      {filePosition === 'below' && fileStrip}
      {imagePosition === 'below' && imageStrip}

      {/* Trigger suggestion popover */}
      {suggestionList && activeTrigger && activeTrigger.config.mode === 'dropdown' && (
        <suggestionList.Popover
          suggestions={suggestions}
          loading={suggestionsLoading}
          error={suggestionsError}
          emptyMessage={activeTrigger.config.emptyMessage}
          selectedIndex={selectedSuggestionIndex}
          onSelect={selectSuggestion}
          onDismiss={dismissTrigger}
          triggerRect={triggerRect}
          onScroll={({ target }) => {
            // Scrolling something else, like the list or a chat log, moves nothing.
            if (target instanceof Element && !target.contains(editorRef.current)) return
            placeDropdown(activeTrigger.startOffset)
          }}
          triggerChar={activeTrigger.config.char}
        />
      )}
    </>
  )

  const containerClass = joinClasses(
    'prompt-area-container [:where(&)]:relative',
    !setsTextSize(className) && '[:where(&)]:text-sm [:where(&)]:leading-relaxed',
    className,
  )
  return attachments ? (
    <attachments.DropArea
      onFilesAdd={onFilesAdd}
      disabled={disabled}
      onDropped={handle.focus}
      label={dropLabel}
      className={containerClass}>
      {content}
    </attachments.DropArea>
  ) : (
    <div className={containerClass}>{content}</div>
  )
}
