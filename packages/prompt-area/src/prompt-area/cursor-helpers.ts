/**
 * Cursor/selection utilities for the PromptArea contentEditable.
 *
 * Invariants:
 * - All functions are synchronous. Never return a promise or cross a microtask
 *   boundary after a DOM mutation — that can cause the browser to fire
 *   `selectionchange` and reset the caret.
 * - Never cache a `Selection` or `Range` across calls. Ranges become detached
 *   after DOM mutations. Each function calls `window.getSelection()` or
 *   `getSelectionRange()` fresh.
 * - Chip nodes are treated atomically via `isChipElement` — we never descend
 *   into a contentEditable=false subtree when mapping offsets.
 * - A caret is addressed by its plain-text offset, never by a child-node
 *   index. Every render ends in `decorateEditor`, whose passes replace a text
 *   node with a text/<span>/text run, so child indices do not survive a
 *   re-render — offsets do, because findDOMPosition descends into decorations.
 */
import {
  chipNodeTextLength,
  getSelectionRange,
  indexOfChildNode,
  isBRElement,
  isChipElement,
  isHTMLElement,
  isTextNode,
} from './dom-helpers'

/** Plain-text offset of the caret, or of where the selection starts. */
export function getCursorOffset(editor: HTMLElement): number | null {
  const range = getSelectionRange()
  return range && getTextOffsetAtPoint(editor, range.startContainer, range.startOffset)
}

/**
 * Plain-text length a whole node contributes to cursor offsets: text nodes by
 * length, chips atomically via {@link chipNodeTextLength}, `<br>` as one
 * character (sentinel `<br>` as zero), other elements by their children.
 */
export function nodeTextContribution(node: Node): number {
  // `Text.length` is the character count as a plain attribute — unlike
  // `textContent`, it never materializes the node's string, which matters
  // because this runs per direct child on every caret query.
  if (isTextNode(node)) return node.length
  if (isChipElement(node)) return chipNodeTextLength(node)
  // The same guard the typing scan uses, so a <br> counts identically on both
  // paths (including a cross-realm node that `instanceof` would miss).
  if (isBRElement(node)) return node.getAttribute('data-sentinel') ? 0 : 1
  return isHTMLElement(node) ? lengthBefore(node, null) : 0
}

/** Combined {@link nodeTextContribution} of the children in front of `end`, or of all of them. */
function lengthBefore(parent: Node, end: Node | null): number {
  let length = 0
  for (let node = parent.firstChild; node && node !== end; node = node.nextSibling) {
    length += nodeTextContribution(node)
  }
  return length
}

/**
 * Plain-text offset of the DOM boundary point `(container, offset)` inside the
 * editor — the length of everything before the point. Measuring a clone of that
 * range instead would copy the whole document prefix on every caret-offset
 * query of the typing hot path; this walk only reads.
 *
 * Returns null when `container` is not inside the editor.
 */
export function getTextOffsetAtPoint(
  // `Node`, not `HTMLElement`: the typing scan resolves a caret relative to a
  // single direct child, which may itself be the text node holding the caret.
  editor: Node,
  container: Node,
  offset: number,
): number | null {
  // Ancestor path container → … → direct child of editor (empty when the
  // container is the editor itself).
  const path: Node[] = []
  let ancestor: Node | null = container
  while (ancestor && ancestor !== editor) {
    path.push(ancestor)
    ancestor = ancestor.parentNode
  }
  if (!ancestor) return null

  let length = 0
  let parent: Node = editor
  for (let depth = path.length - 1; depth >= 0; depth--) {
    const pathChild = path[depth]
    length += lengthBefore(parent, pathChild)
    // Chips are atomic: a boundary inside a chip subtree counts the whole chip,
    // matching the clone walk (a partial clone keeps the chip shell and its
    // data attributes, so chipNodeTextLength reads the full length).
    if (isChipElement(pathChild)) {
      return length + chipNodeTextLength(pathChild)
    }
    // Non-HTML subtrees (svg, MathML) contribute nothing in the clone walk —
    // it only recurses through HTMLElements — so a boundary inside one maps
    // to the subtree's start rather than counting its internal text.
    if (!isHTMLElement(pathChild) && !isTextNode(pathChild)) {
      return length
    }
    parent = pathChild
  }

  if (isTextNode(container)) {
    return length + Math.min(offset, container.length)
  }
  if (isBRElement(container)) {
    // setEnd(<br>, 0) partially includes the <br>, whose cloned shell the
    // clone walk counts as one character (zero for the sentinel).
    return length + nodeTextContribution(container)
  }
  // Element container: children before the offset index are fully included.
  return length + lengthBefore(container, container.childNodes[offset] ?? null)
}

/** Creates a Range between two plain-text offsets, collapsed when `end` is left out. */
export function createRangeAtOffset(editor: HTMLElement, start: number, end = start): Range {
  const range = document.createRange()
  const startPos = findDOMPosition(editor, start)
  range.setStart(startPos.node, startPos.offset)
  range.collapse(true)
  if (end !== start) {
    const endPos = findDOMPosition(editor, end)
    range.setEnd(endPos.node, endPos.offset)
  }
  return range
}

export function setCursorAtOffset(
  editor: HTMLElement,
  targetOffset: number,
  opts?: { scroll?: boolean },
): void {
  applySelectionRange(editor, createRangeAtOffset(editor, targetOffset), opts)
}

/**
 * Returns the start and end plain-text offsets of the current selection.
 * Returns null if there's no selection or it's outside the editor.
 */
export function getSelectionOffsets(editor: HTMLElement): { start: number; end: number } | null {
  const range = getSelectionRange()
  const start = getCursorOffset(editor)
  if (!range || start === null) return null
  if (range.collapsed) return { start, end: start }

  // A selection dragged past the editor's edge has its end outside; treat it
  // as collapsed rather than mapping a foreign node to an arbitrary offset.
  return { start, end: getTextOffsetAtPoint(editor, range.endContainer, range.endOffset) ?? start }
}

/**
 * Sets a (potentially non-collapsed) selection at the given plain-text offsets.
 * Used to restore selection after markdown wrap/unwrap operations.
 */
export function setSelectionAtOffsets(
  editor: HTMLElement,
  startOffset: number,
  endOffset: number,
): void {
  applySelectionRange(editor, createRangeAtOffset(editor, startOffset, endOffset))
}

/**
 * Commit a Range as the document selection, then keep the caret visible.
 *
 * This is the one primitive every programmatic selection placement must go
 * through (directly, or via the helpers above) so that no placement site can
 * forget the scroll correction — the 0.6.3 bug class was exactly a placement
 * that scrolled nowhere. Pass `scroll: false` only when native editing has
 * already revealed the caret (the per-keystroke decorate echo), where the
 * correction would be a redundant forced reflow.
 */
export function applySelectionRange(
  editor: HTMLElement,
  range: Range,
  opts?: { scroll?: boolean },
): void {
  const sel = window.getSelection()
  if (!sel) return
  sel.removeAllRanges()
  sel.addRange(range)
  if (opts?.scroll !== false) {
    scrollCaretIntoView(editor)
  }
}

/**
 * Scrolls the editor's own scroll box so the caret is visible.
 *
 * Browsers only auto-scroll the caret into view for native editing (typing,
 * arrow keys) — never for selections placed via the Selection API — hence
 * this correction after programmatic placements. Its scope limits are each
 * load-bearing:
 * - Collapsed selections only. A range selection has no single caret, and a
 *   re-rendered range restore (Cmd+B over a backwards selection) must not
 *   yank the viewport to the range's document-order end — for those,
 *   renderSegmentsToDOM's scrollTop preservation keeps the view stable.
 * - Focused editors only. Imperative placements into a blurred editor
 *   (handle.appendText from a toolbar button) must not pan autoGrow's
 *   collapsed preview: its overflow is hidden, but hidden boxes still honor
 *   programmatic scrollTop and the user would have no way to scroll back.
 * - Only the editor's own scrollTop moves — never ancestor scroll containers
 *   or the page.
 */
export function scrollCaretIntoView(editor: HTMLElement): void {
  // Layout-free guards first — everything up to the overflow check reads no
  // geometry, so early exits (blurred editor, range selection) cost nothing.
  const selRange = getSelectionRange()
  if (!selRange || !selRange.collapsed) return
  if (!editor.contains(selRange.startContainer)) return
  if (!editor.contains(editor.ownerDocument.activeElement)) return
  if (editor.scrollHeight <= editor.clientHeight) return

  const rect = caretLineRect(selRange)
  if (!rect) return

  // getBoundingClientRect returns visual (post-transform) pixels while
  // clientTop/clientHeight/scrollTop are layout pixels; inside a scaled
  // ancestor (zoomed canvas, a dialog's entry animation) they differ by the
  // scale factor, so convert at the boundary — otherwise visibility is
  // misjudged and the scroll delta lands in the wrong units.
  const editorRect = editor.getBoundingClientRect()
  const scale = editor.offsetHeight > 0 ? editorRect.height / editor.offsetHeight : 1
  const visibleTop = editorRect.top + editor.clientTop * scale
  const visibleBottom = visibleTop + editor.clientHeight * scale

  // scrollTop assignments beyond the scrollable extent are clamped by the
  // browser, so over-asking near the edges is safe.
  if (rect.bottom > visibleBottom) {
    editor.scrollTop += (rect.bottom - visibleBottom) / scale
  } else if (rect.top < visibleTop) {
    editor.scrollTop -= (visibleTop - rect.top) / scale
  }
}

/**
 * Measures the viewport rect of the caret line at the end of `range`,
 * working around the element-boundary gap: a collapsed range at an element
 * boundary (right after a <br> or chip) reports an all-zero rect in every
 * engine, so a temporary zero-width space is inserted at the position and
 * measured instead. Returns null when no geometry is available (jsdom).
 *
 * The marker is only ever inserted at an element boundary, never into a Text
 * node: Range.insertNode on a Text container always splits it (even at
 * offset 0) and removing the marker does not re-merge the halves, so a
 * Text-anchored position (an empty text node, or any text node in a
 * layout-less test environment) is first re-aimed at the equivalent boundary
 * in its parent. Insertion at the boundary leaves the live selection
 * untouched (range boundaries only shift for nodes inserted strictly before
 * them), so removing the marker restores the exact DOM and selection.
 *
 * Also used to anchor the trigger popover, which previously skipped its rect
 * update entirely for element-boundary trigger positions.
 */
export function caretLineRect(range: Range): DOMRect | null {
  const caretRange = range.cloneRange()
  caretRange.collapse(false)

  let rect = caretRange.getBoundingClientRect()
  if (!isZeroRect(rect)) return rect

  const container = caretRange.startContainer
  if (isTextNode(container)) {
    if (!container.parentNode) return null
    caretRange.selectNode(container)
    caretRange.collapse(true)
  }
  const marker = document.createTextNode('\u200b')
  caretRange.insertNode(marker)
  caretRange.selectNodeContents(marker)
  rect = caretRange.getBoundingClientRect()
  marker.remove()
  return isZeroRect(rect) ? null : rect
}

/** All-zero rects mean "geometry unavailable" (element-boundary caret, jsdom). */
function isZeroRect(rect: DOMRect): boolean {
  return rect.top === 0 && rect.bottom === 0 && rect.left === 0 && rect.right === 0
}

/**
 * Maps a plain-text offset to a DOM node + offset pair.
 * Recurses into decoration elements (markdown spans, URL anchors).
 */
export function findDOMPosition(
  container: HTMLElement,
  targetOffset: number,
): { node: Node; offset: number } {
  let remaining = targetOffset

  for (let i = 0; i < container.childNodes.length; i++) {
    const child = container.childNodes[i]

    if (isTextNode(child)) {
      if (remaining <= child.length) return { node: child, offset: remaining }
      remaining -= child.length
    } else if (isChipElement(child) || isBRElement(child)) {
      // A remaining of 0 means the caret belongs BEFORE this node. Text nodes
      // express that for free (offset 0 inside the node), but atomic children
      // have to say it explicitly — otherwise offset 0 collapses into the same
      // "after the node" answer as offset === its length, landing the caret in
      // a spot normal editing never produces. On the filler <br> the browser
      // leaves in an emptied contentEditable, that spot is also unstable: the
      // filler is dropped as soon as real content arrives, so an IME
      // composition anchored there loses its node mid-flight and is cancelled.
      // A sentinel <br> has no length, yet the caret can sit before it too.
      if (remaining === 0) return { node: container, offset: i }
      const length = nodeTextContribution(child)
      if (remaining <= length) {
        // Firefox deletes a word forward only from inside its text node.
        const next = child.nextSibling
        return isBRElement(child) && next && isTextNode(next)
          ? { node: next, offset: 0 }
          : { node: container, offset: i + 1 }
      }
      remaining -= length
    } else if (isHTMLElement(child)) {
      // Decoration element (markdown span, URL anchor) — recurse
      const textLen = (child.textContent ?? '').length
      if (remaining <= textLen) return findDOMPosition(child, remaining)
      remaining -= textLen
    }
  }

  // Fallback: end of container
  return { node: container, offset: container.childNodes.length }
}

// ---------------------------------------------------------------------------
// Moving the caret around chips
//
// A caret position next to a chip with no text on its other side (a chip that
// starts or ends a line, or two chips in a row) exists only as a boundary of
// the editor element. Browsers disagree on it: Firefox puts the caret inside
// the chip, where typing does nothing, and arrow keys skip the position.
// Between a line break and a chip, Chromium and Safari have no caret position
// at all: they show it after the chip. Moving there is left to the browser.
// ---------------------------------------------------------------------------

/** The next node on one side, passing the empty text nodes that editing leaves behind. */
export function getVisibleSibling(node: Node, forward: boolean): Node | null {
  let sibling = forward ? node.nextSibling : node.previousSibling
  while (sibling && isTextNode(sibling) && sibling.length === 0) {
    sibling = forward ? sibling.nextSibling : sibling.previousSibling
  }
  return sibling
}

function setCaretBesideChip(editor: HTMLElement, chip: Node, after: boolean): void {
  const range = document.createRange()
  if (after) range.setStartAfter(chip)
  else range.setStartBefore(chip)
  range.collapse(true)
  applySelectionRange(editor, range)
}

function getCaretRange(editor: HTMLElement): Range | null {
  const range = getSelectionRange()
  return range?.collapsed && editor.contains(range.startContainer) ? range : null
}

/** Moves each end of the selection that the browser put inside a chip beside it. */
export function moveSelectionOutOfChips(editor: HTMLElement): void {
  const sel = window.getSelection()
  if (!sel) return
  const { anchorNode, anchorOffset, focusNode, focusOffset } = sel

  const moveOut = (point: Node | null, offset: number): [Node | null, number] => {
    let node = point
    while (node && node !== editor && !isChipElement(node)) node = node.parentNode
    if (!node || node === editor || !node.parentNode) return [point, offset]
    const index = indexOfChildNode(node.parentNode, node)
    return [node.parentNode, offset > 0 ? index + 1 : index]
  }

  const [anchor, anchorAt] = moveOut(anchorNode, anchorOffset)
  const [focus, focusAt] = moveOut(focusNode, focusOffset)
  if (!anchor || !focus || (anchor === anchorNode && focus === focusNode)) return
  if (!editor.contains(anchor) || !editor.contains(focus)) return
  // Not a Range, which would lose the direction of a backward selection.
  sel.setBaseAndExtent(anchor, anchorAt, focus, focusAt)
}

/**
 * Moves the caret over the chip next to it. Returns false, leaving the key to
 * the browser, unless there is a chip with no text on its far side.
 */
function moveCaretOverChip(editor: HTMLElement, forward: boolean): boolean {
  const range = getCaretRange(editor)
  if (!range) return false
  const caret = getTextOffsetAtPoint(editor, range.startContainer, range.startOffset)
  if (caret === null) return false

  let start = 0
  for (let node = editor.firstChild; node && start <= caret; node = node.nextSibling) {
    const end = start + nodeTextContribution(node)
    if (isChipElement(node) && (forward ? start : end) === caret) {
      const beyond = getVisibleSibling(node, forward)
      if (beyond && !isChipElement(beyond) && !(forward && isBRElement(beyond))) return false
      setCaretBesideChip(editor, node, forward)
      return true
    }
    start = end
  }
  return false
}

/** Whether `rect` is on the same row as the chip. Without layout, it counts as one row. */
function isOnRowOf(chip: HTMLElement, rect: DOMRect | null): boolean {
  if (!rect) return true
  const { top, bottom } = chip.getBoundingClientRect()
  const middle = (rect.top + rect.bottom) / 2
  return middle >= top && middle <= bottom
}

/** The first rectangle of the range that has a width, or the last one. */
function visibleRect(range: Range, first: boolean): DOMRect | null {
  const rects = Array.from(range.getClientRects?.() ?? []).filter((rect) => rect.width > 0)
  return rects[first ? 0 : rects.length - 1] ?? null
}

/**
 * Browsers get stuck beside a chip: End and the down arrow only go past it, and
 * Home stops in front of it. Moves the caret, or the end of the selection, past
 * the chips there first, so that the browser starts from a place it can handle.
 * Returns whether the row ends there, because the line wraps.
 */
function leaveChip(editor: HTMLElement, forward: boolean, extend: boolean): boolean {
  const sel = window.getSelection()
  if (!sel || sel.focusNode !== editor) return false
  const chip = editor.childNodes[sel.focusOffset - (forward ? 0 : 1)]
  if (!chip || !isChipElement(chip)) return false
  const isOnRow = (node: Node): boolean => {
    const range = document.createRange()
    range.selectNode(node)
    return isOnRowOf(chip, visibleRect(range, forward))
  }
  let last: Node = chip
  let next = getVisibleSibling(last, forward)
  while (next && isChipElement(next) && isOnRow(next)) {
    last = next
    next = getVisibleSibling(last, forward)
  }
  const beyond = next && !isBRElement(next) ? next : null
  const endsRow = !!beyond && !isOnRow(beyond)
  let node: Node = editor
  let offset = indexOfChildNode(editor, last) + (forward ? 1 : 0)
  // In front of a chip, Home does nothing in Firefox. It works from the text before it.
  if (!forward && beyond && !endsRow) {
    const range = document.createRange()
    range.selectNodeContents(beyond)
    node = beyond
    offset = range.endOffset
  }
  if (extend) sel.extend(node, offset)
  else sel.collapse(node, offset)
  return endsRow
}

/** The child of the editor that the caret is in, or else the one on the given side of it. */
function getChildAtCaret(editor: HTMLElement, range: Range, forward: boolean): Node | null {
  let node: Node | null = range.startContainer
  if (node === editor) return editor.childNodes[range.startOffset - (forward ? 0 : 1)] ?? null
  while (node && node.parentNode !== editor) node = node.parentNode
  return node
}

/**
 * Moves the caret to the start or end of its line when a chip is there.
 * Returns false, leaving the key to the browser, otherwise.
 */
function moveCaretToEdgeChip(editor: HTMLElement, forward: boolean): boolean {
  const range = getCaretRange(editor)
  if (!range) return false

  let node = getChildAtCaret(editor, range, forward)
  let ahead = getChildAtCaret(editor, range, true)
  let edge: Node | null = null
  while (node && !isBRElement(node)) {
    edge = node
    node = getVisibleSibling(node, forward)
  }
  if (!edge || !isChipElement(edge) || (node && !forward)) return false

  // A wrapped line has several rows, and the key only goes to the end of one.
  if (!isOnRowOf(edge, caretLineRect(range))) return false
  // Where a line wraps, the caret is measured on the row above it, but may be
  // at the start of the one below, with the text that follows it.
  if (!forward) {
    const rest = range.cloneRange()
    while (ahead && !isBRElement(ahead)) {
      rest.setEndAfter(ahead)
      ahead = ahead.nextSibling
    }
    if (!isOnRowOf(edge, visibleRect(rest, true))) return false
  }

  setCaretBesideChip(editor, edge, forward)
  return true
}

/**
 * Safari doesn't move up or down to a line that holds only chips when the caret
 * would land on one of them. Once the browser has had its turn, moves a caret
 * that stayed put behind the nearest chip there.
 */
function moveCaretToChipLine(editor: HTMLElement, forward: boolean): void {
  const caret = getCursorOffset(editor)
  setTimeout(() => {
    const range = getCaretRange(editor)
    if (!range || getCursorOffset(editor) !== caret) return
    let node = getChildAtCaret(editor, range, forward)
    while (node && !isBRElement(node)) node = getVisibleSibling(node, forward)

    node &&= getVisibleSibling(node, forward)
    if (node && isChipElement(node)) setCaretBesideChip(editor, node, true)
  })
}

/**
 * Handles a caret key next to a chip. Returns false, leaving it to the browser,
 * for every other key and place.
 */
export function moveCaretByKey(
  editor: HTMLElement,
  e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>,
): boolean {
  if (e.ctrlKey || e.altKey) return false
  const isSideways = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
  const forward = isSideways
    ? (e.key === 'ArrowRight') !== (getComputedStyle(editor).direction === 'rtl')
    : e.key === 'End' || e.key === 'ArrowDown'
  // Cmd+arrow is the macOS way to the start or end of a line. Home and End
  // scroll there and leave the caret where it is.
  const toLineEdge = isSideways
    ? e.metaKey
    : (e.key === 'Home' || e.key === 'End') && !e.metaKey && !/Mac/.test(navigator.platform)

  if (!e.shiftKey) {
    if (isSideways && !e.metaKey) return moveCaretOverChip(editor, forward)
    if (toLineEdge && moveCaretToEdgeChip(editor, forward)) return true
    if (!e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      moveCaretToChipLine(editor, forward)
    }
  }
  const canGetStuck = toLineEdge || (e.key === 'ArrowDown' && !e.metaKey)
  return canGetStuck && leaveChip(editor, forward, e.shiftKey) && toLineEdge
}
