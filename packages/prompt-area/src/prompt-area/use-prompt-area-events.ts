'use client'

import { useCallback, useMemo, useRef } from 'react'
import type { Segment, ChipSegment, TriggerConfig } from './types'
import { resolveTriggersInSegments, segmentsEqual } from './prompt-area-engine'
import { normalizeEditorDOM, safeJsonStringify, getSelectionRange } from './dom-helpers'
import { applySelectionRange } from './cursor-helpers'
import {
  serializeFragmentToPlainText,
  serializeFragmentToSegments,
  parseSegmentsFromClipboard,
  insertSegmentsAtCursor,
} from './clipboard-helpers'
import { htmlToMarkdown, isOfficeHtml } from './html-to-markdown'
import {
  normalizeListPrefixText,
  renumberOrderedListLines,
  hasOrderedListRun,
} from './prompt-area-list-ops'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type EventHandlerDeps = {
  editorRef: React.RefObject<HTMLDivElement | null>
  readSegmentsFromDOM: () => Segment[]
  onChange: (segments: Segment[]) => void
  renderSegmentsToDOM: (segments: Segment[]) => void
  runTriggerDetection: () => void
  dismissTrigger: () => void
  triggers: TriggerConfig[]
  /** When true, rich `text/html` on the clipboard is converted to markdown. */
  markdownEnabled: boolean
  /** When true, pasted list markers ("- ") are normalized to the "•" glyph. */
  normalizeBullets: boolean
  onPaste?: (data: { segments: Segment[]; source: 'internal' | 'external' }) => void
  onUndo?: (segments: Segment[]) => void
  onRedo?: (segments: Segment[]) => void
  onChipAdd?: (chip: ChipSegment) => void
  onImagePaste?: (file: File) => void
  onRawPaste?: (e: React.ClipboardEvent<HTMLDivElement>) => void
  /**
   * Closes the open typing group and returns its base snapshot (null when no
   * group is open). Lets pushUndo order the group's base before the snapshot
   * of the structural edit that interrupts it.
   */
  takePendingUndoBase?: () => Segment[] | null
}

type PromptAreaEventHandlers = {
  handlePaste: (e: React.ClipboardEvent<HTMLDivElement>) => void
  handleCopy: (e: React.ClipboardEvent<HTMLDivElement>) => void
  handleCut: (e: React.ClipboardEvent<HTMLDivElement>) => void
  handleDrop: (e: React.DragEvent<HTMLDivElement>) => void
  handleDragOver: (e: React.DragEvent<HTMLDivElement>) => void
  handleCompositionStart: () => void
  handleCompositionEnd: () => void
  handleBlur: () => void
  handleKeyDownForUndoRedo: (e: React.KeyboardEvent<HTMLDivElement>) => boolean
  pushUndo: (segments: Segment[]) => void
  resetUndoHistory: () => void
  isComposing: React.RefObject<boolean>
}

// ---------------------------------------------------------------------------
// Undo/Redo Stack
// ---------------------------------------------------------------------------

const MAX_UNDO_HISTORY = 100

/** Delay before dismissing trigger on blur, so popover clicks register first */
export const BLUR_DELAY_MS = 150

type HistoryShortcut = 'undo' | 'redo'

/** First code point past Latin script (Greek, Cyrillic, Hebrew, Arabic, ...). */
const FIRST_NON_LATIN_CODE_POINT = 0x0370

/**
 * The Z or Y a keydown stands for, or null. `event.key` wins for Latin
 * letters, so remapped layouts (AZERTY, Dvorak) keep their own Z/Y. On a
 * non-Latin layout (Cyrillic, Greek, Hebrew, Arabic) `key` is a letter like
 * `я` or `ζ`, so the physical `code` (KeyZ/KeyY) stands in for it. Punctuation
 * and Latin-extended keys never fall back, which keeps Dvorak's `;` on KeyZ
 * from undoing.
 */
function getShortcutLetter(e: Pick<KeyboardEvent, 'key' | 'code'>): 'z' | 'y' | null {
  const { key } = e
  if (key === 'z' || key === 'Z') return 'z'
  if (key === 'y' || key === 'Y') return 'y'
  if (key.length !== 1 || key.charCodeAt(0) < FIRST_NON_LATIN_CODE_POINT) return null
  if (e.code === 'KeyZ') return 'z'
  if (e.code === 'KeyY') return 'y'
  return null
}

/**
 * Classify an undo/redo keyboard shortcut. Letter case is ignored because
 * `event.key` is uppercase for Ctrl+Shift+Z on Windows Chrome (and with Caps
 * Lock); `shiftKey` alone picks undo vs redo. Alt is excluded because AltGr
 * on Windows reports ctrl+alt, and Ctrl+Alt+Z is not undo. Ctrl+Y is the
 * Windows/Linux redo; Cmd+Y is not a redo on any platform.
 * Constant-time, allocation-free: runs on every keydown.
 */
export function getHistoryShortcut(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>,
): HistoryShortcut | null {
  if ((!e.metaKey && !e.ctrlKey) || e.altKey) return null
  const letter = getShortcutLetter(e)
  if (letter === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (letter === 'y' && e.ctrlKey && !e.metaKey && !e.shiftKey) return 'redo'
  return null
}

function pushDistinct(stack: Segment[][], segments: Segment[]) {
  const top = stack[stack.length - 1]
  if (!top || !segmentsEqual(top, segments)) stack.push(segments)
}

type UndoState = {
  undoStack: Segment[][]
  redoStack: Segment[][]
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Encapsulates all edge-case event handlers for the prompt area component:
 * paste, copy, cut, drag/drop, IME composition, blur, and undo/redo.
 */
export function usePromptAreaEvents(deps: EventHandlerDeps): PromptAreaEventHandlers {
  const {
    editorRef,
    readSegmentsFromDOM,
    onChange,
    renderSegmentsToDOM,
    runTriggerDetection,
    dismissTrigger,
    triggers,
    markdownEnabled,
    normalizeBullets,
    onPaste: onPasteCallback,
    onUndo,
    onRedo,
    onChipAdd,
    onImagePaste,
    onRawPaste,
    takePendingUndoBase,
  } = deps

  const isComposing = useRef(false)

  // -----------------------------------------------------------------------
  // Undo/redo stack (MAX_UNDO_HISTORY entries; clears redo on new push).
  // Invariants: stacks live in refs (not useState) so pushUndo /
  // resetUndoHistory / handleKeyDownForUndoRedo keep stable identity.
  // Destabilizing this would re-create handleInput / handleKeyDown /
  // imperative handle on every render and silently regress IME + debounced
  // undo in the parent hook.
  // -----------------------------------------------------------------------
  const undoState = useRef<UndoState>({ undoStack: [], redoStack: [] })

  const pushUndo = useCallback(
    (segments: Segment[]) => {
      const state = undoState.current
      // A structural edit is its own undo step: close the typing group first
      // so its base lands beneath this snapshot instead of firing later.
      const pendingBase = takePendingUndoBase?.()
      // Skip a snapshot content-equal to the entry beneath it: restoring it
      // would be an undo press that changes nothing (e.g. a typing group whose
      // net change was nothing, closed by a structural edit).
      if (pendingBase) pushDistinct(state.undoStack, pendingBase)
      pushDistinct(state.undoStack, segments)
      while (state.undoStack.length > MAX_UNDO_HISTORY) {
        state.undoStack.shift()
      }
      // Clear redo stack on new change
      state.redoStack = []
    },
    [takePendingUndoBase],
  )

  const resetUndoHistory = useCallback(() => {
    undoState.current = { undoStack: [], redoStack: [] }
  }, [])

  // -----------------------------------------------------------------------
  // Paste: strip HTML, insert plain text only
  // -----------------------------------------------------------------------

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      // Let a consumer take over the paste entirely (e.g. divert large text or
      // arbitrary files to an upload pipeline) by calling preventDefault().
      onRawPaste?.(e)
      if (e.defaultPrevented) return
      e.preventDefault()

      const editor = editorRef.current
      if (!editor) return

      // Check for image files in clipboard before processing text
      // Some browsers/OSes provide pasted images via `items` instead of `files` (e.g. screenshots).
      // Exception: Office apps (Word especially, on macOS) put a bitmap RENDERING
      // of the copied selection on the clipboard alongside text/html; treating
      // that as an image paste silently dropped the text, so for Office
      // clipboards the text path wins and the image is only a last resort below.
      const html = e.clipboardData.getData('text/html')
      const imageFile =
        Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/')) ??
        (() => {
          const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith('image/'))
          return item?.getAsFile() ?? null
        })()
      if (imageFile && !isOfficeHtml(html)) {
        onImagePaste?.(imageFile)
        return
      }

      // Record undo snapshot
      const currentSegments = readSegmentsFromDOM()
      pushUndo(currentSegments)

      // Check for internal segment data (copy/paste within the editor)
      const segmentJson = e.clipboardData.getData('text/prompt-area-segments')
      if (segmentJson) {
        const parsed = parseSegmentsFromClipboard(segmentJson)
        if (parsed && parsed.length > 0) {
          // Insert the copied segments at cursor position
          const range = getSelectionRange()
          if (!range) return

          range.deleteContents()

          // Merge pasted segments into current segments at cursor position
          const beforePaste = readSegmentsFromDOM()
          const merged = insertSegmentsAtCursor(beforePaste, parsed, editor)
          onChange(merged)
          renderSegmentsToDOM(merged)

          // Notify: internal paste with chip data preserved
          onPasteCallback?.({ segments: merged, source: 'internal' })
          for (const seg of parsed) {
            if (seg.type === 'chip') {
              onChipAdd?.(seg)
            }
          }

          runTriggerDetection()
          return
        }
      }

      // When markdown mode is on, prefer the richest clipboard flavor:
      //   1. text/markdown — some apps (e.g. Slack) hand out markdown directly,
      //      preserving nested lists that their text/plain flattens.
      //   2. text/html     — convert web/Notion/Docs/GitHub/Word HTML to markdown.
      // Otherwise (markdown off, or neither present) fall back to plain text.
      let text = ''
      if (markdownEnabled) {
        text = e.clipboardData.getData('text/markdown')
        if (text) {
          // Slack over-escapes inert punctuation (e.g. `\(` `\)`); unescape
          // parentheses so the source reads cleanly. They carry no markdown
          // meaning, unlike `\*` / `\.` / `\-` which are left intact.
          text = text.replace(/\\([()])/g, '$1')
        } else if (html) {
          // A converter failure (e.g. stack overflow on pathologically deep
          // nesting) must not drop the paste — leave text empty so the
          // text/plain fallback below still runs.
          try {
            text = htmlToMarkdown(html)
          } catch {
            text = ''
          }
        }
      }
      if (!text) text = e.clipboardData.getData('text/plain')
      if (!text) {
        // An Office clipboard whose html/plain flavors produced no text — e.g.
        // an image or drawing object copied inside Word (its HTML is a file:///
        // <img> that converts to nothing). Fall back to the image flavor
        // bypassed above so image-only Office copies still reach onImagePaste.
        if (imageFile) onImagePaste?.(imageFile)
        return
      }

      // Normalize pasted list markers ("- " → "•") so pasted bullets match
      // typed input. Applies to both the HTML→markdown and plain-text paths.
      if (markdownEnabled && normalizeBullets) {
        text = normalizeListPrefixText(text, true)
      }

      // Rebuild ordered-list numbering in the pasted block so a copied list with
      // stale numbers lands sequential. Gated on `hasOrderedListRun` so incidental
      // numeric-leading prose (e.g. `1985. Born / 2020. Died`) is left untouched.
      // Done at the raw-string level (the caret collapses to end-of-content after
      // insertion, so no offset remap needed).
      //
      // `seedFromFirstNumber` — a paste carries numbering the author chose
      // elsewhere, so each run keeps its own starting number and only its
      // contiguity is rebuilt. Without it, pasting a contract's section 7 (or
      // any `<ol start="7">` a word processor emits) renumbered it to 1.
      if (markdownEnabled && hasOrderedListRun(text)) {
        text = renumberOrderedListLines(text, { seedFromFirstNumber: true }).text
      }

      // Insert plain text at cursor position using Selection API
      const range = getSelectionRange()
      if (!range) return

      range.deleteContents()

      // Handle multi-line paste: split into lines with BR elements
      const lines = text.split('\n')
      const fragment = document.createDocumentFragment()

      for (let i = 0; i < lines.length; i++) {
        if (lines[i]) {
          fragment.appendChild(document.createTextNode(lines[i]))
        }
        if (i < lines.length - 1) {
          fragment.appendChild(document.createElement('br'))
        }
      }

      range.insertNode(fragment)

      // Move cursor to end of pasted content, committed through
      // applySelectionRange so the caret scrolls into view when the paste
      // overflows the editor's scroll box (the Selection API never
      // auto-scrolls on its own).
      range.collapse(false)
      applySelectionRange(editor, range)

      // Normalize DOM, sync model, detect triggers
      normalizeEditorDOM(editor)
      const newSegments = readSegmentsFromDOM()

      // Auto-resolve trigger patterns in pasted text (e.g., #readme -> chip)
      const resolvedSegments = resolveTriggersInSegments(newSegments, triggers)

      if (resolvedSegments !== newSegments) {
        onChange(resolvedSegments)
        renderSegmentsToDOM(resolvedSegments)

        // Notify about auto-resolved chips from pasted text
        for (const seg of resolvedSegments) {
          if (
            seg.type === 'chip' &&
            !newSegments.some(
              (s) =>
                s.type === 'chip' &&
                s.trigger === seg.trigger &&
                s.value === seg.value &&
                s.displayText === seg.displayText,
            )
          ) {
            onChipAdd?.(seg)
          }
        }
      } else {
        onChange(newSegments)
      }

      onPasteCallback?.({ segments: resolvedSegments, source: 'external' })
      runTriggerDetection()
    },
    [
      editorRef,
      readSegmentsFromDOM,
      onChange,
      pushUndo,
      runTriggerDetection,
      renderSegmentsToDOM,
      triggers,
      markdownEnabled,
      normalizeBullets,
      onPasteCallback,
      onChipAdd,
      onImagePaste,
      onRawPaste,
    ],
  )

  // -----------------------------------------------------------------------
  // Copy: serialize chips into plain text
  // -----------------------------------------------------------------------

  const handleCopy = useCallback((e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault()

    const range = getSelectionRange()
    if (!range) return

    const fragment = range.cloneContents()

    // Walk fragment and serialize, converting chips to their text representation
    const plainText = serializeFragmentToPlainText(fragment)
    e.clipboardData.setData('text/plain', plainText)

    // Also serialize chip segments as JSON for internal paste
    const fragmentSegments = serializeFragmentToSegments(fragment)
    const hasChips = fragmentSegments.some((s) => s.type === 'chip')
    if (hasChips) {
      const json = safeJsonStringify(fragmentSegments)
      if (json) {
        e.clipboardData.setData('text/prompt-area-segments', json)
      }
    }
  }, [])

  // -----------------------------------------------------------------------
  // Cut: copy + delete
  // -----------------------------------------------------------------------

  const handleCut = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      // First, do the copy
      handleCopy(e)

      // Then delete the selection
      const range = getSelectionRange()
      if (!range) return

      const currentSegments = readSegmentsFromDOM()
      pushUndo(currentSegments)

      range.deleteContents()

      const editor = editorRef.current
      if (editor) {
        normalizeEditorDOM(editor)
      }

      const newSegments = readSegmentsFromDOM()
      onChange(newSegments)
      runTriggerDetection()
    },
    [handleCopy, editorRef, readSegmentsFromDOM, onChange, pushUndo, runTriggerDetection],
  )

  // -----------------------------------------------------------------------
  // Drag & Drop: prevent to avoid unpredictable DOM mutations
  // -----------------------------------------------------------------------

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
  }, [])

  // -----------------------------------------------------------------------
  // IME Composition: track the composing flag. Trigger detection and undo
  // bookkeeping for compositions live in usePromptArea's wrappers around
  // these handlers.
  // -----------------------------------------------------------------------

  const handleCompositionStart = useCallback(() => {
    isComposing.current = true
  }, [])

  const handleCompositionEnd = useCallback(() => {
    isComposing.current = false
  }, [])

  // -----------------------------------------------------------------------
  // Blur: dismiss trigger dropdown with delay (so popover clicks work)
  // -----------------------------------------------------------------------

  const handleBlur = useCallback(() => {
    // A blurred contentEditable cannot still be mid-composition, and the
    // browser may never deliver compositionend once focus is gone. Reset
    // synchronously — the dismiss below is deliberately delayed, this must
    // not be.
    isComposing.current = false

    setTimeout(() => {
      const editor = editorRef.current
      if (!editor) return

      // Only dismiss if focus didn't move to an element within the editor container
      const activeEl = document.activeElement
      if (activeEl && editor.parentElement?.contains(activeEl)) return

      dismissTrigger()
    }, BLUR_DELAY_MS)
  }, [editorRef, dismissTrigger])

  // -----------------------------------------------------------------------
  // Undo/Redo: intercept Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y
  // -----------------------------------------------------------------------

  const handleKeyDownForUndoRedo = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>): boolean => {
      const shortcut = getHistoryShortcut(e)
      if (!shortcut) return false

      e.preventDefault()
      const state = undoState.current

      if (shortcut === 'redo') {
        // Redo: Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y
        if (state.redoStack.length === 0) return true

        const segments = state.redoStack.pop()
        if (!segments) return true

        const current = readSegmentsFromDOM()
        state.undoStack.push(current)

        onChange(segments)
        renderSegmentsToDOM(segments)
        onRedo?.(segments)
      } else {
        // Undo: Ctrl+Z
        if (state.undoStack.length === 0) return true

        const segments = state.undoStack.pop()
        if (!segments) return true

        const current = readSegmentsFromDOM()
        state.redoStack.push(current)

        onChange(segments)
        renderSegmentsToDOM(segments)
        onUndo?.(segments)
      }

      return true
    },
    [readSegmentsFromDOM, onChange, renderSegmentsToDOM, onUndo, onRedo],
  )

  // A stable object: every member is a stable useCallback (or a ref), and
  // downstream hooks — handleInput, the imperative handle, the eventHandlers
  // memo — list `events` in their deps. A fresh literal here would rebuild all
  // of them (and re-run useImperativeHandle) on every keystroke's render.
  return useMemo(
    () => ({
      handlePaste,
      handleCopy,
      handleCut,
      handleDrop,
      handleDragOver,
      handleCompositionStart,
      handleCompositionEnd,
      handleBlur,
      handleKeyDownForUndoRedo,
      pushUndo,
      resetUndoHistory,
      isComposing,
    }),
    [
      handlePaste,
      handleCopy,
      handleCut,
      handleDrop,
      handleDragOver,
      handleCompositionStart,
      handleCompositionEnd,
      handleBlur,
      handleKeyDownForUndoRedo,
      pushUndo,
      resetUndoHistory,
      isComposing,
    ],
  )
}
