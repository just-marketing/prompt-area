'use client'

import { cn } from '@/lib/utils'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type {
  Segment,
  TriggerConfig,
  ActiveTrigger,
  TriggerSuggestion,
  ChipSegment,
  PromptAreaHandle,
} from './types'
import type { OnFilesAdd } from './use-file-drop'
import {
  detectActiveTrigger,
  isInsideCodeBlock,
  isValidTriggerPosition,
  segmentsToPlainText,
  plainTextToSegments,
  segmentsEqual,
  resolveChip,
  isInsideChip,
  removeChipAtIndex,
  revertChipAtIndex,
  replaceTextRange,
  toggleMarkdownWrap,
  truncateSegmentsToLength,
} from './prompt-area-engine'
import {
  getListContext,
  autoFormatListPrefix,
  insertListContinuation,
  indentListItem,
  outdentListItem,
  removeListPrefix,
  normalizeListPrefixes,
  renumberOrderedListSegments,
  remapOffset,
  hasOrderedListRun,
  isPlainLineEdit,
} from './prompt-area-list-ops'
import {
  isHTMLElement,
  isChipElement,
  isLinkElement,
  isBRElement,
  isTextNode,
  chipNodeTextLength,
  chipNodeToSegment,
  getChipAutoResolved,
  getDirectChildContaining,
  indexOfChildNode,
  domChildIndexToSegmentIndex,
  normalizeEditorDOM,
  decorateEditor,
  isCodeDecorationCurrent,
  stripDecorationsInRange,
  redecorateLine,
  safeJsonStringify,
  writeChipData,
  chipDataEqual,
  updateChipDataInEditor,
  appendSentinelIfNeeded,
  restoreRenderedShape,
  getSelectionRange,
  isCoarsePrimaryPointer,
} from './dom-helpers'
import type { DecorateBounds } from './dom-helpers'
import {
  getCursorOffset,
  setCursorAtOffset,
  createRangeAtOffset,
  getSelectionOffsets,
  setSelectionAtOffsets,
  caretLineRect,
  findDOMPosition,
  getTextOffsetAtPoint,
  nodeTextContribution,
  moveSelectionOutOfChips,
  moveCaretByKey,
} from './cursor-helpers'
import { usePromptAreaEvents, getHistoryShortcut } from './use-prompt-area-events'
import { useTriggerSearch } from './use-trigger-search'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type UsePromptAreaOptions = {
  value: Segment[]
  onChange: (segments: Segment[]) => void
  triggers?: TriggerConfig[]
  disabled?: boolean
  onSubmit?: (segments: Segment[]) => void
  onEscape?: () => void
  onChipClick?: (chip: ChipSegment) => void
  onChipAdd?: (chip: ChipSegment) => void
  onChipDelete?: (chip: ChipSegment) => void
  onLinkClick?: (url: string) => void
  onPaste?: (data: { segments: Segment[]; source: 'internal' | 'external' }) => void
  onRawPaste?: (e: React.ClipboardEvent<HTMLDivElement>) => void
  onUndo?: (segments: Segment[]) => void
  onRedo?: (segments: Segment[]) => void
  onImagePaste?: (file: File) => void
  onFilesAdd?: OnFilesAdd
  markdown?: boolean
  markdownHeadings?: boolean
  normalizeBullets?: boolean
  submitOnEnter?: boolean
  maxLength?: number
}

type UsePromptAreaReturn = {
  editorRef: React.RefObject<HTMLDivElement | null>
  activeTrigger: ActiveTrigger | null
  suggestions: TriggerSuggestion[]
  suggestionsLoading: boolean
  suggestionsError: string | null
  selectedSuggestionIndex: number
  handleInput: () => void
  handleKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void
  handleClick: (e: React.MouseEvent<HTMLDivElement>) => void
  handleMouseDown: (e: React.MouseEvent<HTMLDivElement>) => void
  selectSuggestion: (suggestion: TriggerSuggestion) => void
  dismissTrigger: () => void
  handle: PromptAreaHandle
  triggerRect: DOMRect | null
  eventHandlers: {
    onPaste: (e: React.ClipboardEvent<HTMLDivElement>) => void
    onCopy: (e: React.ClipboardEvent<HTMLDivElement>) => void
    onCut: (e: React.ClipboardEvent<HTMLDivElement>) => void
    onDrop: (e: React.DragEvent<HTMLDivElement>) => void
    onDragOver: (e: React.DragEvent<HTMLDivElement>) => void
    onCompositionStart: () => void
    onCompositionEnd: () => void
    onBlur: () => void
  }
}

/** Debounce interval for grouping typed characters into a single undo snapshot */
const UNDO_DEBOUNCE_MS = 300

/** Default for `triggers`: one identity, so callbacks built on it stay stable. */
const NO_TRIGGERS: TriggerConfig[] = []

/** `useLayoutEffect`, minus the warning React 18 logs for it during SSR. */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// ---------------------------------------------------------------------------
// Single-pass editor scan (typing hot path)
// ---------------------------------------------------------------------------

export type EditorScan = {
  segments: Segment[]
  plainText: string
  /**
   * A direct child the scan cannot model: a block wrapper (div/p) or an
   * unknown inline element. Those change the plain text when unwrapped, so
   * the caller must fall back to `normalizeEditorDOM` + `readSegmentsFromDOM`.
   */
  sawForeignElement: boolean
  /**
   * Some text run contains a literal newline. Our own render paths only ever
   * represent newlines as `<br>`, so this flags DOM states where `<br>`-based
   * line scoping cannot be trusted.
   */
  sawNewlineInText: boolean
  /**
   * Plain-text offset of the caret, when a `selection` was handed to the scan
   * and it resolves inside the editor — otherwise null. Identical to what
   * `getCursorOffset(editor)` returns for the same DOM and selection; folding
   * it into this pass is what keeps a keystroke from walking the document
   * twice.
   */
  cursorOffset: number | null
}

/** A DOM boundary point for {@link scanEditorDOM} to resolve into an offset. */
export type ScanSelection = { node: Node; offset: number }

/**
 * Offset of `point` from the start of the editor direct child `child` that
 * holds it, under getTextOffsetAtPoint's rules: a chip is atomic (a boundary
 * anywhere inside counts the whole chip), and a non-HTML subtree (svg,
 * MathML) maps to its own start because the root walk never descends into it.
 */
function caretOffsetWithinChild(child: Node, point: ScanSelection): number {
  if (isChipElement(child)) return chipNodeTextLength(child)
  if (isTextNode(child) || isHTMLElement(child)) {
    return getTextOffsetAtPoint(child, point.node, point.offset) ?? 0
  }
  return 0
}

/**
 * Reads the editor's direct children into the segment model in one pass,
 * producing exactly what `normalizeEditorDOM(editor)` followed by
 * `readSegmentsFromDOM()` produces — without mutating the DOM and without
 * a second serialization for the plain text.
 *
 * Decoration elements (the markdown/bullet/indent/heading `<span data-md>`s
 * and URL `<a data-url>`s) contribute their textContent to the surrounding
 * text run, mirroring how `normalizeEditorDOM` inlines them to text nodes and
 * `editor.normalize()` merges the results. Chips and `<br>`s break runs the
 * same way real elements break `editor.normalize()`'s merging.
 */
export function scanEditorDOM(editor: HTMLElement, selection?: ScanSelection | null): EditorScan {
  const segments: Segment[] = []
  let plainText = ''
  let buffer = ''
  let hasRealContent = false
  let hasSentinel = false
  let sawForeignElement = false
  let sawNewlineInText = false

  // Caret resolution, folded into the same walk. `consumed` is the offset
  // length of everything already passed, counted by nodeTextContribution's
  // rules (which getTextOffsetAtPoint uses for the prefix) rather than by
  // plainText's — the two differ only on a malformed chip, and matching the
  // offset rules is what keeps this identical to getCursorOffset.
  let cursorOffset: number | null = null
  let consumed = 0
  // The direct child holding the caret, or — when the selection is anchored on
  // the editor itself — the child index the caret sits before.
  let caretDirect: Node | null = null
  let caretChildIndex = -1
  if (selection && editor.contains(selection.node)) {
    if (selection.node === editor) {
      caretChildIndex = Math.min(selection.offset, editor.childNodes.length)
    } else {
      caretDirect = getDirectChildContaining(editor, selection.node)
    }
  }

  const flushBuffer = (): void => {
    if (!buffer) return
    segments.push({ type: 'text', text: buffer })
    plainText += buffer
    hasRealContent = true
    buffer = ''
  }

  let childIndex = 0
  for (let node = editor.firstChild; node !== null; node = node.nextSibling, childIndex++) {
    if (childIndex === caretChildIndex) cursorOffset = consumed
    if (selection && node === caretDirect) {
      cursorOffset = consumed + caretOffsetWithinChild(node, selection)
    }
    // One counting rule for the caret prefix, shared with getCursorOffset's
    // walk, so the two can never drift apart per node type.
    consumed += nodeTextContribution(node)

    if (isTextNode(node)) {
      const text = node.data
      if (text) {
        if (text.includes('\n')) sawNewlineInText = true
        buffer += text
      }
    } else if (isChipElement(node)) {
      // A chip breaks the text run even when malformed (chipNodeToSegment
      // null): normalize skips chip elements, so the element still separates
      // its neighboring text nodes.
      flushBuffer()
      const chip = chipNodeToSegment(node)
      if (chip) {
        segments.push(chip)
        plainText += `${chip.trigger}${chip.displayText}`
        hasRealContent = true
      }
    } else if (isBRElement(node)) {
      flushBuffer()
      if (node.getAttribute('data-sentinel')) {
        hasSentinel = true
      } else {
        segments.push({ type: 'text', text: '\n' })
        plainText += '\n'
      }
    } else if (
      isHTMLElement(node) &&
      ((node.tagName === 'SPAN' && node.hasAttribute('data-md')) || isLinkElement(node))
    ) {
      const text = node.textContent ?? ''
      if (text) {
        if (text.includes('\n')) sawNewlineInText = true
        buffer += text
      }
    } else {
      sawForeignElement = true
    }
  }
  if (childIndex === caretChildIndex) cursorOffset = consumed
  flushBuffer()

  // Same emptiness rule as readSegmentsFromDOM: without real content or our
  // sentinel, any <br>s present are the browser's filler for an emptied
  // editor and must not read back as newline content.
  if (!hasRealContent && !hasSentinel) {
    return { segments: [], plainText: '', sawForeignElement, sawNewlineInText, cursorOffset }
  }

  return { segments, plainText, sawForeignElement, sawNewlineInText, cursorOffset }
}

/**
 * The `<br>`-delimited line around a caret boundary point, as exclusive
 * {@link DecorateBounds} over the editor's flat child list. This is the range
 * a native single-caret edit can have touched: typing lands in one line, and
 * a deletion that merged lines leaves all mutated content on the caret's
 * single merged line. Returns null when the container isn't anchored in the
 * editor's direct-child structure.
 */
export function findLineBounds(
  editor: HTMLElement,
  container: Node,
  offset: number,
): DecorateBounds | null {
  let leftFrom: Node | null
  let rightFrom: Node | null

  if (container === editor) {
    const index = Math.min(offset, editor.childNodes.length)
    leftFrom = index > 0 ? editor.childNodes[index - 1] : null
    rightFrom = index < editor.childNodes.length ? editor.childNodes[index] : null
  } else {
    const direct = getDirectChildContaining(editor, container)
    if (!direct) return null
    leftFrom = direct.previousSibling
    rightFrom = direct
  }

  let after: Node | null = null
  for (let node = leftFrom; node; node = node.previousSibling) {
    if (isBRElement(node)) {
      after = node
      break
    }
  }

  let before: Node | null = null
  for (let node = rightFrom; node; node = node.nextSibling) {
    if (isBRElement(node)) {
      before = node
      break
    }
  }

  return { after, before }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function usePromptArea({
  value,
  onChange,
  triggers = NO_TRIGGERS,
  disabled = false,
  onSubmit,
  onEscape,
  onChipClick,
  onChipAdd,
  onChipDelete,
  onLinkClick,
  onPaste,
  onRawPaste,
  onUndo,
  onRedo,
  onImagePaste,
  onFilesAdd,
  markdown: markdownEnabled = true,
  markdownHeadings: headingsEnabled = false,
  normalizeBullets = true,
  submitOnEnter,
  maxLength,
}: UsePromptAreaOptions): UsePromptAreaReturn {
  const editorRef = useRef<HTMLDivElement | null>(null)
  const [activeTrigger, setActiveTrigger] = useState<ActiveTrigger | null>(null)
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0)
  const [triggerRect, setTriggerRect] = useState<DOMRect | null>(null)

  // Chip whose dropdown was reopened via `reopenOnChipClick`. While set, the
  // active dropdown edits this chip in place instead of resolving typed text.
  // Cleared on dismiss and by any fresh trigger detection (typing).
  //
  // `segIndex` is the segment index at CLICK time (computed from the live DOM,
  // so it's always accurate then) — deliberately not the DOM node itself,
  // which can detach if `renderSegmentsToDOM` re-renders while the dropdown is
  // open (external value update, undo/redo). At selection time we re-verify
  // this index still holds the same chip and fall back to a trigger+value
  // search if the model shifted underneath, instead of silently no-op'ing.
  const editingChip = useRef<{ chip: ChipSegment; segIndex: number } | null>(null)

  // The DOM node of the chip currently being edited via `reopenOnChipClick`,
  // kept in lockstep with `editingChip`/`activeTrigger` (set when opened,
  // cleared by `dismissTrigger`). Used only to answer "is THIS exact chip
  // element the one whose dropdown is open right now" by reference identity —
  // never by trigger+value, which can't distinguish two chips that happen to
  // share the same value.
  const openChipNode = useRef<HTMLElement | null>(null)

  // Set by `handleMouseDown` to the chip node a mousedown landed on, but only
  // when that node === `openChipNode.current` at that instant; read and
  // cleared by the following `handleClick` to distinguish "reopen" from
  // "toggle closed" for that one click. A real `onMouseDown` (bubble-phase,
  // attached to the editor root) is used instead of piggybacking on
  // `dismissTrigger` because DOM bubbling reaches the editor root before it
  // reaches `document` (where TriggerPopover's outside-click dismiss listens),
  // so this always observes `openChipNode` before that dismiss clears it —
  // and unlike a `dismissTrigger`-driven flag, it is scoped to mousedowns on
  // this exact node, so Escape/blur/an unrelated dismiss can never poison a
  // later, unrelated click on the same chip.
  const suppressReopenChip = useRef<HTMLElement | null>(null)

  const {
    suggestions,
    suggestionsLoading,
    suggestionsError,
    search: runSearch,
    reset: resetSearch,
  } = useTriggerSearch()

  // Guard against circular DOM <-> model syncs
  const isSyncing = useRef(false)
  const lastRenderedValue = useRef<Segment[]>([])
  // What the events module last passed to onChange, until the paste/cut
  // wrapper settles it (see adoptNativeEdit).
  const eventEmission = useRef<Segment[] | null>(null)

  // The last model handleInput's ordered-list check settled (renumbered, or
  // proven run-free), with its plain text. Keyed on the segments reference:
  // any other path that writes lastRenderedValue (external value, paste,
  // Enter/Tab, truncation) leaves a different array behind, which invalidates
  // this without every such path having to know about it.
  const settledListRun = useRef<{ segments: Segment[]; plainText: string } | null>(null)

  // IME-composed input skips the decoration cycle entirely (mutating the DOM
  // mid-composition breaks the composition), so the composed line is stale
  // until a decorate reaches it. The baseline repaired it because the next
  // keystroke re-decorated the whole document; with line scoping, this flag
  // forces that next decorate to be a full pass wherever the caret is.
  const imeDirty = useRef(false)

  // Debounced undo: groups consecutive keystrokes into a single undo snapshot
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const undoBaseState = useRef<Segment[] | null>(null)
  const takePendingUndoBase = useCallback((): Segment[] | null => {
    if (undoTimer.current) clearTimeout(undoTimer.current)
    undoTimer.current = null
    const base = undoBaseState.current
    undoBaseState.current = null
    return base
  }, [])
  // Undo base for the IME session in flight: the segments as they were when
  // the composition began. Written at compositionstart (from the DOM) and by
  // the value-sync effect when an external value lands mid-composition; read
  // and cleared at compositionend, where it becomes the session's single undo
  // entry and seeds postCompositionUndo below; dropped on blur, since an
  // interrupted composition may never get its compositionend.
  const compositionBaseState = useRef<Segment[] | null>(null)
  // After compositionend, Chromium can fire one more non-composing input
  // event carrying the committed mutation. That event belongs to the
  // composition that just ended, not to a new typing session: this ref hands
  // the composition's undo base (and whether compositionend already pushed
  // it) to handleInput so the trailing event folds into the same single undo
  // entry instead of seeding a second one. Set at compositionend and consumed
  // by the next non-composing input; revoked by any real keydown, a new
  // compositionstart, a blur, an external value render, or a mousedown — each
  // means the next input cannot be the composition's trailing event.
  const postCompositionUndo = useRef<{ base: Segment[]; pushed: boolean } | null>(null)

  // -----------------------------------------------------------------------
  // DOM -> Model: read segments from the contentEditable DOM
  // -----------------------------------------------------------------------

  const readSegmentsFromDOM = useCallback((): Segment[] => {
    const editor = editorRef.current
    if (!editor) return []

    const segments: Segment[] = []
    // Track whether the editor holds any real content (text/chip) or a sentinel
    // <br> that renderSegmentsToDOM added. When it holds neither, any <br> nodes
    // present are the browser's filler <br> (see the empty-editor check below).
    let hasRealContent = false
    let hasSentinel = false

    for (let i = 0; i < editor.childNodes.length; i++) {
      const node = editor.childNodes[i]

      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent ?? ''
        if (text) {
          segments.push({ type: 'text', text })
          hasRealContent = true
        }
      } else if (isChipElement(node)) {
        const chip = chipNodeToSegment(node)
        if (chip) {
          segments.push(chip)
          hasRealContent = true
        }
      } else if (isBRElement(node)) {
        if (node.dataset.sentinel) {
          hasSentinel = true
          continue // skip sentinel <br>
        }
        segments.push({ type: 'text', text: '\n' })
      } else if (isHTMLElement(node)) {
        // Unknown element — extract text content
        const text = node.textContent ?? ''
        if (text) {
          segments.push({ type: 'text', text })
          hasRealContent = true
        }
      }
    }

    // When the user empties the editor (types something, then deletes it all),
    // the browser leaves a lone filler <br> so the contentEditable block stays
    // visible and focusable. Reading that <br> as a "\n" text segment would make
    // `value` permanently non-empty and keep the placeholder hidden forever.
    // A newline we actually rendered always carries surrounding text/chip
    // content or a trailing sentinel <br>, so when neither is present the only
    // <br> nodes are filler and the editor is genuinely empty.
    if (!hasRealContent && !hasSentinel) return []

    return segments
  }, [])

  /**
   * Adding or removing a code fence flips every line below it between code and
   * prose. Restyles those lines when the edit in `bounds` did that; `offset`
   * is any position on the last line of `bounds`.
   */
  const restyleCodeBelow = useCallback(
    (editor: HTMLElement, plainText: string, offset: number, bounds: DecorateBounds) => {
      const lineEnd = plainText.indexOf('\n', offset)
      if (!markdownEnabled || !bounds.before || lineEnd === -1) return
      const insideCode = isInsideCodeBlock(plainText, lineEnd + 1)
      if (isCodeDecorationCurrent(bounds.before, insideCode)) return
      const below: DecorateBounds = { after: bounds.before, before: null }
      stripDecorationsInRange(editor, below)
      decorateEditor(editor, markdownEnabled, headingsEnabled, below, insideCode)
    },
    [markdownEnabled, headingsEnabled],
  )

  // -----------------------------------------------------------------------
  // Model -> DOM: render segments into the contentEditable div
  // -----------------------------------------------------------------------

  const renderSegmentsToDOM = useCallback(
    (segments: Segment[], cursorOffset?: number) => {
      const editor = editorRef.current
      if (!editor) return

      isSyncing.current = true

      // Save the caret as a plain-text offset, never as a child-node index:
      // the rebuild below ends with `decorateEditor`, whose passes each swap
      // one text node for a text/<span>/text run, so the editor holds a
      // different number of direct children than when the caret was captured.
      // An index would land wherever that shifted count points (mid-document
      // after a decoration-heavy paste); an offset survives because
      // findDOMPosition maps it back through the decorations. A caller that
      // removed text before the caret passes the offset it should have now.
      const savedCursor = cursorOffset ?? getCursorOffset(editor)
      const savedScrollTop = editor.scrollTop

      // Clear DOM safely (no innerHTML assignment)
      while (editor.firstChild) {
        editor.removeChild(editor.firstChild)
      }

      for (const seg of segments) {
        if (seg.type === 'text') {
          const lines = seg.text.split('\n')
          for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
            if (lines[lineIdx]) {
              editor.appendChild(document.createTextNode(lines[lineIdx]))
            }
            if (lineIdx < lines.length - 1) {
              editor.appendChild(document.createElement('br'))
            }
          }
        } else {
          // Render chip as non-editable span
          const chip = document.createElement('span')
          chip.contentEditable = 'false'
          chip.dataset.chipTrigger = seg.trigger
          chip.dataset.chipValue = seg.value
          chip.dataset.chipDisplay = seg.displayText
          writeChipData(chip, seg.data)
          if (seg.autoResolved) {
            chip.dataset.chipAutoResolved = 'true'
          }
          const triggerConfig = triggers.find((t) => t.char === seg.trigger)
          const chipStyle = triggerConfig?.chipStyle ?? 'pill'
          chip.dataset.chipStyle = chipStyle
          chip.className = cn(
            'prompt-area-chip',
            chipStyle === 'inline' && 'prompt-area-chip--inline',
            triggerConfig?.chipClassName,
          )
          chip.textContent = `${seg.trigger}${seg.displayText}`
          chip.setAttribute('role', 'button')
          chip.setAttribute('tabindex', '-1')
          editor.appendChild(chip)
        }
      }

      appendSentinelIfNeeded(editor)

      // Decorate URLs, markdown formatting, and list bullets in text nodes
      decorateEditor(editor, markdownEnabled, headingsEnabled)
      imeDirty.current = false

      // The child-clear above collapsed scrollHeight, which clamped scrollTop
      // to 0. Put the viewport back before the caret restore so an in-view
      // caret keeps its screen position (the restore then only nudges when
      // the caret genuinely left the box) — and so re-renders without a
      // selection to follow (blurred editor, external value updates) don't
      // silently reset the user's scroll.
      editor.scrollTop = savedScrollTop

      // `!== null` — offset 0 is a real caret position, and would be falsy.
      if (savedCursor !== null) {
        setCursorAtOffset(editor, savedCursor)
      }

      lastRenderedValue.current = segments
      isSyncing.current = false
    },
    [triggers, markdownEnabled, headingsEnabled],
  )

  // -----------------------------------------------------------------------
  // Trigger detection (extracted so events module can call it)
  // -----------------------------------------------------------------------

  // events.pushUndo, for callbacks defined before usePromptAreaEvents runs
  // (it needs runTriggerDetection, which needs buildInsertChip).
  const pushUndoRef = useRef<(segments: Segment[]) => void>(() => {})

  // Builds the insertChip handed to callback/launch activations: replaces the
  // trigger's range with a chip and notifies onChipAdd. It may run well after
  // activation (an external picker), so the undo snapshot is read at call time.
  const buildInsertChip = useCallback(
    (segments: Segment[], trigger: ActiveTrigger) => (chip: Omit<ChipSegment, 'type'>) => {
      const chipResult = resolveChip(segments, trigger, {
        value: chip.value,
        displayText: chip.displayText,
        data: chip.data,
      })
      pushUndoRef.current(readSegmentsFromDOM())
      onChange(chipResult.segments)
      renderSegmentsToDOM(chipResult.segments)
      onChipAdd?.({
        type: 'chip',
        trigger: trigger.config.char,
        value: chip.value,
        displayText: chip.displayText,
        ...(chip.data !== undefined ? { data: chip.data } : {}),
      })
      const editor = editorRef.current
      if (editor) setCursorAtOffset(editor, chipResult.cursorOffset)
    },
    [readSegmentsFromDOM, onChange, renderSegmentsToDOM, onChipAdd],
  )

  const runTriggerDetection = useCallback(
    // The typing hot path passes the segments/plainText/cursor it already
    // computed; zero-arg callers (paste, chip ops, composition end) let the
    // detection read the DOM itself.
    (ctx?: { segments: Segment[]; plainText: string; cursorPos: number | null }) => {
      const editor = editorRef.current
      if (!editor) return

      const segments = ctx ? ctx.segments : readSegmentsFromDOM()
      const plainText = ctx ? ctx.plainText : segmentsToPlainText(segments)
      const cursorPos = ctx ? ctx.cursorPos : getCursorOffset(editor)

      if (cursorPos === null) return

      let detected = detectActiveTrigger(plainText, cursorPos, triggers)
      // A chip's own text ("@anna") is not a trigger being typed.
      if (detected && isInsideChip(segments, detected.startOffset)) detected = null

      // Typing supersedes a chip-click dropdown: whichever branch we take next,
      // the popover no longer edits the clicked chip.
      editingChip.current = null
      openChipNode.current = null

      if (detected) {
        setActiveTrigger(detected)
        setSelectedSuggestionIndex(0)

        // Position the popover at the trigger character, not the cursor.
        // Build a range at detected.startOffset so the dropdown anchors to
        // the trigger char even when the cursor has moved past it.
        const triggerRange = createRangeAtOffset(editor, detected.startOffset)
        if (triggerRange) {
          // caretLineRect measures element-boundary positions too (a trigger
          // typed right after a chip or <br>), so the popover anchors at the
          // real trigger position instead of skipping the update. It returns
          // null only when no geometry exists at all (jsdom) — keep the last
          // valid rect rather than anchoring at the origin.
          const rect = caretLineRect(triggerRange)
          if (rect) {
            setTriggerRect(rect)
          }
        }

        // Fetch suggestions for dropdown mode
        if (detected.config.mode === 'dropdown' && detected.config.onSearch) {
          runSearch(detected.query, detected.config)
        }

        // Fire callback for callback mode
        if (detected.config.mode === 'callback' && detected.config.onActivate) {
          detected.config.onActivate({
            text: plainText,
            cursorPosition: cursorPos,
            insertChip: buildInsertChip(segments, detected),
          })
        }
      } else {
        setActiveTrigger(null)
        resetSearch()
      }
    },
    [triggers, readSegmentsFromDOM, buildInsertChip, resetSearch, runSearch],
  )

  // -----------------------------------------------------------------------
  // Dismiss trigger
  // -----------------------------------------------------------------------

  const dismissTrigger = useCallback(() => {
    editingChip.current = null
    openChipNode.current = null
    setActiveTrigger(null)
    setSelectedSuggestionIndex(0)
    resetSearch()
  }, [resetSearch])

  // -----------------------------------------------------------------------
  // Wire up edge-case event handlers
  // -----------------------------------------------------------------------

  const emitFromEvents = useCallback(
    (segments: Segment[]) => {
      eventEmission.current = segments
      onChange(segments)
    },
    [onChange],
  )

  const events = usePromptAreaEvents({
    editorRef,
    readSegmentsFromDOM,
    onChange: emitFromEvents,
    renderSegmentsToDOM,
    runTriggerDetection,
    dismissTrigger,
    triggers,
    markdownEnabled,
    normalizeBullets,
    onPaste,
    onRawPaste,
    onUndo,
    onRedo,
    onChipAdd,
    onImagePaste,
    onFilesAdd,
    takePendingUndoBase,
  })
  useEffect(() => {
    pushUndoRef.current = events.pushUndo
  }, [events.pushUndo])

  // -----------------------------------------------------------------------
  // Sync value prop -> DOM on external changes
  //
  // A layout effect, because it must run inside the commit that delivered
  // `value`. A passive effect can stay pending until the next input event,
  // whose handler moves lastRenderedValue on first; the late effect then takes
  // its older value for an external change and renders it over what was typed.
  // -----------------------------------------------------------------------

  useIsomorphicLayoutEffect(() => {
    if (isSyncing.current) return
    const rendered = lastRenderedValue.current
    if (segmentsEqual(value, rendered)) {
      if (value === rendered || chipDataEqual(value, rendered)) return
      const chips = value.filter((seg) => seg.type === 'chip')
      if (editorRef.current && updateChipDataInEditor(editorRef.current, chips)) {
        lastRenderedValue.current = value
        return
      }
    }

    renderSegmentsToDOM(value)
    // An authoritative external render invalidates the trailing-input handoff:
    // the next input edits this value, not the ended composition's commit.
    postCompositionUndo.current = null
    if (events.isComposing.current) compositionBaseState.current = value

    // Normalize list prefixes (e.g., "- " → "• " when markdown is on)
    // so externally-provided segments render bullet characters correctly.
    // Asked after drawing the value as given, which is what stays if the parent
    // declines. An accepted conversion is drawn in this commit, before paint.
    if (markdownEnabled && normalizeBullets) {
      const normalized = normalizeListPrefixes(value, true)
      if (normalized !== value) onChange(normalized)
    }
  }, [value, renderSegmentsToDOM, markdownEnabled, normalizeBullets, onChange])

  // Re-render when markdown mode changes to apply/strip decorations
  // Also convert bullet characters: • ↔ - in text segments. A layout effect for
  // the same reason as the value sync above.
  const prevMarkdown = useRef(markdownEnabled)
  useIsomorphicLayoutEffect(() => {
    if (prevMarkdown.current === markdownEnabled) return
    prevMarkdown.current = markdownEnabled

    // Drawn before asking, as above: the parent may decline the conversion.
    renderSegmentsToDOM(value)
    const converted = normalizeBullets ? normalizeListPrefixes(value, markdownEnabled) : value
    if (converted !== value) onChange(converted)
  }, [markdownEnabled, normalizeBullets, renderSegmentsToDOM, value, onChange])

  // Clean up undo debounce timer on unmount
  useEffect(() => {
    return () => {
      if (undoTimer.current) clearTimeout(undoTimer.current)
    }
  }, [])

  // -----------------------------------------------------------------------
  // Handle input events
  // -----------------------------------------------------------------------

  const handleInput = useCallback(() => {
    if (isSyncing.current) return

    // During IME composition, sync model but skip trigger detection
    if (events.isComposing.current) {
      imeDirty.current = true
      // Also stored as lastRenderedValue so a controlled consumer echoing it back does not re-render and kill the composition.
      const segments = readSegmentsFromDOM()
      const emitted = maxLength != null ? truncateSegmentsToLength(segments, maxLength) : segments
      lastRenderedValue.current = emitted
      onChange(emitted)
      return
    }

    // A just-ended composition claims this one input event (the trailing
    // input Chromium fires after compositionend), so detach the claim here,
    // ahead of every early return below: whichever branch ends up handling
    // this event owes the composition its undo entry, and no later unrelated
    // input may inherit the claim.
    const afterComposition = postCompositionUndo.current
    postCompositionUndo.current = null

    // The branches that return early still have to settle that claim: push
    // the base when compositionend did not already and the content really
    // moved away from it. The base was read by readSegmentsFromDOM, which
    // splits decoration elements into their own segments where the scanner
    // merges them, so identical content compares equal only as plain text.
    const settleClaimedUndo = (finalText: string) => {
      if (!afterComposition || afterComposition.pushed) return
      if (segmentsToPlainText(afterComposition.base) !== finalText) {
        events.pushUndo(afterComposition.base)
      }
    }

    const editor = editorRef.current

    // One snapshot of the selection, read BEFORE any DOM mutation below —
    // stripping the decoration elements detaches the selection's anchor node
    // and would lose the position. The scan resolves it into an offset and the
    // scoped-decoration branch reuses the same boundary point, so a keystroke
    // reads the selection once.
    const selRange = editor ? getSelectionRange() : null

    // One scan produces the segment model, the plain text, and the caret
    // offset every branch below needs. Only when the browser inserted an
    // element the scan cannot model (a block wrapper, an unknown inline tag)
    // does the legacy normalize-then-read path run — it rewrites the DOM to
    // the flat shape first, because unwrapping those elements changes the
    // plain text.
    let segments: Segment[] = []
    let plainText = ''
    let savedCursorOffset: number | null = null
    let domNormalized = false
    // Line scoping is only trustworthy when the DOM holds nothing but our own
    // flat shapes and every newline is a real <br> (a literal "\n" inside a
    // text node would put line content out of the caret line's node range).
    let scopedEligible = false
    if (editor) {
      const scan = scanEditorDOM(
        editor,
        selRange ? { node: selRange.startContainer, offset: selRange.startOffset } : null,
      )
      savedCursorOffset = scan.cursorOffset
      if (scan.sawForeignElement) {
        normalizeEditorDOM(editor)
        domNormalized = true
        segments = readSegmentsFromDOM()
        plainText = segmentsToPlainText(segments)
      } else {
        segments = scan.segments
        plainText = scan.plainText
        scopedEligible = !scan.sawNewlineInText
      }
    }

    // Enforce maxLength: if the edit pushed the editor past the cap, truncate
    // back to maxLength characters and keep the caret where the user was
    // editing (clamped to the cap) rather than forcing it to the end. On the
    // clean-scan path the selection hasn't moved since savedCursorOffset was
    // captured, so re-reading it would return the same offset; after the
    // foreign-element normalize, the DOM (and possibly the text, via block
    // unwrapping) changed, so measure the caret fresh — as the pre-scan
    // implementation did.
    if (maxLength != null && editor && plainText.length > maxLength) {
      const caret = domNormalized ? getCursorOffset(editor) : savedCursorOffset
      const truncated = truncateSegmentsToLength(segments, maxLength)
      const truncatedText = segmentsToPlainText(truncated)
      settleClaimedUndo(truncatedText)
      lastRenderedValue.current = truncated
      onChange(truncated)
      renderSegmentsToDOM(truncated)
      const clamped = caret != null ? Math.min(caret, maxLength) : maxLength
      setCursorAtOffset(editor, clamped)
      runTriggerDetection({
        segments: truncated,
        plainText: truncatedText,
        cursorPos: clamped,
      })
      return
    }

    // Check for list auto-formatting (e.g., "- " -> "bullet ")
    if (markdownEnabled && normalizeBullets && editor && savedCursorOffset !== null) {
      const formatted = autoFormatListPrefix(segments, savedCursorOffset, plainText)
      if (formatted) {
        const formattedText = segmentsToPlainText(formatted.segments)
        settleClaimedUndo(formattedText)
        lastRenderedValue.current = formatted.segments
        onChange(formatted.segments)
        renderSegmentsToDOM(formatted.segments)
        setCursorAtOffset(editor, formatted.cursorOffset)
        runTriggerDetection({
          segments: formatted.segments,
          plainText: formattedText,
          cursorPos: formatted.cursorOffset,
        })
        return
      }
    }

    // Native structural edits (e.g. a Backspace that deleted or merged a list
    // row) bypass applyEditResult, so rebuild ordered-list numbering here too.
    // handleInput fires on every keystroke, so gate on a genuine ordered-list
    // run — this renumbers a real list (1,2,4 → 1,2,3) but leaves incidental
    // numeric prose ("1985. Born / 2020. Died") untouched.
    let nextSegments = segments
    let nextPlainText = plainText
    let renumberedCursor: number | null = null
    if (markdownEnabled && savedCursorOffset !== null) {
      // A keystroke on a plain line of an already-settled model cannot have
      // changed the list structure, so the per-line scan of the whole
      // document is skipped: a settled model with no run stays run-free, and
      // a settled model with a run is already numbered.
      const settled = settledListRun.current
      const structureUnchanged =
        settled !== null &&
        settled.segments === lastRenderedValue.current &&
        isPlainLineEdit(settled.plainText, plainText, savedCursorOffset)
      if (!structureUnchanged && hasOrderedListRun(plainText)) {
        const renumbered = renumberOrderedListSegments(segments, plainText)
        if (renumbered.edits.length > 0) {
          nextSegments = renumbered.segments
          nextPlainText = segmentsToPlainText(renumbered.segments)
          renumberedCursor = remapOffset(savedCursorOffset, renumbered.edits)
        }
      }
    }

    // Debounced undo: capture the pre-edit state at the start of a typing
    // session and push it to the undo stack after UNDO_DEBOUNCE_MS of idle.
    const contentChanged = !segmentsEqual(nextSegments, lastRenderedValue.current)

    // The mutation a claimed event carries is part of the composition that
    // just ended, so it must not open a new undo group seeded with the
    // intermediate compositionend snapshot — the composition's own base is
    // the only entry this session gets.
    if (afterComposition) {
      if (!afterComposition.pushed && contentChanged) {
        events.pushUndo(afterComposition.base)
      }
    } else if (contentChanged) {
      if (!undoBaseState.current) undoBaseState.current = lastRenderedValue.current
      if (undoTimer.current) clearTimeout(undoTimer.current)
      undoTimer.current = setTimeout(() => {
        if (undoBaseState.current) {
          events.pushUndo(undoBaseState.current)
          undoBaseState.current = null
        }
        undoTimer.current = null
      }, UNDO_DEBOUNCE_MS)
    }

    lastRenderedValue.current = nextSegments
    settledListRun.current =
      markdownEnabled && savedCursorOffset !== null
        ? { segments: nextSegments, plainText: nextPlainText }
        : null
    if (contentChanged) onChange(nextSegments)

    // Apply the recomputed model to the DOM. A renumber rewrites text nodes,
    // so it needs a full re-render (which also re-decorates). Otherwise the
    // decoration cycle — strip stale decorations, re-apply fresh ones — runs
    // scoped to the caret's <br>-delimited line: a native single-caret edit
    // can only have touched that line, and every decoration is line-local, so
    // the other lines' decorations are still exactly what a full pass would
    // produce. Anything that makes the scope uncertain (foreign elements,
    // literal newlines in text, no collapsed in-editor selection) falls back
    // to the full normalize + decorate.
    let finalCursor = savedCursorOffset
    if (editor) {
      if (renumberedCursor !== null) {
        renderSegmentsToDOM(nextSegments)
        setCursorAtOffset(editor, renumberedCursor)
        finalCursor = renumberedCursor
      } else {
        let scoped = false
        // Whether the caret still has to be re-established. The browser
        // already left it at savedCursorOffset when it applied the native
        // edit, so the restore is only load-bearing when the decoration cycle
        // replaced the nodes it was anchored in — and it is not free: it walks
        // the document to map the offset back to a node, then hands the engine
        // a new selection range, both of which cost O(document).
        //
        // Skipping is only provably identical when the caret sits in a text
        // node: the offset then maps back to that same node at that same
        // offset. Any other anchor (inside a chip, at an element boundary)
        // can resolve to a different-but-equivalent spot, and re-placing it is
        // what normalizes that — so those keep the restore. So does offset 0
        // on a decorated line, where the end of the decoration before it is
        // the same position.
        let needsCaretRestore = true
        if (scopedEligible && !imeDirty.current) {
          if (selRange && selRange.collapsed && editor.contains(selRange.startContainer)) {
            const bounds = findLineBounds(editor, selRange.startContainer, selRange.startOffset)
            if (bounds) {
              // Read ahead of the mutation, which moves a live range.
              const { startContainer, startOffset } = selRange
              const { mutated, decorated } = redecorateLine(
                editor,
                markdownEnabled,
                headingsEnabled,
                bounds,
                isInsideCodeBlock(nextPlainText, savedCursorOffset ?? 0),
              )
              restyleCodeBelow(editor, nextPlainText, savedCursorOffset ?? 0, bounds)
              scoped = true
              needsCaretRestore =
                mutated || !isTextNode(startContainer) || (decorated && startOffset === 0)
            }
          }
        }
        if (!scoped) {
          if (!domNormalized) {
            normalizeEditorDOM(editor)
          }
          decorateEditor(editor, markdownEnabled, headingsEnabled)
          imeDirty.current = false
        }
        if (savedCursorOffset !== null && needsCaretRestore) {
          // scroll: false — this placement only re-establishes the caret that
          // native editing just revealed, and the correction's layout read
          // would force a reflow on every keystroke.
          setCursorAtOffset(editor, savedCursorOffset, { scroll: false })
        }
      }
    }

    runTriggerDetection({
      segments: nextSegments,
      plainText: nextPlainText,
      cursorPos: finalCursor,
    })
  }, [
    onChange,
    readSegmentsFromDOM,
    runTriggerDetection,
    renderSegmentsToDOM,
    markdownEnabled,
    headingsEnabled,
    restyleCodeBelow,
    normalizeBullets,
    maxLength,
    events,
  ])

  // -----------------------------------------------------------------------
  // Chip click delegation
  // -----------------------------------------------------------------------

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target
      if (!(target instanceof Node)) return

      const editor = editorRef.current
      if (!editor) return

      // Walk from the click target up to find a link or chip element
      let node: Node | null = target
      while (node && node !== editor) {
        // Check for URL link click — only navigate on Cmd/Ctrl+Click;
        // plain click just positions the cursor for editing.
        if (isLinkElement(node)) {
          if (e.metaKey || e.ctrlKey) {
            e.preventDefault()
            onLinkClick?.(node.href)
            window.open(node.href, '_blank', 'noopener,noreferrer')
            return
          }
          // Plain click: let the browser place the cursor inside the link text
          break
        }

        if (isChipElement(node)) {
          // Spawn ripple effect. `isChipElement` has already narrowed `node`
          // to HTMLElement, so no cast is needed.
          const rect = node.getBoundingClientRect()
          const ripple = document.createElement('span')
          ripple.className = 'prompt-area-chip-ripple'
          const size = Math.max(rect.width, rect.height)
          ripple.style.width = `${size}px`
          ripple.style.height = `${size}px`
          ripple.style.left = `${e.clientX - rect.left - size / 2}px`
          ripple.style.top = `${e.clientY - rect.top - size / 2}px`
          node.appendChild(ripple)
          ripple.addEventListener('animationend', () => ripple.remove())

          const chip = chipNodeToSegment(node)
          if (chip) {
            // Native chip-click dropdown: reopen this trigger's suggestions
            // anchored to the chip so the selection can replace it in place.
            // Gated on `!disabled` — a disabled composer must not accept edits
            // through any path, including this one.
            const config = triggers.find((t) => t.char === chip.trigger)
            // A click on THIS exact chip element while its own dropdown was
            // open just closed it (see `suppressReopenChip` and
            // `handleMouseDown`) — treat that as a toggle-close, not a reopen.
            const wasOpenForThisChip = suppressReopenChip.current === node
            suppressReopenChip.current = null
            if (
              !disabled &&
              !wasOpenForThisChip &&
              config?.reopenOnChipClick &&
              config.mode === 'dropdown' &&
              config.onSearch
            ) {
              const childIdx = indexOfChildNode(editor, node)
              editingChip.current = {
                chip,
                segIndex: domChildIndexToSegmentIndex(editor, childIdx),
              }
              openChipNode.current = node
              setActiveTrigger({ config, startOffset: 0, query: '' })
              setSelectedSuggestionIndex(0)
              setTriggerRect(rect)
              runSearch('', config)
            }
            onChipClick?.(chip)
          }
          return
        }
        node = node.parentNode
      }
    },
    [onChipClick, onLinkClick, triggers, runSearch, disabled],
  )

  // -----------------------------------------------------------------------
  // Chip mousedown delegation — feeds `suppressReopenChip` for handleClick's
  // toggle-close detection. See `openChipNode`/`suppressReopenChip` above for
  // why this needs to be a real mousedown listener rather than piggybacking
  // on `dismissTrigger`.
  // -----------------------------------------------------------------------

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    // A click repositions the caret, so the next input is a fresh edit rather
    // than an ended composition's trailing event.
    postCompositionUndo.current = null

    const target = e.target
    const editor = editorRef.current
    if (!editor || !(target instanceof Node)) {
      suppressReopenChip.current = null
      return
    }

    let node: Node | null = target
    while (node && node !== editor) {
      if (isChipElement(node)) {
        suppressReopenChip.current = openChipNode.current === node ? node : null
        return
      }
      node = node.parentNode
    }
    suppressReopenChip.current = null
  }, [])

  // -----------------------------------------------------------------------
  // Remove a chip node from DOM and sync model
  // -----------------------------------------------------------------------

  const removeChipNodeFromDOM = useCallback(
    (editor: HTMLElement, chipNode: HTMLElement): boolean => {
      const segments = readSegmentsFromDOM()
      const chipIdx = indexOfChildNode(editor, chipNode)
      if (chipIdx === -1) return false

      const segIdx = domChildIndexToSegmentIndex(editor, chipIdx)
      const deletedChip = segments[segIdx]
      const newSegments = removeChipAtIndex(segments, segIdx)
      events.pushUndo(segments)
      onChange(newSegments)
      renderSegmentsToDOM(newSegments, segmentsToPlainText(segments.slice(0, segIdx)).length)

      if (deletedChip?.type === 'chip') {
        onChipDelete?.(deletedChip)
      }

      return true
    },
    [readSegmentsFromDOM, events, onChange, renderSegmentsToDOM, onChipDelete],
  )

  // -----------------------------------------------------------------------
  // Revert an auto-resolved chip back to plain text
  // -----------------------------------------------------------------------

  const revertChipNodeToText = useCallback(
    (editor: HTMLElement, chipNode: HTMLElement): boolean => {
      const segments = readSegmentsFromDOM()
      const chipIdx = indexOfChildNode(editor, chipNode)
      if (chipIdx === -1) return false

      const segIdx = domChildIndexToSegmentIndex(editor, chipIdx)
      const revertedChip = segments[segIdx]
      const result = revertChipAtIndex(segments, segIdx)
      if (!result) return false

      // The caret goes to the end of the reverted text.
      const targetOffset =
        segmentsToPlainText(segments.slice(0, segIdx)).length + result.revertedText.length

      events.pushUndo(segments)
      onChange(result.segments)
      renderSegmentsToDOM(result.segments, targetOffset)

      if (revertedChip?.type === 'chip') {
        onChipDelete?.(revertedChip)
      }

      return true
    },
    [readSegmentsFromDOM, events, onChange, renderSegmentsToDOM, onChipDelete],
  )

  // -----------------------------------------------------------------------
  // Chip backspace (delete chip behind cursor as whole unit)
  // -----------------------------------------------------------------------

  const handleChipBackspace = useCallback((): boolean => {
    const editor = editorRef.current
    if (!editor) return false

    const range = getSelectionRange()
    if (!range || !range.collapsed) return false

    const node = range.startContainer
    const offset = range.startOffset

    // Case 1: cursor is at the editor level (between child nodes)
    if (node === editor && offset > 0) {
      const prevChild = editor.childNodes[offset - 1]
      if (prevChild && isChipElement(prevChild)) {
        if (getChipAutoResolved(prevChild)) {
          return revertChipNodeToText(editor, prevChild)
        }
        return removeChipNodeFromDOM(editor, prevChild)
      }
    }

    // Case 2: cursor is at start of a text node, check previous sibling
    if (node.nodeType === Node.TEXT_NODE && offset === 0) {
      const directChild = getDirectChildContaining(editor, node)
      if (!directChild) return false

      let prevSibling = directChild.previousSibling
      while (
        prevSibling &&
        prevSibling.nodeType === Node.TEXT_NODE &&
        prevSibling.textContent === ''
      ) {
        prevSibling = prevSibling.previousSibling
      }
      if (prevSibling && isChipElement(prevSibling)) {
        if (getChipAutoResolved(prevSibling)) {
          return revertChipNodeToText(editor, prevSibling)
        }
        return removeChipNodeFromDOM(editor, prevSibling)
      }
    }

    return false
  }, [removeChipNodeFromDOM, revertChipNodeToText])

  // -----------------------------------------------------------------------
  // Chip forward delete (delete chip in front of cursor)
  // -----------------------------------------------------------------------

  const handleChipForwardDelete = useCallback((): boolean => {
    const editor = editorRef.current
    if (!editor) return false

    const range = getSelectionRange()
    if (!range || !range.collapsed) return false

    const node = range.startContainer
    const offset = range.startOffset

    // Case 1: cursor at the editor level
    if (node === editor && offset < editor.childNodes.length) {
      const nextChild = editor.childNodes[offset]
      if (nextChild && isChipElement(nextChild)) {
        return removeChipNodeFromDOM(editor, nextChild)
      }
    }

    // Case 2: cursor at end of a text node, check next sibling
    if (node.nodeType === Node.TEXT_NODE && offset === (node.textContent ?? '').length) {
      const directChild = getDirectChildContaining(editor, node)
      if (!directChild) return false

      let nextSibling = directChild.nextSibling
      while (
        nextSibling &&
        nextSibling.nodeType === Node.TEXT_NODE &&
        nextSibling.textContent === ''
      ) {
        nextSibling = nextSibling.nextSibling
      }
      if (nextSibling && isChipElement(nextSibling)) {
        return removeChipNodeFromDOM(editor, nextSibling)
      }
    }

    return false
  }, [removeChipNodeFromDOM])

  // -----------------------------------------------------------------------
  // Auto-resolve active trigger on space
  // -----------------------------------------------------------------------

  const autoResolveActiveTrigger = useCallback(
    (trigger: ActiveTrigger) => {
      const segments = readSegmentsFromDOM()
      const query = trigger.query

      // Create a synthetic suggestion so onSelect can customize display text
      const syntheticSuggestion: TriggerSuggestion = {
        value: query,
        label: query,
      }

      const displayText = trigger.config.onSelect?.(syntheticSuggestion) ?? query

      const chipData = {
        value: query,
        displayText: displayText || query,
        autoResolved: true,
      }
      const result = resolveChip(segments, trigger, chipData)

      events.pushUndo(segments)
      onChange(result.segments)
      renderSegmentsToDOM(result.segments)

      onChipAdd?.({
        type: 'chip',
        trigger: trigger.config.char,
        ...chipData,
      })

      // Position cursor after the auto-resolved chip + trailing space
      const editor = editorRef.current
      if (editor) {
        setCursorAtOffset(editor, result.cursorOffset)
      }

      dismissTrigger()
    },
    [readSegmentsFromDOM, events, onChange, renderSegmentsToDOM, dismissTrigger, onChipAdd],
  )

  // -----------------------------------------------------------------------
  // Select a suggestion from the dropdown
  // -----------------------------------------------------------------------

  const selectSuggestionInternal = useCallback(
    (suggestion: TriggerSuggestion) => {
      if (!activeTrigger) return

      const segments = readSegmentsFromDOM()
      const displayText = activeTrigger.config.onSelect?.(suggestion) ?? suggestion.label

      const chipData = {
        value: suggestion.value,
        displayText: displayText || suggestion.label,
        data: suggestion.data,
      }

      // Chip-click dropdown (`reopenOnChipClick`): replace the clicked chip in
      // place instead of resolving typed trigger text at the caret. Disabled
      // is re-checked here (not just at open time) in case the composer
      // became disabled while the popover was still open.
      const editing = editingChip.current
      if (editing) {
        const editor = editorRef.current
        if (editor && !disabled) {
          // Re-verify the click-time index still holds the same chip — the
          // model may have shifted (external value update, undo/redo) while
          // the dropdown was open. If it moved, recover ONLY when exactly one
          // chip in the document now matches trigger+value: with duplicates,
          // guessing risks silently editing the wrong instance, which is
          // worse than the no-op this falls back to.
          const atIndex = segments[editing.segIndex]
          const stillThere =
            atIndex?.type === 'chip' &&
            atIndex.trigger === editing.chip.trigger &&
            atIndex.value === editing.chip.value
          const segIdx = stillThere
            ? editing.segIndex
            : (() => {
                const matches: number[] = []
                segments.forEach((seg, i) => {
                  if (
                    seg.type === 'chip' &&
                    seg.trigger === editing.chip.trigger &&
                    seg.value === editing.chip.value
                  ) {
                    matches.push(i)
                  }
                })
                return matches.length === 1 ? matches[0] : -1
              })()
          const oldChip = segIdx !== -1 ? segments[segIdx] : undefined

          if (oldChip?.type === 'chip') {
            const newChip: ChipSegment = {
              type: 'chip',
              trigger: activeTrigger.config.char,
              ...chipData,
            }
            let newSegments = segments.map((seg, i) => (i === segIdx ? newChip : seg))

            // Guarantee a real landing spot after the replaced chip, mirroring
            // resolveChip's trailing-space convention (prompt-area-engine.ts):
            // if the new chip is now the last segment (or directly followed by
            // another chip), the caret would land at a bare element boundary
            // with no text node, which some engines fail to render/snap a
            // visible caret at.
            const nextSeg = newSegments[segIdx + 1]
            const insertedSpace = !nextSeg || nextSeg.type !== 'text' || nextSeg.text.length === 0
            if (insertedSpace) {
              newSegments = [
                ...newSegments.slice(0, segIdx + 1),
                { type: 'text', text: ' ' },
                ...newSegments.slice(segIdx + 1),
              ]
            }

            events.pushUndo(segments)
            onChange(newSegments)
            renderSegmentsToDOM(newSegments)

            // Same value + display text + data: treat as a no-op confirmation
            // rather than a destructive delete+add — onChipDelete is
            // documented as firing on backspace/forward-delete, not on
            // re-confirming the already-selected suggestion.
            const unchanged =
              oldChip.value === newChip.value &&
              oldChip.displayText === newChip.displayText &&
              safeJsonStringify(oldChip.data) === safeJsonStringify(newChip.data)
            if (!unchanged) {
              onChipDelete?.(oldChip)
              onChipAdd?.(newChip)
            }

            // +1 when a space was inserted, matching resolveChip's own
            // "+1 accounts for the trailing space after the chip" placement —
            // landing exactly at the chip's end would put the caret at the
            // same bare element boundary the inserted space exists to avoid.
            const caretOffset =
              segmentsToPlainText(newSegments.slice(0, segIdx + 1)).length + (insertedSpace ? 1 : 0)
            setCursorAtOffset(editor, caretOffset)
          }
        }

        dismissTrigger()
        setTimeout(() => {
          editorRef.current?.focus()
        }, 0)
        return
      }

      const result = resolveChip(segments, activeTrigger, chipData)

      events.pushUndo(segments)
      onChange(result.segments)
      renderSegmentsToDOM(result.segments)

      onChipAdd?.({
        type: 'chip',
        trigger: activeTrigger.config.char,
        ...chipData,
      })

      // Position cursor after the chip + trailing space
      const editor = editorRef.current
      if (editor) {
        setCursorAtOffset(editor, result.cursorOffset)
      }

      dismissTrigger()

      // Refocus editor after popover interaction
      setTimeout(() => {
        editorRef.current?.focus()
      }, 0)
    },
    [
      activeTrigger,
      readSegmentsFromDOM,
      onChange,
      renderSegmentsToDOM,
      dismissTrigger,
      onChipAdd,
      onChipDelete,
      events,
      disabled,
    ],
  )

  const selectSuggestion = selectSuggestionInternal

  // Chip-click dropdown: once the empty-query suggestions arrive, preselect
  // the chip's current value so the list opens "on" the existing choice.
  useEffect(() => {
    const editing = editingChip.current
    if (!editing || !activeTrigger?.config.reopenOnChipClick) return
    const idx = suggestions.findIndex((s) => s.value === editing.chip.value)
    if (idx > 0) setSelectedSuggestionIndex(idx)
  }, [suggestions, activeTrigger])

  // -----------------------------------------------------------------------
  // Handle key events
  // -----------------------------------------------------------------------

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        events.isComposing.current ||
        e.nativeEvent.isComposing ||
        e.nativeEvent.keyCode === 229
      ) {
        return
      }
      if (editorRef.current) moveSelectionOutOfChips(editorRef.current)

      // Any real keydown bounds a just-ended composition's claim on the next
      // input event: Chromium's trailing input follows compositionend with no
      // keydown possible in between, so a keydown here means the next input
      // belongs to a new keystroke, not the ended composition. (Placed after
      // the guard above so composition keydowns don't release the claim.)
      postCompositionUndo.current = null

      const applyEditResult = (
        editor: HTMLDivElement,
        result: { segments: Segment[]; cursorOffset: number },
      ) => {
        // Ordered-list numbers are a projection of position: rebuild them on
        // every structural edit and remap the caret across any digit-run width
        // changes. No-op (same reference) when there are no ordered lists.
        let { segments, cursorOffset } = result
        if (markdownEnabled) {
          const renumbered = renumberOrderedListSegments(segments)
          segments = renumbered.segments
          cursorOffset = remapOffset(cursorOffset, renumbered.edits)
        }
        lastRenderedValue.current = segments
        onChange(segments)
        renderSegmentsToDOM(segments)
        setCursorAtOffset(editor, cursorOffset)
      }

      const applyListEdit = (
        editor: HTMLDivElement,
        before: Segment[],
        result: { segments: Segment[]; cursorOffset: number },
      ) => {
        events.pushUndo(before)
        applyEditResult(editor, result)
      }

      const tryListContinuation = (editor: HTMLDivElement): boolean => {
        if (!markdownEnabled) return false
        const segments = readSegmentsFromDOM()
        const cursorPos = getCursorOffset(editor)
        if (cursorPos === null) return false
        const plainText = segmentsToPlainText(segments)
        if (!getListContext(plainText, cursorPos)) return false
        const result = insertListContinuation(segments, cursorPos)
        if (result) applyListEdit(editor, segments, result)
        return true
      }

      // 1. Flush pending undo debounce so Cmd+Z has the latest checkpoint
      if (undoBaseState.current && getHistoryShortcut(e)) {
        const base = takePendingUndoBase()
        if (base) events.pushUndo(base)
      }

      // 1a. Undo/redo intercept
      if (events.handleKeyDownForUndoRedo(e)) return

      // 1.5 Markdown formatting shortcuts (Cmd+B bold, Cmd+I italic)
      if (
        markdownEnabled &&
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        (e.key === 'b' || e.key === 'i')
      ) {
        e.preventDefault()
        const editor = editorRef.current
        if (!editor) return

        const offsets = getSelectionOffsets(editor)
        if (!offsets || offsets.start === offsets.end) return

        const marker = e.key === 'b' ? '**' : '*'
        const currentSegments = readSegmentsFromDOM()
        events.pushUndo(currentSegments)

        const result = toggleMarkdownWrap(currentSegments, offsets.start, offsets.end, marker)
        if (!result) return

        lastRenderedValue.current = result.segments
        onChange(result.segments)
        renderSegmentsToDOM(result.segments)
        setSelectionAtOffsets(editor, result.selectionStart, result.selectionEnd)
        return
      }

      // 1.75 Launch triggers: a trigger with mode 'launch' fires onActivate on
      // keydown and suppresses the char so it never enters the editor — for
      // opening an external surface (dialog, palette). The DOM read is gated on
      // the typed key actually matching a launch char, so it stays off the hot
      // path. insertChip still inserts a chip at the cursor if the consumer
      // wants one after the external selection.
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1) {
        const launcher = triggers.find((t) => t.mode === 'launch' && t.char === e.key)
        const editor = editorRef.current
        if (launcher?.onActivate && editor) {
          const cursorPos = getCursorOffset(editor)
          if (cursorPos !== null) {
            const segments = readSegmentsFromDOM()
            const plainText = segmentsToPlainText(segments)
            if (isValidTriggerPosition(plainText, cursorPos, launcher.position)) {
              e.preventDefault()
              launcher.onActivate({
                text: plainText,
                cursorPosition: cursorPos,
                insertChip: buildInsertChip(
                  replaceTextRange(segments, cursorPos, cursorPos, launcher.char),
                  { config: launcher, startOffset: cursorPos, query: '' },
                ),
              })
              return
            }
          }
        }
      }

      // 2. Trigger dropdown navigation. Gated on the dropdown actually being
      // ON SCREEN, which matches TriggerPopover's own render condition
      // (non-empty suggestions, OR loading/error/emptyMessage) rather than
      // just `suggestions.length > 0` — otherwise a popover left open in a
      // loading/empty state (e.g. right after a chip-click reopen, before its
      // empty-query search resolves) lets Enter fall through to onSubmit and
      // Escape fall through to onEscape while still visibly on screen.
      const dropdownVisible =
        activeTrigger &&
        activeTrigger.config.mode === 'dropdown' &&
        (suggestions.length > 0 ||
          suggestionsLoading ||
          suggestionsError !== null ||
          !!activeTrigger.config.emptyMessage)
      if (dropdownVisible) {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          if (suggestions.length > 0) {
            setSelectedSuggestionIndex((prev) => Math.min(prev + 1, suggestions.length - 1))
          }
          return
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          if (suggestions.length > 0) {
            setSelectedSuggestionIndex((prev) => Math.max(prev - 1, 0))
          }
          return
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault()
          const selected = suggestions[selectedSuggestionIndex]
          if (selected) {
            selectSuggestionInternal(selected)
          }
          return
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          dismissTrigger()
          return
        }
      }

      // 2.5. Auto-resolve on Space when trigger has resolveOnSpace
      if (e.key === ' ' && activeTrigger && activeTrigger.config.resolveOnSpace) {
        const query = activeTrigger.query.trim()
        if (query.length > 0) {
          e.preventDefault()
          autoResolveActiveTrigger(activeTrigger)
          return
        }
      }

      // 2.55. Caret movement next to a chip, where browsers go astray
      if (editorRef.current && moveCaretByKey(editorRef.current, e)) {
        e.preventDefault()
        return
      }

      // 2.6. Tab/Shift+Tab for list indentation (only when trigger dropdown is NOT open)
      if (markdownEnabled && e.key === 'Tab' && !activeTrigger) {
        const editor = editorRef.current
        if (editor) {
          const segments = readSegmentsFromDOM()
          const plainText = segmentsToPlainText(segments)
          const cursorPos = getCursorOffset(editor)
          if (cursorPos !== null) {
            const ctx = getListContext(plainText, cursorPos)
            if (ctx) {
              e.preventDefault()
              const result = e.shiftKey
                ? outdentListItem(segments, cursorPos)
                : indentListItem(segments, cursorPos)
              if (result) applyListEdit(editor, segments, result)
              return
            }
          }
        }
      }

      // Insert a newline at the model level (avoids the browser's broken
      // contentEditable behaviour near <a> elements).
      const insertPlainNewline = (editor: HTMLDivElement): void => {
        const offsets = getSelectionOffsets(editor)
        if (!offsets) return
        const scan = scanEditorDOM(editor)
        const cleanScan = !scan.sawForeignElement && !scan.sawNewlineInText
        const currentSegments = cleanScan ? scan.segments : readSegmentsFromDOM()
        events.pushUndo(currentSegments)
        const newSegments = replaceTextRange(currentSegments, offsets.start, offsets.end, '\n')

        // Surgical fast path: a full renderSegmentsToDOM tears down and
        // rebuilds (and re-decorates) the entire document, which makes every
        // newline stutter on large content. When the edit is a collapsed
        // caret in a clean flat DOM with real content, and renumbering is
        // provably a no-op, the same end state is reachable by splitting the
        // caret's text node, inserting one <br>, and re-decorating only that
        // line's range.
        if (
          cleanScan &&
          offsets.start === offsets.end &&
          scan.segments.length > 0 &&
          !imeDirty.current
        ) {
          const plainAfter =
            scan.plainText.slice(0, offsets.start) + '\n' + scan.plainText.slice(offsets.start)
          // Exact parity with applyEditResult, which renumbers unconditionally:
          // the fast path is only taken when that renumber provably does
          // nothing (renumberOrderedListLines has its own cheap no-list
          // pre-gate, so this is string work only).
          let renumberNoop = true
          if (markdownEnabled) {
            renumberNoop = renumberOrderedListSegments(newSegments, plainAfter).edits.length === 0
          }
          if (renumberNoop && insertNewlineSurgically(editor, offsets.start, plainAfter)) {
            lastRenderedValue.current = newSegments
            onChange(newSegments)
            setCursorAtOffset(editor, offsets.start + 1)
            return
          }
        }

        applyEditResult(editor, { segments: newSegments, cursorOffset: offsets.start + 1 })
      }

      // The DOM half of the fast path above. Strips the caret line's
      // decorations (so the plain-text offset maps into a direct-child text
      // node), inserts the <br>, mirrors renderSegmentsToDOM's sentinel rule
      // for a trailing newline, and re-decorates the original line's range —
      // which now spans both halves of the split. Returns false to make the
      // caller fall back to the full re-render.
      const insertNewlineSurgically = (
        editor: HTMLDivElement,
        offset: number,
        plainAfter: string,
      ): boolean => {
        const selRange = getSelectionRange()
        if (!selRange || !selRange.collapsed || !editor.contains(selRange.startContainer)) {
          return false
        }
        const bounds = findLineBounds(editor, selRange.startContainer, selRange.startOffset)
        if (!bounds) return false

        stripDecorationsInRange(editor, bounds)

        const pos = findDOMPosition(editor, offset)
        if (!pos) return false
        // A boundary offset in front of an atomic child (a leading chip, a
        // <br> on an empty line) resolves BEFORE that element, which is where
        // the model puts the newline too, so those cases insert here. An
        // offset that falls INSIDE a chip has no such position — the chip is
        // atomic, so findDOMPosition answers with the spot after it, which is
        // not where the model's newline goes. Only proceed when the mapping
        // round-trips to the exact offset; otherwise the full re-render
        // handles it.
        if (getTextOffsetAtPoint(editor, pos.node, pos.offset) !== offset) return false

        const br = document.createElement('br')
        if (pos.node === editor) {
          editor.insertBefore(br, editor.childNodes[pos.offset] ?? null)
        } else if (isTextNode(pos.node) && pos.node.parentNode === editor) {
          const text = pos.node.textContent ?? ''
          if (pos.offset <= 0) {
            editor.insertBefore(br, pos.node)
          } else if (pos.offset >= text.length) {
            editor.insertBefore(br, pos.node.nextSibling)
          } else {
            const tail = pos.node.splitText(pos.offset)
            editor.insertBefore(br, tail)
          }
        } else {
          // A position inside a nested element — shouldn't happen after the
          // strip, so let the full re-render canonicalize instead.
          return false
        }

        // renderSegmentsToDOM's rule: a trailing real <br> needs the sentinel
        // so the final newline stays visible. Checking the actual last child
        // (not just the inserted one) also repairs a bare trailing <br> the
        // user exposed by deleting a previous sentinel.
        appendSentinelIfNeeded(editor)

        decorateEditor(
          editor,
          markdownEnabled,
          headingsEnabled,
          bounds,
          isInsideCodeBlock(plainAfter, offset),
        )
        restyleCodeBelow(editor, plainAfter, offset + 1, bounds)
        return true
      }

      // 2.8 Shift+Enter always inserts a newline (after a list-continuation check).
      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault()
        const editor = editorRef.current
        if (editor && !tryListContinuation(editor)) insertPlainNewline(editor)
        return
      }

      // 3. Enter without Shift (skipping IME): continue a list, else submit, else
      // insert a newline. An unset `submitOnEnter` submits only on a fine pointer,
      // since a touch keyboard has no Shift+Enter. Read at keydown, not render, to
      // stay hydration-safe.
      if (e.key === 'Enter' && !e.shiftKey) {
        const editor = editorRef.current
        if (editor && tryListContinuation(editor)) {
          e.preventDefault()
          return
        }
        if (submitOnEnter ?? !isCoarsePrimaryPointer()) {
          e.preventDefault()
          onSubmit?.(readSegmentsFromDOM())
          return
        }
        e.preventDefault()
        if (editor) insertPlainNewline(editor)
        return
      }

      // 4. Escape
      if (e.key === 'Escape' && onEscape) {
        onEscape()
        return
      }

      // 4.5 Non-collapsed selection delete (Backspace/Delete across <a> boundaries)
      if (e.key === 'Backspace' || e.key === 'Delete') {
        const editor = editorRef.current
        if (editor) {
          const offsets = getSelectionOffsets(editor)
          if (offsets && offsets.start !== offsets.end) {
            e.preventDefault()
            const currentSegments = readSegmentsFromDOM()
            events.pushUndo(currentSegments)
            const newSegments = replaceTextRange(currentSegments, offsets.start, offsets.end, '')
            applyEditResult(editor, { segments: newSegments, cursorOffset: offsets.start })
            runTriggerDetection()
            return
          }
        }
      }

      // 5. Backspace: check list prefix removal, then chip deletion
      if (e.key === 'Backspace') {
        const editor = editorRef.current
        if (editor) {
          const segments = readSegmentsFromDOM()
          const cursorPos = getCursorOffset(editor)
          if (markdownEnabled && cursorPos !== null) {
            const result = removeListPrefix(segments, cursorPos)
            if (result) {
              e.preventDefault()
              applyListEdit(editor, segments, result)
              runTriggerDetection()
              return
            }
          }
        }
        if (handleChipBackspace()) {
          e.preventDefault()
          runTriggerDetection()
          return
        }
      }

      // 6. Delete (forward): delete chip as whole unit
      if (e.key === 'Delete' && handleChipForwardDelete()) {
        e.preventDefault()
        runTriggerDetection()
        return
      }
    },
    [
      activeTrigger,
      suggestions,
      suggestionsLoading,
      suggestionsError,
      selectedSuggestionIndex,
      onSubmit,
      submitOnEnter,
      onEscape,
      readSegmentsFromDOM,
      onChange,
      renderSegmentsToDOM,
      markdownEnabled,
      headingsEnabled,
      restyleCodeBelow,
      dismissTrigger,
      handleChipBackspace,
      handleChipForwardDelete,
      autoResolveActiveTrigger,
      runTriggerDetection,
      selectSuggestionInternal,
      events,
      triggers,
      buildInsertChip,
      takePendingUndoBase,
    ],
  )

  // -----------------------------------------------------------------------
  // Imperative handle (memoized to avoid identity changes)
  // -----------------------------------------------------------------------

  const handle: PromptAreaHandle = useMemo(
    () => ({
      focus: () => editorRef.current?.focus(),
      blur: () => editorRef.current?.blur(),
      insertChip: (chip) => {
        const segments = readSegmentsFromDOM()
        const newChip: ChipSegment = { type: 'chip', ...chip }
        const newSegments: Segment[] = [...segments, newChip, { type: 'text', text: ' ' }]
        events.pushUndo(segments)
        onChange(newSegments)
        renderSegmentsToDOM(newSegments)
        onChipAdd?.(newChip)
      },
      getPlainText: () => segmentsToPlainText(readSegmentsFromDOM()),
      clear: () => {
        onChange([])
        const editor = editorRef.current
        if (editor) {
          while (editor.firstChild) editor.removeChild(editor.firstChild)
        }
        events.resetUndoHistory()
        takePendingUndoBase()
      },
      setText: (text) => {
        events.pushUndo(readSegmentsFromDOM())
        const segments = plainTextToSegments(text)
        onChange(segments)
        renderSegmentsToDOM(segments)
        const editor = editorRef.current
        if (editor) setCursorAtOffset(editor, text.length)
      },
      appendText: (text) => {
        const segments = readSegmentsFromDOM()
        events.pushUndo(segments)
        // Merge into the trailing text segment so the onChange value doesn't
        // carry two adjacent un-merged text segments.
        const last = segments[segments.length - 1]
        const next: Segment[] =
          last?.type === 'text'
            ? [...segments.slice(0, -1), { type: 'text', text: last.text + text }]
            : [...segments, { type: 'text', text }]
        onChange(next)
        renderSegmentsToDOM(next)
        const editor = editorRef.current
        if (editor) setCursorAtOffset(editor, segmentsToPlainText(next).length)
      },
      getCursorPosition: () => {
        const editor = editorRef.current
        return editor ? getCursorOffset(editor) : null
      },
      setCursorPosition: (offset) => {
        const editor = editorRef.current
        if (editor) setCursorAtOffset(editor, offset)
      },
      setCursorToEnd: () => {
        const editor = editorRef.current
        if (editor) setCursorAtOffset(editor, segmentsToPlainText(readSegmentsFromDOM()).length)
      },
      getSelection: () => {
        const editor = editorRef.current
        return editor ? getSelectionOffsets(editor) : null
      },
      setSelection: (start, end) => {
        const editor = editorRef.current
        if (editor) setSelectionAtOffsets(editor, start, end)
      },
    }),
    [readSegmentsFromDOM, onChange, renderSegmentsToDOM, onChipAdd, events, takePendingUndoBase],
  )

  // -----------------------------------------------------------------------
  // Compose event handlers
  // -----------------------------------------------------------------------

  const handleCompositionStart = useCallback(() => {
    const base = takePendingUndoBase()
    if (base) events.pushUndo(base)
    // A new composition supersedes any unconsumed trailing-input claim from
    // the previous one.
    postCompositionUndo.current = null
    compositionBaseState.current = readSegmentsFromDOM()
    events.handleCompositionStart()
  }, [events, readSegmentsFromDOM, takePendingUndoBase])

  const handleCompositionEnd = useCallback(() => {
    events.handleCompositionEnd()
    handleInput()

    const before = compositionBaseState.current
    compositionBaseState.current = null
    if (!before) {
      // No baseline: blur already closed this session's bookkeeping and the
      // compositionend arrived late. There is no composition undo entry to
      // record, and the debounced group the handleInput above just opened
      // holds the pre-composition value — cancelling it here would make the
      // committed text un-undoable. Leave the ordinary path to record it.
      return
    }

    // The composition owns this session's undo entry, so the debounced group
    // handleInput opened for the commit is redundant.
    takePendingUndoBase()

    // Push the pre-composition state as the composition's single undo entry
    // (skipped when the commit didn't change anything — or hasn't reached
    // the DOM yet). Either way, hand the base to handleInput for the one
    // trailing input event Chromium may still fire for this composition.
    const pushed = !segmentsEqual(before, readSegmentsFromDOM())
    if (pushed) events.pushUndo(before)
    postCompositionUndo.current = { base: before, pushed }
  }, [events, handleInput, readSegmentsFromDOM, takePendingUndoBase])

  const handleBlur = useCallback(() => {
    // Blur ends any in-flight composition (events.handleBlur resets the flag);
    // composition undo state must not survive into a future session.
    compositionBaseState.current = null
    postCompositionUndo.current = null
    events.handleBlur()
  }, [events])

  // Paste and cut edit the live DOM and emit what it now holds. Finish that DOM
  // the way renderSegmentsToDOM would (sentinel, decorations, caret) and record
  // it as rendered, so the value coming back is not drawn a second time.
  // Whenever the DOM isn't simply `emitted`, leave it unrecorded: the value-sync
  // effect then handles it as it does any other value.
  const adoptNativeEdit = useCallback(
    (emitted: Segment[]) => {
      const editor = editorRef.current
      if (!editor || emitted.length === 0 || emitted === lastRenderedValue.current) return
      // The value-sync effect owns list-prefix normalization.
      if (markdownEnabled && normalizeBullets && normalizeListPrefixes(emitted, true) !== emitted) {
        return
      }
      // A consumer callback may have edited the content since.
      if (!segmentsEqual(readSegmentsFromDOM(), emitted)) return

      const caret = getCursorOffset(editor)
      if (!restoreRenderedShape(editor)) return
      decorateEditor(editor, markdownEnabled, headingsEnabled)
      if (caret !== null) setCursorAtOffset(editor, caret)

      lastRenderedValue.current = emitted
      imeDirty.current = false
      // Same bookkeeping as an external render: this edit supersedes the
      // composition's trailing-input claim and rebases a running composition.
      postCompositionUndo.current = null
      if (events.isComposing.current) compositionBaseState.current = emitted
    },
    [readSegmentsFromDOM, markdownEnabled, headingsEnabled, normalizeBullets, events],
  )

  const runNativeEdit = useCallback(
    (
      handler: (e: React.ClipboardEvent<HTMLDivElement>) => void,
      e: React.ClipboardEvent<HTMLDivElement>,
    ) => {
      eventEmission.current = null
      handler(e)
      const emitted = eventEmission.current
      eventEmission.current = null
      if (emitted) adoptNativeEdit(emitted)
    },
    [adoptNativeEdit],
  )

  const eventHandlers = useMemo(
    () => ({
      onPaste: (e: React.ClipboardEvent<HTMLDivElement>) => runNativeEdit(events.handlePaste, e),
      onCopy: events.handleCopy,
      onCut: (e: React.ClipboardEvent<HTMLDivElement>) => runNativeEdit(events.handleCut, e),
      onDrop: events.handleDrop,
      onDragOver: events.handleDragOver,
      onCompositionStart: handleCompositionStart,
      onCompositionEnd: handleCompositionEnd,
      onBlur: handleBlur,
    }),
    [
      runNativeEdit,
      events.handlePaste,
      events.handleCopy,
      events.handleCut,
      events.handleDrop,
      events.handleDragOver,
      handleCompositionStart,
      handleCompositionEnd,
      handleBlur,
    ],
  )

  return {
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
    eventHandlers,
  }
}
