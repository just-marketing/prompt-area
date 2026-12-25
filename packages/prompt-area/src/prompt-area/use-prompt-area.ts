'use client'

import { cn } from '@/lib/utils'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  isValidTriggerPosition,
  segmentText,
  segmentsToPlainText,
  plainTextToSegments,
  segmentsEqual,
  resolveChip,
  isInsideChip,
  removeChipAtIndex,
  revertChipAtIndex,
  replaceTextRange,
  truncateSegmentsToLength,
} from './prompt-area-engine'
import {
  isHTMLElement,
  isChipElement,
  isLinkElement,
  isBRElement,
  isDecorationElement,
  isTextNode,
  chipNodeTextLength,
  chipNodeToSegment,
  getChipAutoResolved,
  getDirectChildContaining,
  segmentIndexOfNode,
  appendLines,
  normalizeEditorDOM,
  createDecorator,
  stripDecorationsInRange,
  redecorateLine,
  safeJsonStringify,
  writeChipData,
  chipDataEqual,
  updateChipDataInEditor,
  adoptFillerAsSentinel,
  appendSentinelIfNeeded,
  restoreRenderedShape,
  getSelectionRange,
  isCoarsePrimaryPointer,
} from './dom-helpers'
import type { DecorateBounds } from './dom-helpers'
import { allFeatures, type PromptAreaFeatures } from './features'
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
  getVisibleSibling,
  moveSelectionOutOfChips,
  moveCaretByKey,
} from './cursor-helpers'
import { usePromptAreaEvents, getHistoryShortcut } from './use-prompt-area-events'
import type { UseTriggerSearchReturn } from './use-trigger-search'
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect'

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
  placeDropdown: (offset: number) => void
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

const noop = () => {}
const NO_SEARCH: UseTriggerSearchReturn = {
  suggestions: [],
  suggestionsLoading: false,
  suggestionsError: null,
  search: noop,
  reset: noop,
}
/** Stands in for the search of the `suggestions` feature. */
const useNoSearch = () => NO_SEARCH

/**
 * Cuts `segments` back to `maxLength`. A chip can be past it, because picking one
 * is not capped. Typing must not take it away, so then the new text is refused by
 * returning `previous`. An edit that made the text shorter is kept as it is.
 */
function capSegments(segments: Segment[], maxLength: number, previous: Segment[]): Segment[] {
  const capped = truncateSegmentsToLength(segments, maxLength)
  const countChips = (all: Segment[]) => all.filter(({ type }) => type === 'chip').length
  if (countChips(capped) === countChips(segments)) return capped
  const lengthOf = (all: Segment[]) => segmentsToPlainText(all).length
  return lengthOf(segments) > lengthOf(previous) ? previous : segments
}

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
 *
 * With `mergeRuns` off, every node yields a segment of its own.
 */
export function scanEditorDOM(
  editor: HTMLElement,
  selection?: ScanSelection | null,
  mergeRuns = true,
): EditorScan {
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
    if (selection) consumed += nodeTextContribution(node)

    if (isChipElement(node)) {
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
    } else {
      // An element we can't model still reads back as its text.
      if (!isTextNode(node) && !isDecorationElement(node)) sawForeignElement = true
      const text = isTextNode(node) ? node.data : isHTMLElement(node) ? node.textContent : ''
      if (text) {
        if (text.includes('\n')) sawNewlineInText = true
        buffer += text
        if (!mergeRuns) flushBuffer()
      }
    }
  }
  if (childIndex === caretChildIndex) cursorOffset = consumed
  flushBuffer()

  // When the user empties the editor (types something, then deletes it all),
  // the browser leaves a lone filler <br> so the contentEditable block stays
  // visible and focusable. Reading that <br> as a "\n" text segment would make
  // `value` permanently non-empty and keep the placeholder hidden forever.
  // A newline we actually rendered always carries surrounding text/chip
  // content or a trailing sentinel <br>, so when neither is present the only
  // <br> nodes are filler and the editor is genuinely empty.
  const isEmpty = !hasRealContent && !hasSentinel
  return {
    segments: isEmpty ? [] : segments,
    plainText: isEmpty ? '' : plainText,
    sawForeignElement,
    sawNewlineInText,
    cursorOffset,
  }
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
  let before =
    container === editor
      ? (editor.childNodes[offset] ?? null)
      : getDirectChildContaining(editor, container)
  if (!before && container !== editor) return null

  let after = before ? before.previousSibling : editor.lastChild
  while (after && !isBRElement(after)) after = after.previousSibling
  while (before && !isBRElement(before)) before = before.nextSibling

  return { after, before }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/** The editor with every feature. */
export function usePromptArea(options: UsePromptAreaOptions): UsePromptAreaReturn {
  return usePromptAreaCore(options, allFeatures)
}

/**
 * The editor with the features it is given, which must stay the same object.
 * Everything a feature adds is reached through that object only, so an app that
 * leaves the feature out doesn't bundle its code.
 */
export function usePromptAreaCore(
  {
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
  }: UsePromptAreaOptions,
  features: PromptAreaFeatures,
): UsePromptAreaReturn {
  const markdown = markdownEnabled ? features.markdown : undefined
  const decorate = useMemo(
    () => createDecorator({ markdown, links: features.links }, headingsEnabled),
    [markdown, features, headingsEnabled],
  )

  const editorRef = useRef<HTMLDivElement | null>(null)
  const [activeTrigger, setActiveTrigger] = useState<ActiveTrigger | null>(null)
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0)
  const useSuggestionSearch = features.suggestions?.useSearch ?? useNoSearch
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
  } = useSuggestionSearch()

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
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const undoBaseState = useRef<Segment[] | null>(null)
  const takePendingUndoBase = useCallback((): Segment[] | null => {
    clearTimeout(undoTimer.current)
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

  const readSegmentsFromDOM = useCallback(
    (): Segment[] =>
      editorRef.current ? scanEditorDOM(editorRef.current, null, false).segments : [],
    [],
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
      // the rebuild below ends with `decorate`, whose passes each swap
      // one text node for a text/<span>/text run, so the editor holds a
      // different number of direct children than when the caret was captured.
      // An index would land wherever that shifted count points (mid-document
      // after a decoration-heavy paste); an offset survives because
      // findDOMPosition maps it back through the decorations. A caller that
      // removed text before the caret passes the offset it should have now.
      const savedCursor = cursorOffset ?? getCursorOffset(editor)
      const savedScrollTop = editor.scrollTop

      // Clear DOM safely (no innerHTML assignment)
      editor.replaceChildren()

      for (const seg of segments) {
        if (seg.type === 'text') {
          appendLines(editor, seg.text)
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
          chip.textContent = segmentText(seg)
          chip.setAttribute('role', 'button')
          chip.setAttribute('tabindex', '-1')
          editor.appendChild(chip)
        }
      }

      appendSentinelIfNeeded(editor)

      // Decorate URLs, markdown formatting, and list bullets in text nodes
      decorate(editor)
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
    [triggers, decorate],
  )

  // -----------------------------------------------------------------------
  // Trigger detection (extracted so events module can call it)
  // -----------------------------------------------------------------------

  // events.pushUndo, for callbacks defined before usePromptAreaEvents runs
  // (it needs runTriggerDetection, which needs buildInsertChip).
  const pushUndoRef = useRef<(segments: Segment[]) => void>(() => {})
  const flushPendingUndo = useCallback(() => {
    const base = takePendingUndoBase()
    if (base) pushUndoRef.current(base)
  }, [takePendingUndoBase])

  /** Emits and draws `segments`, recording `undoBase` first when there is one. */
  const applySegments = useCallback(
    (segments: Segment[], cursorOffset?: number, undoBase?: Segment[]) => {
      if (undoBase) pushUndoRef.current(undoBase)
      onChange(segments)
      renderSegmentsToDOM(segments, cursorOffset)
    },
    [onChange, renderSegmentsToDOM],
  )

  /** Replaces the trigger's range with a chip and puts the caret behind it. */
  const insertTriggerChip = useCallback(
    (
      segments: Segment[],
      trigger: ActiveTrigger,
      chip: Omit<ChipSegment, 'type' | 'trigger'>,
      undoBase = segments,
    ) => {
      const result = resolveChip(segments, trigger, chip)
      applySegments(result.segments, undefined, undoBase)
      onChipAdd?.({ type: 'chip', trigger: trigger.config.char, ...chip })
      if (editorRef.current) setCursorAtOffset(editorRef.current, result.cursorOffset)
    },
    [applySegments, onChipAdd],
  )

  // Builds the insertChip handed to callback/launch activations. It may run
  // well after activation (an external picker), so the undo snapshot is read at
  // call time.
  const buildInsertChip = useCallback(
    (segments: Segment[], trigger: ActiveTrigger) =>
      ({ value, displayText, data }: Omit<ChipSegment, 'type'>) =>
        insertTriggerChip(
          segments,
          trigger,
          { value, displayText, ...(data !== undefined && { data }) },
          readSegmentsFromDOM(),
        ),
    [readSegmentsFromDOM, insertTriggerChip],
  )

  // Anchors the popover to the clicked chip, or to the trigger character at the
  // given offset (not the cursor, which may have moved past it).
  // caretLineRect measures element-boundary positions too (a trigger typed right
  // after a chip or <br>). It returns null only when no geometry exists at all
  // (jsdom) — keep the last valid rect rather than anchoring at the origin, also
  // when a render has replaced the clicked chip's node.
  // A trigger that is scrolled out of the editor counts as being at its edge, so
  // that the list doesn't wander over the rest of the page.
  const placeDropdown = useCallback((offset: number) => {
    const editor = editorRef.current
    if (!editor) return
    const chip = openChipNode.current
    const rect = chip
      ? chip.isConnected && chip.getBoundingClientRect()
      : caretLineRect(createRangeAtOffset(editor, offset))
    if (!rect) return
    const { x, y, width, height } = rect
    const { top, bottom } = editor.getBoundingClientRect()
    const visibleY = bottom > top ? Math.max(top, Math.min(y, bottom - height)) : y
    setTriggerRect(new DOMRect(x, visibleY, width, height))
  }, [])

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
      // A chip's own text ("@anna") is not a trigger being typed, and "#" in
      // code is code.
      if (
        detected &&
        (isInsideChip(segments, detected.startOffset) ||
          markdown?.isInsideCode(plainText, detected.startOffset))
      ) {
        detected = null
      }

      // Typing supersedes a chip-click dropdown: whichever branch we take next,
      // the popover no longer edits the clicked chip.
      editingChip.current = null
      openChipNode.current = null

      if (detected) {
        setActiveTrigger(detected)
        setSelectedSuggestionIndex(0)

        placeDropdown(detected.startOffset)

        // Fetch suggestions for dropdown mode
        if (detected.config.mode === 'dropdown') {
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
    [
      triggers,
      markdown,
      readSegmentsFromDOM,
      buildInsertChip,
      placeDropdown,
      resetSearch,
      runSearch,
    ],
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
    disabled,
    markdown,
    htmlToMarkdown: features.richPaste?.htmlToMarkdown,
    getTransferFiles: features.attachments?.getTransferFiles,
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
  // A layout effect, so it is in place before a parent's effects use the handle.
  useIsomorphicLayoutEffect(() => {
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
    if (markdown && normalizeBullets) {
      const normalized = markdown.normalizeListPrefixes(value, true)
      if (normalized !== value) onChange(normalized)
    }
  }, [value, renderSegmentsToDOM, markdown, normalizeBullets, onChange])

  // Re-render when markdown mode changes to apply/strip decorations
  // Also convert bullet characters: • ↔ - in text segments. A layout effect for
  // the same reason as the value sync above.
  const prevMarkdown = useRef(markdownEnabled)
  useIsomorphicLayoutEffect(() => {
    if (prevMarkdown.current === markdownEnabled) return
    prevMarkdown.current = markdownEnabled

    // Drawn before asking, as above: the parent may decline the conversion.
    renderSegmentsToDOM(value)
    const converted =
      normalizeBullets && features.markdown?.normalizeListPrefixes(value, markdownEnabled)
    if (converted && converted !== value) onChange(converted)
  }, [features, markdownEnabled, normalizeBullets, renderSegmentsToDOM, value, onChange])

  // Clean up undo debounce timer on unmount
  useEffect(() => {
    return () => {
      clearTimeout(undoTimer.current)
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
      const previous = compositionBaseState.current ?? lastRenderedValue.current
      const emitted = maxLength != null ? capSegments(segments, maxLength, previous) : segments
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

    const editor = editorRef.current
    if (!editor) return

    // For the branches that redraw the editor and return early. They still have
    // to settle that claim: push the base when compositionend did not already
    // and the content really moved away from it. The base was read by
    // readSegmentsFromDOM, which splits decoration elements into their own
    // segments where the scanner merges them, so identical content compares
    // equal only as plain text.
    const replaceContent = (segments: Segment[], cursorPos: number) => {
      const plainText = segmentsToPlainText(segments)
      if (
        afterComposition &&
        !afterComposition.pushed &&
        segmentsToPlainText(afterComposition.base) !== plainText
      ) {
        events.pushUndo(afterComposition.base)
      }
      lastRenderedValue.current = segments
      applySegments(segments, cursorPos)
      runTriggerDetection({ segments, plainText, cursorPos })
    }

    adoptFillerAsSentinel(editor)

    // One snapshot of the selection, read BEFORE any DOM mutation below —
    // stripping the decoration elements detaches the selection's anchor node
    // and would lose the position. The scan resolves it into an offset and the
    // scoped-decoration branch reuses the same boundary point, so a keystroke
    // reads the selection once.
    const selRange = getSelectionRange()

    // One scan produces the segment model, the plain text, and the caret
    // offset every branch below needs. Only when the browser inserted an
    // element the scan cannot model (a block wrapper, an unknown inline tag)
    // does the legacy normalize-then-read path run — it rewrites the DOM to
    // the flat shape first, because unwrapping those elements changes the
    // plain text.
    const scan = scanEditorDOM(
      editor,
      selRange && { node: selRange.startContainer, offset: selRange.startOffset },
    )
    let { segments, plainText } = scan
    const savedCursorOffset = scan.cursorOffset
    const domNormalized = scan.sawForeignElement
    if (domNormalized) {
      normalizeEditorDOM(editor)
      segments = readSegmentsFromDOM()
      plainText = segmentsToPlainText(segments)
    }

    // Enforce maxLength: if the edit pushed the editor past the cap, truncate
    // back to maxLength characters and keep the caret where the user was
    // editing (clamped to the cap) rather than forcing it to the end. On the
    // clean-scan path the selection hasn't moved since savedCursorOffset was
    // captured, so re-reading it would return the same offset; after the
    // foreign-element normalize, the DOM (and possibly the text, via block
    // unwrapping) changed, so measure the caret fresh — as the pre-scan
    // implementation did.
    if (maxLength != null && plainText.length > maxLength) {
      const caret = domNormalized ? getCursorOffset(editor) : savedCursorOffset
      const previous =
        compositionBaseState.current ?? afterComposition?.base ?? lastRenderedValue.current
      const capped = capSegments(segments, maxLength, previous)
      if (capped !== segments) {
        const added = plainText.length - segmentsToPlainText(previous).length
        const cursor =
          capped === previous
            ? Math.max(0, (caret ?? 0) - added)
            : Math.min(caret ?? maxLength, maxLength)
        replaceContent(capped, cursor)
        return
      }
    }

    // Check for list auto-formatting (e.g., "- " -> "bullet ")
    if (markdown && normalizeBullets && savedCursorOffset !== null) {
      const formatted = markdown.autoFormatListPrefix(segments, savedCursorOffset, plainText)
      if (formatted) {
        replaceContent(formatted.segments, formatted.cursorOffset)
        return
      }
    }

    // Native structural edits (e.g. a Backspace that deleted or merged a list
    // row) bypass applyEdit, so rebuild ordered-list numbering here too.
    const settled = settledListRun.current
    const renumbered =
      savedCursorOffset !== null &&
      markdown?.renumberInput(
        { segments, cursorOffset: savedCursorOffset },
        plainText,
        settled?.segments === lastRenderedValue.current ? settled.plainText : undefined,
      )
    if (renumbered) {
      segments = renumbered.segments
      plainText = segmentsToPlainText(segments)
    }

    // Debounced undo: capture the pre-edit state at the start of a typing
    // session and push it to the undo stack after UNDO_DEBOUNCE_MS of idle.
    const contentChanged = !segmentsEqual(segments, lastRenderedValue.current)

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
      clearTimeout(undoTimer.current)
      undoTimer.current = setTimeout(flushPendingUndo, UNDO_DEBOUNCE_MS)
    }

    lastRenderedValue.current = segments
    settledListRun.current = markdown && savedCursorOffset !== null ? { segments, plainText } : null
    if (contentChanged) onChange(segments)

    // Apply the recomputed model to the DOM. A renumber rewrites text nodes,
    // so it needs a full re-render (which also re-decorates). Otherwise the
    // decoration cycle — strip stale decorations, re-apply fresh ones — runs
    // scoped to the caret's <br>-delimited line: a native single-caret edit
    // can only have touched that line, and every decoration is line-local, so
    // the other lines' decorations are still exactly what a full pass would
    // produce. Anything that makes the scope uncertain falls back to the full
    // normalize + decorate: foreign elements, a literal "\n" inside a text node
    // (it puts line content out of the caret line's node range), or no collapsed
    // in-editor selection.
    if (renumbered) {
      renderSegmentsToDOM(segments, renumbered.cursorOffset)
    } else {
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
      const bounds =
        !domNormalized && !scan.sawNewlineInText && !imeDirty.current && selRange?.collapsed
          ? findLineBounds(editor, selRange.startContainer, selRange.startOffset)
          : null
      if (selRange && bounds) {
        // Read ahead of the mutation, which moves a live range.
        const { startContainer, startOffset } = selRange
        const { mutated, decorated } = redecorateLine(
          editor,
          decorate,
          bounds,
          markdown?.isInsideCodeBlock(plainText, savedCursorOffset ?? 0),
        )
        markdown?.restyleCodeBelow(editor, plainText, savedCursorOffset ?? 0, bounds, decorate)
        needsCaretRestore =
          mutated || !isTextNode(startContainer) || (decorated && startOffset === 0)
      } else {
        if (!domNormalized) normalizeEditorDOM(editor)
        decorate(editor)
        imeDirty.current = false
      }
      if (savedCursorOffset !== null && needsCaretRestore) {
        // scroll: false — this placement only re-establishes the caret that
        // native editing just revealed, and the correction's layout read
        // would force a reflow on every keystroke.
        setCursorAtOffset(editor, savedCursorOffset, { scroll: false })
      }
    }

    runTriggerDetection({
      segments,
      plainText,
      cursorPos: renumbered ? renumbered.cursorOffset : savedCursorOffset,
    })
  }, [
    onChange,
    applySegments,
    readSegmentsFromDOM,
    runTriggerDetection,
    renderSegmentsToDOM,
    markdown,
    decorate,
    normalizeBullets,
    maxLength,
    flushPendingUndo,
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
          Object.assign(ripple.style, {
            width: `${size}px`,
            height: `${size}px`,
            left: `${e.clientX - rect.left - size / 2}px`,
            top: `${e.clientY - rect.top - size / 2}px`,
          })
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
              features.suggestions &&
              !disabled &&
              !wasOpenForThisChip &&
              config?.reopenOnChipClick &&
              config.mode === 'dropdown' &&
              config.onSearch
            ) {
              editingChip.current = { chip, segIndex: segmentIndexOfNode(editor, node) }
              openChipNode.current = node
              setActiveTrigger({ config, startOffset: 0, query: '' })
              setSelectedSuggestionIndex(0)
              placeDropdown(0)
              runSearch('', config)
            }
            onChipClick?.(chip)
          }
          return
        }
        node = node.parentNode
      }
    },
    [features, onChipClick, onLinkClick, triggers, runSearch, disabled, placeDropdown],
  )

  // -----------------------------------------------------------------------
  // Chip mousedown delegation — feeds `suppressReopenChip` for handleClick's
  // toggle-close detection. See `openChipNode`/`suppressReopenChip` above for
  // why this needs to be a real mousedown listener rather than piggybacking
  // on `dismissTrigger`.
  // -----------------------------------------------------------------------

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // A click repositions the caret, so the next input is a fresh edit rather
      // than an ended composition's trailing event.
      postCompositionUndo.current = null

      const openChip = openChipNode.current
      suppressReopenChip.current =
        openChip && e.target instanceof Node && openChip.contains(e.target) ? openChip : null

      // The caret is about to leave the typed trigger, so Space must not resolve it.
      dismissTrigger()
    },
    [dismissTrigger],
  )

  // -----------------------------------------------------------------------
  // Select a suggestion from the dropdown
  // -----------------------------------------------------------------------

  const selectSuggestion = useCallback(
    (suggestion: TriggerSuggestion) => {
      if (!activeTrigger) return

      const segments = readSegmentsFromDOM()
      const chipData = {
        value: suggestion.value,
        displayText: activeTrigger.config.onSelect?.(suggestion) || suggestion.label,
        data: suggestion.data,
      }

      // Chip-click dropdown (`reopenOnChipClick`): replace the clicked chip in
      // place instead of resolving typed trigger text at the caret. Disabled
      // is re-checked here (not just at open time) in case the composer
      // became disabled while the popover was still open.
      const editing = editingChip.current
      const editor = editorRef.current
      if (!editing) {
        insertTriggerChip(segments, activeTrigger, chipData)
      } else if (editor && !disabled) {
        // Re-verify the click-time index still holds the same chip — the
        // model may have shifted (external value update, undo/redo) while
        // the dropdown was open. If it moved, recover ONLY when exactly one
        // chip in the document now matches trigger+value: with duplicates,
        // guessing risks silently editing the wrong instance, which is
        // worse than the no-op this falls back to.
        const isEditedChip = (seg?: Segment) =>
          seg?.type === 'chip' &&
          seg.trigger === editing.chip.trigger &&
          seg.value === editing.chip.value
        let segIdx = editing.segIndex
        if (!isEditedChip(segments[segIdx])) {
          const matches = segments.filter(isEditedChip)
          segIdx = matches.length === 1 ? segments.indexOf(matches[0]) : -1
        }
        const oldChip = segments[segIdx]

        if (oldChip?.type === 'chip') {
          const newChip: ChipSegment = {
            type: 'chip',
            trigger: activeTrigger.config.char,
            ...chipData,
          }

          // Guarantee a real landing spot after the replaced chip, mirroring
          // resolveChip's trailing-space convention (prompt-area-engine.ts):
          // if the new chip is now the last segment (or directly followed by
          // another chip), the caret would land at a bare element boundary
          // with no text node, which some engines fail to render/snap a
          // visible caret at.
          const nextSeg = segments[segIdx + 1]
          const space = nextSeg?.type === 'text' && nextSeg.text ? '' : ' '
          const newSegments = [
            ...segments.slice(0, segIdx),
            newChip,
            ...plainTextToSegments(space),
            ...segments.slice(segIdx + 1),
          ]
          applySegments(newSegments, undefined, segments)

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

          // Past the inserted space, matching resolveChip's own
          // "+1 accounts for the trailing space after the chip" placement —
          // landing exactly at the chip's end would put the caret at the
          // same bare element boundary the inserted space exists to avoid.
          setCursorAtOffset(
            editor,
            segmentsToPlainText(newSegments.slice(0, segIdx + 1)).length + space.length,
          )
        }
      }

      dismissTrigger()

      // Refocus editor after popover interaction
      setTimeout(() => editorRef.current?.focus(), 0)
    },
    [
      activeTrigger,
      readSegmentsFromDOM,
      applySegments,
      insertTriggerChip,
      dismissTrigger,
      onChipAdd,
      onChipDelete,
      disabled,
    ],
  )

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
      // Keys still arrive from a focused chip while disabled; only Escape, which edits nothing, acts.
      if (disabled && e.key !== 'Escape') return
      const editor = editorRef.current
      if (!editor) return
      moveSelectionOutOfChips(editor)

      // Any real keydown bounds a just-ended composition's claim on the next
      // input event: Chromium's trailing input follows compositionend with no
      // keydown possible in between, so a keydown here means the next input
      // belongs to a new keystroke, not the ended composition. (Placed after
      // the guard above so composition keydowns don't release the claim.)
      postCompositionUndo.current = null

      const applyEdit = (
        before: Segment[],
        edit: { segments: Segment[]; cursorOffset: number },
      ) => {
        events.pushUndo(before)
        // Ordered-list numbers are a projection of position: rebuild them on
        // every structural edit and remap the caret across any digit-run width
        // changes. No-op (same reference) when there are no ordered lists.
        const { segments, cursorOffset } = markdown?.renumberEdit(edit) ?? edit
        lastRenderedValue.current = segments
        applySegments(segments, cursorOffset)
      }

      const tryListContinuation = (): boolean => {
        const cursorPos = getCursorOffset(editor)
        if (!markdown || cursorPos === null) return false
        const segments = readSegmentsFromDOM()
        const result = markdown.insertListContinuation(segments, cursorPos)
        if (result) applyEdit(segments, result)
        return !!result
      }

      // 1. Flush pending undo debounce so Cmd+Z has the latest checkpoint
      if (getHistoryShortcut(e)) flushPendingUndo()

      // 1a. Undo/redo intercept
      if (events.handleKeyDownForUndoRedo(e)) return

      // 1.5 Markdown formatting shortcuts (Cmd+B bold, Cmd+I italic)
      if (markdown && (e.metaKey || e.ctrlKey) && !e.shiftKey && (e.key === 'b' || e.key === 'i')) {
        e.preventDefault()
        const offsets = getSelectionOffsets(editor)
        if (!offsets) return

        const segments = readSegmentsFromDOM()
        const marker = e.key === 'b' ? '**' : '*'
        const result = markdown.toggleMarkdownWrap(segments, offsets.start, offsets.end, marker)
        if (!result) return

        lastRenderedValue.current = result.segments
        applySegments(result.segments, undefined, segments)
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
        const cursorPos = launcher?.onActivate ? getCursorOffset(editor) : null
        if (launcher?.onActivate && cursorPos !== null) {
          const segments = readSegmentsFromDOM()
          const plainText = segmentsToPlainText(segments)
          const typed = replaceTextRange(segments, cursorPos, cursorPos, launcher.char)
          if (
            isValidTriggerPosition(plainText, cursorPos, launcher.position) &&
            !markdown?.isInsideCode(segmentsToPlainText(typed), cursorPos)
          ) {
            e.preventDefault()
            launcher.onActivate({
              text: plainText,
              cursorPosition: cursorPos,
              insertChip: buildInsertChip(typed, {
                config: launcher,
                startOffset: cursorPos,
                query: '',
              }),
            })
            return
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
        features.suggestions &&
        activeTrigger &&
        activeTrigger.config.mode === 'dropdown' &&
        (suggestions.length > 0 ||
          suggestionsLoading ||
          suggestionsError !== null ||
          !!activeTrigger.config.emptyMessage)
      if (dropdownVisible) {
        const isDown = e.key === 'ArrowDown'
        if (isDown || e.key === 'ArrowUp') {
          e.preventDefault()
          if (suggestions.length > 0) {
            setSelectedSuggestionIndex((prev) =>
              isDown ? Math.min(prev + 1, suggestions.length - 1) : Math.max(prev - 1, 0),
            )
          }
          return
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault()
          const selected = suggestions[selectedSuggestionIndex]
          if (selected) selectSuggestion(selected)
          return
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          dismissTrigger()
          return
        }
      }

      // 2.5. Auto-resolve on Space when trigger has resolveOnSpace
      if (e.key === ' ' && activeTrigger?.config.resolveOnSpace && activeTrigger.query.trim()) {
        e.preventDefault()
        const { query, config } = activeTrigger
        insertTriggerChip(readSegmentsFromDOM(), activeTrigger, {
          value: query,
          // A synthetic suggestion lets onSelect customize the display text
          displayText: config.onSelect?.({ value: query, label: query }) || query,
          autoResolved: true,
        })
        dismissTrigger()
        return
      }

      // 2.55. Caret movement next to a chip, where browsers go astray
      if (moveCaretByKey(editor, e)) {
        e.preventDefault()
        return
      }

      // 2.6. Tab/Shift+Tab for list indentation (only when a suggestion list is NOT open)
      if (markdown && e.key === 'Tab' && !(features.suggestions && activeTrigger)) {
        const cursorPos = getCursorOffset(editor)
        const segments = readSegmentsFromDOM()
        const result = cursorPos !== null && markdown.shiftListItem(segments, cursorPos, e.shiftKey)
        if (result !== false) {
          e.preventDefault()
          if (result) applyEdit(segments, result)
          return
        }
      }

      // Insert a newline at the model level (avoids the browser's broken
      // contentEditable behaviour near <a> elements).
      const insertPlainNewline = (): void => {
        const offsets = getSelectionOffsets(editor)
        if (!offsets) return
        const { start, end } = offsets
        const scan = scanEditorDOM(editor)
        const cleanScan = !scan.sawForeignElement && !scan.sawNewlineInText
        const currentSegments = cleanScan ? scan.segments : readSegmentsFromDOM()
        const newSegments = replaceTextRange(currentSegments, start, end, '\n')
        const edit = { segments: newSegments, cursorOffset: start + 1 }

        // Surgical fast path: a full renderSegmentsToDOM tears down and
        // rebuilds (and re-decorates) the entire document, which makes every
        // newline stutter on large content. When the edit is a collapsed
        // caret in a clean flat DOM with real content, and renumbering is
        // provably a no-op, the same end state is reachable by splitting the
        // caret's text node, inserting one <br>, and re-decorating only that
        // line's range.
        if (cleanScan && start === end && scan.segments.length > 0 && !imeDirty.current) {
          const plainAfter = scan.plainText.slice(0, start) + '\n' + scan.plainText.slice(start)
          // Exact parity with applyEdit, which renumbers unconditionally: the
          // fast path is only taken when that renumber provably does nothing
          // (renumberOrderedListLines has its own cheap no-list pre-gate, so
          // this is string work only).
          const { segments } = markdown?.renumberEdit(edit, plainAfter) ?? edit
          if (segments === newSegments && insertNewlineSurgically(start, plainAfter)) {
            events.pushUndo(currentSegments)
            lastRenderedValue.current = newSegments
            onChange(newSegments)
            setCursorAtOffset(editor, start + 1)
            return
          }
        }

        applyEdit(currentSegments, edit)
      }

      // The DOM half of the fast path above. Strips the caret line's
      // decorations (so the plain-text offset maps into a direct-child text
      // node), inserts the <br>, mirrors renderSegmentsToDOM's sentinel rule
      // for a trailing newline, and re-decorates the original line's range —
      // which now spans both halves of the split. Returns false to make the
      // caller fall back to the full re-render.
      const insertNewlineSurgically = (offset: number, plainAfter: string): boolean => {
        const selRange = getSelectionRange()
        const bounds =
          selRange?.collapsed &&
          findLineBounds(editor, selRange.startContainer, selRange.startOffset)
        if (!bounds) return false

        stripDecorationsInRange(editor, bounds)

        const pos = findDOMPosition(editor, offset)
        // A boundary offset in front of an atomic child (a leading chip, a
        // <br> on an empty line) resolves BEFORE that element, which is where
        // the model puts the newline too, so those cases insert here. An
        // offset that falls INSIDE a chip has no such position — the chip is
        // atomic, so findDOMPosition answers with the spot after it, which is
        // not where the model's newline goes. Only proceed when the mapping
        // round-trips to the exact offset; otherwise the full re-render
        // handles it.
        if (getTextOffsetAtPoint(editor, pos.node, pos.offset) !== offset) return false

        let next: Node | null
        if (pos.node === editor) {
          next = editor.childNodes[pos.offset] ?? null
        } else if (isTextNode(pos.node) && pos.node.parentNode === editor) {
          if (pos.offset <= 0) next = pos.node
          else if (pos.offset >= pos.node.length) next = pos.node.nextSibling
          else next = pos.node.splitText(pos.offset)
        } else {
          // A position inside a nested element — shouldn't happen after the
          // strip, so let the full re-render canonicalize instead.
          return false
        }
        editor.insertBefore(document.createElement('br'), next)

        // renderSegmentsToDOM's rule: a trailing real <br> needs the sentinel
        // so the final newline stays visible. Checking the actual last child
        // (not just the inserted one) also repairs a bare trailing <br> the
        // user exposed by deleting a previous sentinel.
        appendSentinelIfNeeded(editor)

        decorate(editor, bounds, markdown?.isInsideCodeBlock(plainAfter, offset))
        markdown?.restyleCodeBelow(editor, plainAfter, offset + 1, bounds, decorate)
        return true
      }

      // 3. Enter (skipping IME): continue a list, else submit, else insert a
      // newline. Shift+Enter never submits. An unset `submitOnEnter` submits only
      // on a fine pointer, since a touch keyboard has no Shift+Enter. Read at
      // keydown, not render, to stay hydration-safe.
      if (e.key === 'Enter') {
        e.preventDefault()
        if (tryListContinuation()) return
        if (!e.shiftKey && (submitOnEnter ?? !isCoarsePrimaryPointer())) {
          onSubmit?.(readSegmentsFromDOM())
        } else {
          insertPlainNewline()
        }
        return
      }

      // 4. Escape
      if (e.key === 'Escape' && onEscape) {
        onEscape()
        return
      }

      // Deletes the chip touching the caret as one unit. Backspace turns an
      // auto-resolved chip back into text first.
      const deleteAdjacentChip = (forward: boolean): boolean => {
        const range = getSelectionRange()
        if (!range?.collapsed) return false
        const { startContainer: node, startOffset: offset } = range

        let chipNode: Node | null | undefined
        if (node === editor) {
          chipNode = editor.childNodes[forward ? offset : offset - 1]
        } else if (isTextNode(node) && offset === (forward ? node.length : 0)) {
          const directChild = getDirectChildContaining(editor, node)
          chipNode = directChild && getVisibleSibling(directChild, forward)
        }
        if (!chipNode || !isChipElement(chipNode)) return false

        const segments = readSegmentsFromDOM()
        const segIdx = segmentIndexOfNode(editor, chipNode)
        const chip = segments[segIdx]
        const start = segmentsToPlainText(segments.slice(0, segIdx)).length
        if (!forward && getChipAutoResolved(chipNode)) {
          const reverted = revertChipAtIndex(segments, segIdx)
          if (!reverted) return false
          // The caret goes to the end of the reverted text.
          applySegments(reverted.segments, start + reverted.revertedText.length, segments)
        } else {
          applySegments(removeChipAtIndex(segments, segIdx), start, segments)
        }
        if (chip?.type === 'chip') onChipDelete?.(chip)
        return true
      }

      // Deletes the selection (the browser breaks these across <a> boundaries),
      // or on Backspace the list prefix before the caret.
      const deleteSelectionOrPrefix = (isBackspace: boolean): boolean => {
        const offsets = getSelectionOffsets(editor)
        if (!offsets) return false
        const { start, end } = offsets
        // A plain key press deletes natively, without reading the document.
        if (start === end && !(isBackspace && markdown)) return false

        const segments = readSegmentsFromDOM()
        const result =
          start === end
            ? markdown?.removeListPrefix(segments, start)
            : { segments: replaceTextRange(segments, start, end, ''), cursorOffset: start }
        if (!result) return false
        // Before the callbacks run, so a throwing one can't let the browser delete too.
        e.preventDefault()
        applyEdit(segments, result)
        return true
      }

      // 5. Backspace/Delete
      const isBackspace = e.key === 'Backspace'
      if (isBackspace || e.key === 'Delete') {
        if (!deleteSelectionOrPrefix(isBackspace) && !deleteAdjacentChip(!isBackspace)) return
        e.preventDefault()
        runTriggerDetection()
      }
    },
    [
      disabled,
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
      applySegments,
      insertTriggerChip,
      features,
      markdown,
      decorate,
      dismissTrigger,
      onChipDelete,
      runTriggerDetection,
      selectSuggestion,
      events,
      triggers,
      buildInsertChip,
      flushPendingUndo,
    ],
  )

  // -----------------------------------------------------------------------
  // Imperative handle (memoized to avoid identity changes)
  // -----------------------------------------------------------------------

  // Browsers put the caret at the start when focus() brings it back, unless the
  // selection never left the editor.
  const leftSelection = useRef<{ start: number; end: number; text: string | null } | null>(null)
  const rememberSelection = useCallback(() => {
    const editor = editorRef.current
    const offsets = editor && getSelectionOffsets(editor)
    if (offsets) leftSelection.current = { ...offsets, text: editor.textContent }
  }, [])

  const handle: PromptAreaHandle = useMemo(
    () => ({
      focus: () => {
        const editor = editorRef.current
        if (!editor || editor === document.activeElement) return
        rememberSelection()
        editor.focus()
        const left = leftSelection.current
        // A text set in the meantime has its own caret.
        if (left?.text === editor.textContent) setSelectionAtOffsets(editor, left.start, left.end)
      },
      blur: () => {
        // Safari drops the selection before it reports the blur.
        rememberSelection()
        editorRef.current?.blur()
      },
      getElement: () => editorRef.current,
      insertChip: (chip) => {
        const segments = readSegmentsFromDOM()
        const newChip: ChipSegment = { type: 'chip', ...chip }
        applySegments([...segments, newChip, { type: 'text', text: ' ' }], undefined, segments)
        onChipAdd?.(newChip)
      },
      getPlainText: () => segmentsToPlainText(readSegmentsFromDOM()),
      clear: () => {
        onChange([])
        editorRef.current?.replaceChildren()
        events.resetUndoHistory()
        takePendingUndoBase()
      },
      setText: (text) =>
        applySegments(plainTextToSegments(text), text.length, readSegmentsFromDOM()),
      appendText: (text) => {
        const segments = readSegmentsFromDOM()
        // Merge into the trailing text segment so the onChange value doesn't
        // carry two adjacent un-merged text segments.
        const last = segments[segments.length - 1]
        const next: Segment[] =
          last?.type === 'text'
            ? [...segments.slice(0, -1), { type: 'text', text: last.text + text }]
            : [...segments, { type: 'text', text }]
        applySegments(next, segmentsToPlainText(next).length, segments)
      },
      replaceText: (start, end, text) => {
        const segments = readSegmentsFromDOM()
        const hasCaret = editorRef.current && getCursorOffset(editorRef.current) !== null
        applySegments(
          replaceTextRange(segments, start, end, text),
          hasCaret ? start + text.length : undefined,
          segments,
        )
      },
      getCursorPosition: () => editorRef.current && getCursorOffset(editorRef.current),
      setCursorPosition: (offset) => {
        const editor = editorRef.current
        if (editor) setCursorAtOffset(editor, offset)
      },
      setCursorToEnd: () => {
        const editor = editorRef.current
        if (editor) setCursorAtOffset(editor, segmentsToPlainText(readSegmentsFromDOM()).length)
      },
      getSelection: () => editorRef.current && getSelectionOffsets(editorRef.current),
      setSelection: (start, end) => {
        const editor = editorRef.current
        if (editor) setSelectionAtOffsets(editor, start, end)
      },
    }),
    [
      readSegmentsFromDOM,
      onChange,
      applySegments,
      onChipAdd,
      events,
      takePendingUndoBase,
      rememberSelection,
    ],
  )

  // -----------------------------------------------------------------------
  // Compose event handlers
  // -----------------------------------------------------------------------

  const eventHandlers = useMemo(() => {
    // Paste and cut edit the live DOM and emit what it now holds. Finish that DOM
    // the way renderSegmentsToDOM would (sentinel, decorations, caret) and record
    // it as rendered, so the value coming back is not drawn a second time.
    // Whenever the DOM isn't simply `emitted`, leave it unrecorded: the value-sync
    // effect then handles it as it does any other value.
    const adoptNativeEdit = (emitted: Segment[]) => {
      const editor = editorRef.current
      if (!editor || emitted.length === 0 || emitted === lastRenderedValue.current) return
      // The value-sync effect owns list-prefix normalization.
      if (
        normalizeBullets &&
        markdown &&
        markdown.normalizeListPrefixes(emitted, true) !== emitted
      ) {
        return
      }
      // A consumer callback may have edited the content since.
      if (!segmentsEqual(readSegmentsFromDOM(), emitted)) return

      const caret = getCursorOffset(editor)
      if (!restoreRenderedShape(editor)) return
      decorate(editor)
      if (caret !== null) setCursorAtOffset(editor, caret)

      lastRenderedValue.current = emitted
      imeDirty.current = false
      // Same bookkeeping as an external render: this edit supersedes the
      // composition's trailing-input claim and rebases a running composition.
      postCompositionUndo.current = null
      if (events.isComposing.current) compositionBaseState.current = emitted
    }

    const runNativeEdit = (
      handler: (e: React.ClipboardEvent<HTMLDivElement>) => void,
      e: React.ClipboardEvent<HTMLDivElement>,
    ) => {
      eventEmission.current = null
      handler(e)
      const emitted = eventEmission.current
      eventEmission.current = null
      if (emitted) adoptNativeEdit(emitted)
    }

    return {
      onPaste: (e: React.ClipboardEvent<HTMLDivElement>) => runNativeEdit(events.handlePaste, e),
      onCopy: events.handleCopy,
      onCut: (e: React.ClipboardEvent<HTMLDivElement>) => runNativeEdit(events.handleCut, e),
      onDrop: events.handleDrop,
      onDragOver: events.handleDragOver,
      onCompositionStart: () => {
        flushPendingUndo()
        // A new composition supersedes any unconsumed trailing-input claim from
        // the previous one.
        postCompositionUndo.current = null
        compositionBaseState.current = readSegmentsFromDOM()
        events.handleCompositionStart()
      },
      onCompositionEnd: () => {
        events.handleCompositionEnd()
        handleInput()

        const before = compositionBaseState.current
        compositionBaseState.current = null
        // No baseline: blur already closed this session's bookkeeping and the
        // compositionend arrived late. There is no composition undo entry to
        // record, and the debounced group the handleInput above just opened
        // holds the pre-composition value — cancelling it here would make the
        // committed text un-undoable. Leave the ordinary path to record it.
        if (!before) return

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
      },
      onBlur: () => {
        // Blur ends any in-flight composition (events.handleBlur resets the flag);
        // composition undo state must not survive into a future session.
        compositionBaseState.current = null
        postCompositionUndo.current = null
        rememberSelection()
        events.handleBlur()
      },
    }
  }, [
    rememberSelection,
    readSegmentsFromDOM,
    flushPendingUndo,
    takePendingUndoBase,
    handleInput,
    markdown,
    decorate,
    normalizeBullets,
    events,
  ])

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
    placeDropdown,
    eventHandlers,
  }
}
