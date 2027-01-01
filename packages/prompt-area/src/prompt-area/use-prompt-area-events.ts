'use client'

import { useEffect, useMemo, useRef } from 'react'
import type { Segment, ChipSegment, TriggerConfig } from './types'
import { resolveTriggersInSegments, segmentsEqual, segmentsToPlainText } from './prompt-area-engine'
import { appendLines, isBRElement, normalizeEditorDOM, getSelectionRange } from './dom-helpers'
import {
  applySelectionRange,
  getCursorOffset,
  moveSelectionOutOfChips,
  setCursorAtOffset,
} from './cursor-helpers'
import {
  serializeFragmentToPlainText,
  serializeFragmentToSegments,
  SEGMENTS_CLIPBOARD_TYPE,
  rememberCopiedSegments,
  forgetCopiedSegments,
  recallCopiedSegments,
  selectionIncludes,
  selectionIncludesChip,
  insertSegmentsAtCursor,
} from './clipboard-helpers'
import type { OnFilesAdd } from './use-file-drop'
import type { PromptAreaFeatures } from './features'
import { isOfficeHtml } from './html-to-markdown'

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
  /** When true, paste, cut and undo/redo leave the content alone; copy still works. */
  disabled?: boolean
  /** Set while markdown is on. */
  markdown: PromptAreaFeatures['markdown']
  /** Converts rich `text/html` on the clipboard while markdown is on. */
  htmlToMarkdown?: (html: string) => string
  /** Reads the files of a paste for `onFilesAdd`. */
  getTransferFiles?: (data: DataTransfer) => File[]
  /** When true, pasted list markers ("- ") are normalized to the "•" glyph. */
  normalizeBullets: boolean
  onPaste?: (data: { segments: Segment[]; source: 'internal' | 'external' }) => void
  onUndo?: (segments: Segment[]) => void
  onRedo?: (segments: Segment[]) => void
  onChipAdd?: (chip: ChipSegment) => void
  onImagePaste?: (file: File) => void
  /** Receives every pasted file, images included, in place of `onImagePaste`. */
  onFilesAdd?: OnFilesAdd
  onRawPaste?: (e: React.ClipboardEvent<HTMLDivElement>) => void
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

/**
 * Calls back shortly after a blur, unless focus moved to an element within the
 * editor's container.
 */
export function afterFocusLeaves(
  editorRef: React.RefObject<HTMLElement | null>,
  callback: () => void,
): void {
  setTimeout(() => {
    const editor = editorRef.current
    if (editor && !editor.parentElement?.contains(document.activeElement)) callback()
  }, BLUR_DELAY_MS)
}

type HistoryShortcut = 'undo' | 'redo'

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

/** Offset in `next` right after the part that differs from `prev`. */
function getChangeEnd(prev: string, next: string): number {
  const shorter = Math.min(prev.length, next.length)
  let start = 0
  while (start < shorter && prev[start] === next[start]) start++
  let end = 0
  while (end < shorter - start && prev[prev.length - 1 - end] === next[next.length - 1 - end]) end++
  return next.length - end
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
    disabled = false,
    markdown,
    htmlToMarkdown,
    getTransferFiles,
    normalizeBullets,
    onPaste: onPasteCallback,
    onUndo,
    onRedo,
    onChipAdd,
    onImagePaste,
    onFilesAdd,
    onRawPaste,
    takePendingUndoBase,
  } = deps

  const isComposing = useRef(false)

  // -----------------------------------------------------------------------
  // Undo/redo stack (MAX_UNDO_HISTORY entries; clears redo on new push).
  // Invariants: stacks live in refs (not useState) so they never take part in
  // rendering. Destabilizing the object below would re-create handleInput /
  // handleKeyDown / imperative handle on every render and silently regress
  // IME + debounced undo in the parent hook.
  // -----------------------------------------------------------------------
  const undoState = useRef<UndoState>({ undoStack: [], redoStack: [] })

  // -----------------------------------------------------------------------
  // Native copy and drag: a selection can also start outside the editor or be
  // dragged, where the React handlers above never see it. Selections with
  // chips then leave as plain text too, the same text an in-editor copy gives.
  // -----------------------------------------------------------------------

  useEffect(() => {
    const getChipSelection = (): Selection | null => {
      const editor = editorRef.current
      const selection = window.getSelection()
      return editor && selection && selectionIncludesChip(selection, editor) ? selection : null
    }

    // Copies inside an editor were already handled by handleCopy. Form fields
    // copy their own selection, which can coexist with the document's.
    const onDocumentCopy = (e: ClipboardEvent) => {
      if (e.defaultPrevented || !e.clipboardData) return
      if (e.target instanceof Element && e.target.closest('input, textarea')) return
      const selection = getChipSelection()
      if (!selection) return
      e.preventDefault()
      e.clipboardData.setData('text/plain', selection.toString())
    }

    // Capture phase, so an app's own dragstart handler can still set its data.
    const onDocumentDragStart = (e: DragEvent) => {
      const { target, dataTransfer } = e
      if (!dataTransfer || !(target instanceof Node)) return
      const element = target instanceof Element ? target : target.parentElement
      if (element?.closest('[draggable="true"]')) return
      const selection = getChipSelection()
      // A link or image outside the selection is dragged on its own.
      if (!selection || !selectionIncludes(selection, target)) return
      dataTransfer.clearData()
      dataTransfer.setData('text/plain', selection.toString())
    }

    document.addEventListener('copy', onDocumentCopy)
    document.addEventListener('dragstart', onDocumentDragStart, true)
    return () => {
      document.removeEventListener('copy', onDocumentCopy)
      document.removeEventListener('dragstart', onDocumentDragStart, true)
    }
  }, [editorRef])

  // A suggestion list left open would still insert a chip when clicked.
  useEffect(() => {
    if (disabled) dismissTrigger()
  }, [disabled, dismissTrigger])

  // One stable object: downstream hooks — handleInput, the imperative handle,
  // the eventHandlers memo — list `events` in their deps. A fresh literal on
  // every keystroke's render would rebuild all of them (and re-run
  // useImperativeHandle).
  const events = useMemo(() => {
    const pushUndo = (segments: Segment[]) => {
      const state = undoState.current
      // Close the typing group first so its base lands beneath this snapshot instead of firing later.
      const pendingBase = takePendingUndoBase?.()
      if (pendingBase) pushDistinct(state.undoStack, pendingBase)
      pushDistinct(state.undoStack, segments)
      while (state.undoStack.length > MAX_UNDO_HISTORY) {
        state.undoStack.shift()
      }
      state.redoStack = []
    }

    // -----------------------------------------------------------------------
    // Paste: strip HTML, insert plain text only
    // -----------------------------------------------------------------------

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      if (disabled) return

      // Let a consumer take over the paste entirely (e.g. divert large text or
      // arbitrary files to an upload pipeline) by calling preventDefault().
      onRawPaste?.(e)
      if (e.defaultPrevented) return
      e.preventDefault()

      const editor = editorRef.current
      if (!editor) return
      moveSelectionOutOfChips(editor)

      // Check for files in clipboard before processing text
      // Some browsers/OSes provide pasted images via `items` instead of `files` (e.g. screenshots).
      // Exception: Office apps (Word especially, on macOS) put a bitmap RENDERING
      // of the copied selection on the clipboard alongside text/html; treating
      // that as an image paste silently dropped the text, so for Office
      // clipboards the text path wins and the image is only a last resort below.
      const html = e.clipboardData.getData('text/html')
      const imageFile =
        Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/')) ??
        Array.from(e.clipboardData.items)
          .find((i) => i.type.startsWith('image/'))
          ?.getAsFile()
      const files = (onFilesAdd && getTransferFiles?.(e.clipboardData)) || []
      const attachFiles = () => {
        if (files.length > 0) onFilesAdd?.(files, 'paste')
        else if (imageFile && !onFilesAdd) onImagePaste?.(imageFile)
      }
      if ((imageFile || files.length > 0) && !isOfficeHtml(html)) {
        attachFiles()
        return
      }

      // Record undo snapshot
      const currentSegments = readSegmentsFromDOM()
      pushUndo(currentSegments)

      // Restore chips copied from a PromptArea on this page
      const reference = e.clipboardData.getData(SEGMENTS_CLIPBOARD_TYPE)
      if (reference) {
        const copied = recallCopiedSegments(reference, e.clipboardData.getData('text/plain'))
        if (copied && copied.length > 0) {
          // Insert the copied segments at cursor position
          const range = getSelectionRange()
          if (!range) return

          range.deleteContents()

          // Merge pasted segments into current segments at cursor position
          const caret = getCursorOffset(editor) ?? 0
          const beforePaste = readSegmentsFromDOM()
          const merged = insertSegmentsAtCursor(beforePaste, copied, editor)
          onChange(merged)
          renderSegmentsToDOM(merged)
          setCursorAtOffset(editor, caret + segmentsToPlainText(copied).length)

          // Notify: internal paste with chip data preserved
          onPasteCallback?.({ segments: merged, source: 'internal' })
          for (const seg of copied) {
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
      if (markdown) {
        text = e.clipboardData.getData('text/markdown')
        if (text) {
          // Slack over-escapes inert punctuation (e.g. `\(` `\)`); unescape
          // parentheses so the source reads cleanly. They carry no markdown
          // meaning, unlike `\*` / `\.` / `\-` which are left intact.
          text = text.replace(/\\([()])/g, '$1')
        } else if (html && htmlToMarkdown) {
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
        // bypassed above so image-only Office copies still get attached.
        attachFiles()
        return
      }

      // Text pasted into a code block is code: its markers and numbers stay.
      if (
        markdown &&
        !markdown.isInsideCodeBlock(
          segmentsToPlainText(currentSegments),
          getCursorOffset(editor) ?? 0,
        )
      ) {
        text = markdown.normalizePastedLists(text, normalizeBullets)
      }

      // Insert plain text at cursor position using Selection API
      let range = getSelectionRange()
      if (!range) return

      range.deleteContents()

      // A styled span (code, bold, a heading) is unwrapped to its bare text, so
      // line breaks pasted into one would be lost. Unwrap it first.
      const caret = getCursorOffset(editor)
      if (caret !== null && normalizeEditorDOM(editor)) {
        setCursorAtOffset(editor, caret)
        range = getSelectionRange() ?? range
      }

      // Handle multi-line paste: split into lines with BR elements
      const fragment = document.createDocumentFragment()
      appendLines(fragment, text)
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
      const resolvedSegments = resolveTriggersInSegments(
        newSegments,
        triggers,
        markdown?.findCodeRanges(segmentsToPlainText(newSegments)),
      )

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
    }

    // -----------------------------------------------------------------------
    // Copy: serialize chips into plain text
    // -----------------------------------------------------------------------

    const handleCopy = (e: React.ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault()

      const range = getSelectionRange()
      if (!range) return

      const fragment = range.cloneContents()

      // Walk fragment and serialize, converting chips to their text representation
      const plainText = serializeFragmentToPlainText(fragment)
      e.clipboardData.setData('text/plain', plainText)

      // Chips stay in this page's memory; the clipboard only gets a reference.
      const segments = serializeFragmentToSegments(fragment)
      if (segments.some((s) => s.type === 'chip')) {
        e.clipboardData.setData(
          SEGMENTS_CLIPBOARD_TYPE,
          rememberCopiedSegments(segments, plainText),
        )
      } else {
        forgetCopiedSegments()
      }
    }

    // -----------------------------------------------------------------------
    // Cut: copy + delete
    // -----------------------------------------------------------------------

    const handleCut = (e: React.ClipboardEvent<HTMLDivElement>) => {
      // First, do the copy
      handleCopy(e)
      if (disabled) return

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
    }

    const preventDefault = (e: React.DragEvent<HTMLDivElement>) => e.preventDefault()

    // -----------------------------------------------------------------------
    // IME Composition: track the composing flag. Trigger detection and undo
    // bookkeeping for compositions live in usePromptArea's wrappers around
    // these handlers.
    // -----------------------------------------------------------------------

    const handleCompositionStart = () => {
      isComposing.current = true
    }

    const handleCompositionEnd = () => {
      isComposing.current = false
    }

    // -----------------------------------------------------------------------
    // Blur: dismiss trigger dropdown with delay (so popover clicks work)
    // -----------------------------------------------------------------------

    const handleBlur = () => {
      // A blurred contentEditable cannot still be mid-composition, and the
      // browser may never deliver compositionend once focus is gone. Reset
      // synchronously — the dismiss below is deliberately delayed, this must
      // not be.
      isComposing.current = false

      afterFocusLeaves(editorRef, dismissTrigger)
    }

    // -----------------------------------------------------------------------
    // Undo/Redo
    // -----------------------------------------------------------------------

    const handleKeyDownForUndoRedo = (e: React.KeyboardEvent<HTMLDivElement>): boolean => {
      const shortcut = getHistoryShortcut(e)
      if (!shortcut || disabled) return false

      e.preventDefault()
      stepHistory(shortcut)
      return true
    }

    const stepHistory = (step: HistoryShortcut) => {
      // Chromium's menu command also reaches a disabled editor.
      if (editorRef.current?.contentEditable === 'false') return
      // The typing that is still waiting for its undo step comes first.
      const pendingBase = takePendingUndoBase?.()
      if (pendingBase) pushUndo(pendingBase)

      const { undoStack, redoStack } = undoState.current
      const isUndo = step === 'undo'

      const segments = (isUndo ? undoStack : redoStack).pop()
      if (!segments) return

      const current = readSegmentsFromDOM()
      ;(isUndo ? redoStack : undoStack).push(current)

      // The trigger may be gone, or be somewhere else now.
      dismissTrigger()
      onChange(segments)
      renderSegmentsToDOM(segments)
      const prev = segmentsToPlainText(current)
      const next = segmentsToPlainText(segments)
      // A chip and its plain text read the same: rendering kept the caret.
      if (editorRef.current && prev !== next) {
        setCursorAtOffset(editorRef.current, getChangeEnd(prev, next))
      }
      ;(isUndo ? onUndo : onRedo)?.(segments)
    }

    return {
      handlePaste,
      handleCopy,
      handleCut,
      // Drag & Drop: prevent to avoid unpredictable DOM mutations
      handleDrop: preventDefault,
      handleDragOver: preventDefault,
      handleCompositionStart,
      handleCompositionEnd,
      handleBlur,
      handleKeyDownForUndoRedo,
      stepHistory,
      pushUndo,
      resetUndoHistory: () => {
        undoState.current = { undoStack: [], redoStack: [] }
      },
      isComposing,
    }
  }, [
    editorRef,
    readSegmentsFromDOM,
    onChange,
    renderSegmentsToDOM,
    runTriggerDetection,
    dismissTrigger,
    triggers,
    disabled,
    markdown,
    htmlToMarkdown,
    getTransferFiles,
    normalizeBullets,
    onPasteCallback,
    onUndo,
    onRedo,
    onChipAdd,
    onImagePaste,
    onFilesAdd,
    onRawPaste,
    takePendingUndoBase,
  ])

  useEffect(() => {
    const editor = editorRef.current
    const onBeforeInput = (e: InputEvent) => {
      // The browser's own undo (its Edit menu, a gesture on a phone) knows only
      // the typing, and scrambles the text once the editor has changed it.
      if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
        e.preventDefault()
        events.stepHistory(e.inputType === 'historyUndo' ? 'undo' : 'redo')
        return
      }

      // Firefox deletes the line break too when text replaces the whole last line.
      // It doesn't on other lines, so end the editor with a line break meanwhile.
      const range = e.getTargetRanges?.()[0]
      if (!editor || e.isComposing || !e.inputType.startsWith('insert')) return
      if (!range || range.collapsed || (editor.lastChild && isBRElement(editor.lastChild))) return
      const end = document.createElement('br')
      end.dataset.sentinel = 'true'
      editor.append(end)
      editor.addEventListener('input', () => end.remove(), { once: true })
    }
    editor?.addEventListener('beforeinput', onBeforeInput)
    return () => editor?.removeEventListener('beforeinput', onBeforeInput)
  }, [editorRef, events])

  return events
}
