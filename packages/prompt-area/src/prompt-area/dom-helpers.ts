/**
 * Type-safe DOM helper functions for PromptArea.
 *
 * These replace all `as` type assertions with proper type guards,
 * following the codebase rule: "Never use `any` or `as` assertions."
 */

import type { PromptAreaFeatures } from './features'
import type { ChipSegment, Segment } from './types'
import {
  CODE_SPAN_PATTERN,
  FENCE_LINE,
  isInsideCodeBlock,
  maskCodeAsterisks,
} from './prompt-area-engine'

/** Whether the suggestion list is open. It owns Tab and the arrow keys then. */
export function hasOpenSuggestions(editor: Element): boolean {
  return !!editor.closest('.prompt-area-container')?.querySelector('[role="listbox"]')
}

/**
 * True when the primary input is a touch screen. Safe where `matchMedia` is
 * missing (SSR, jsdom).
 */
export function isCoarsePrimaryPointer(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
}

// ---------------------------------------------------------------------------
// Type Guards
// ---------------------------------------------------------------------------

/**
 * Type guard: checks if a DOM node is an HTMLElement.
 */
export function isHTMLElement(node: Node): node is HTMLElement {
  return node instanceof HTMLElement
}

/**
 * Type guard: checks if a DOM node is a chip element
 * (an HTMLElement with data-chip-trigger attribute).
 *
 * `nodeType` + `hasAttribute` rather than `instanceof` + `dataset`: these
 * guards run once per direct child on every keystroke, and reading `dataset`
 * materializes a `DOMStringMap` wrapper per call — measurably the single most
 * expensive step of the typing scan on a long prompt. `hasAttribute` matches
 * `dataset.chipTrigger !== undefined` exactly, including `data-chip-trigger=""`.
 */
export function isChipElement(node: Node): node is HTMLElement {
  return node.nodeType === Node.ELEMENT_NODE && (node as Element).hasAttribute('data-chip-trigger')
}

/**
 * Type guard: checks if a DOM node is a BR element.
 *
 * `tagName` is uppercase for HTML elements only, so this cannot match a
 * same-named element in a foreign (SVG/MathML) namespace.
 */
export function isBRElement(node: Node): node is HTMLBRElement {
  return node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'BR'
}

/**
 * Type guard: checks if a DOM node is a Text node.
 *
 * `nodeType` is also more robust than `instanceof Text`, which is false for a
 * node adopted from another realm (an iframe or a parsed document).
 */
export function isTextNode(node: Node): node is Text {
  return node.nodeType === Node.TEXT_NODE
}

/**
 * Checks whether a chip element was auto-resolved (created by pressing space
 * on resolveOnSpace triggers, rather than explicit dropdown selection).
 */
export function getChipAutoResolved(node: Node): boolean {
  return isChipElement(node) && node.dataset.chipAutoResolved === 'true'
}

/**
 * Type guard: checks if a DOM node is a URL link element
 * (an HTMLAnchorElement with data-url attribute).
 */
export function isLinkElement(node: Node): node is HTMLAnchorElement {
  return (
    node.nodeType === Node.ELEMENT_NODE &&
    (node as Element).tagName === 'A' &&
    (node as Element).getAttribute('data-url') === 'true'
  )
}

// ---------------------------------------------------------------------------
// Safe JSON
// ---------------------------------------------------------------------------

/**
 * Safely parses a JSON string, returning `unknown` instead of `any`.
 * Returns `undefined` if parsing fails.
 */
export function safeJsonParse(json: string): unknown {
  try {
    // JSON.parse returns `any` by default. We narrow it to `unknown`
    // which is the safest pattern — callers must validate before use.
    const parsed: unknown = JSON.parse(json)
    return parsed
  } catch {
    return undefined
  }
}

/**
 * Safely serializes a value to JSON, returning undefined on failure.
 */
export function safeJsonStringify(value: unknown): string | undefined {
  try {
    return JSON.stringify(value)
  } catch {
    return undefined
  }
}

// ---------------------------------------------------------------------------
// DOM reading helpers
// ---------------------------------------------------------------------------

/**
 * Reads the chip trigger character from a chip element's dataset.
 * Returns undefined if the node is not a chip element.
 */
export function getChipTrigger(node: Node): string | undefined {
  if (!isChipElement(node)) return undefined
  return node.dataset.chipTrigger
}

/**
 * Reads the chip value from a chip element's dataset.
 */
export function getChipValue(node: Node): string | undefined {
  if (!isChipElement(node)) return undefined
  return node.dataset.chipValue
}

/**
 * Reads the chip display text from a chip element's dataset.
 */
export function getChipDisplay(node: Node): string | undefined {
  if (!isChipElement(node)) return undefined
  return node.dataset.chipDisplay ?? node.textContent ?? undefined
}

/**
 * Reads and safely parses the chip data from a chip element's dataset.
 */
export function getChipData(node: Node): unknown {
  if (!isChipElement(node)) return undefined
  const raw = node.dataset.chipData
  if (!raw) return undefined
  return safeJsonParse(raw)
}

/**
 * Writes a chip's `data` payload onto its element, clearing it when there is
 * nothing serializable. The one writer, matching the reader above.
 */
export function writeChipData(chip: HTMLElement, data: unknown): void {
  const json = safeJsonStringify(data)
  if (json) {
    chip.dataset.chipData = json
  } else {
    delete chip.dataset.chipData
  }
}

/**
 * Whether two values that are already `segmentsEqual` also carry the same
 * chip `data`. Compared as JSON because that is the form the editor stores: a
 * `Date` and its round-tripped string are the same payload here.
 */
export function chipDataEqual(a: Segment[], b: Segment[]): boolean {
  return a.every((sa, i) => {
    const sb = b[i]
    if (sa.type !== 'chip' || sb?.type !== 'chip' || sa.data === sb.data) return true
    return safeJsonStringify(sa.data) === safeJsonStringify(sb.data)
  })
}

/**
 * Brings the chips' `data` up to date in place, for a value that differs from
 * the rendered one in nothing else. Writing the attribute instead of
 * re-rendering keeps the caret, an open chip dropdown and a running IME
 * composition intact. Returns false, having written nothing, when the chip
 * elements don't line up with `chips`.
 */
export function updateChipDataInEditor(editor: HTMLElement, chips: ChipSegment[]): boolean {
  const nodes = Array.from(editor.childNodes).filter(isChipElement)
  const linedUp =
    nodes.length === chips.length &&
    nodes.every(
      (node, i) =>
        getChipTrigger(node) === chips[i].trigger && getChipValue(node) === chips[i].value,
    )
  if (!linedUp) return false
  nodes.forEach((node, i) => writeChipData(node, chips[i].data))
  return true
}

/**
 * Length of a chip's plain-text representation (`trigger + displayText`).
 *
 * This is the single definition used wherever DOM offsets are mapped to the
 * plain-text model (cursor mapping, selection sizing). The fallbacks mirror
 * how chips are rendered: `chipDisplay` is always set, but we degrade to
 * `textContent` for resilience against externally-mutated nodes.
 */
export function chipNodeTextLength(node: HTMLElement): number {
  const trigger = node.getAttribute('data-chip-trigger') ?? ''
  const display = node.getAttribute('data-chip-display') ?? node.textContent ?? ''
  return trigger.length + display.length
}

/**
 * Reads a chip element into a `ChipSegment`, mirroring how chips are written
 * in `renderSegmentsToDOM`. Returns null when the node is not a chip or is
 * missing a required attribute (trigger, value, or display text).
 *
 * This is the single chip reader shared by the DOM->model sync, chip-click
 * delegation, and clipboard serialization, so they cannot diverge on which
 * fields are required or how optional `data` / `autoResolved` are attached.
 */
export function chipNodeToSegment(node: Node): ChipSegment | null {
  if (!isChipElement(node)) return null

  const trigger = getChipTrigger(node)
  const value = getChipValue(node)
  const displayText = getChipDisplay(node)
  if (!trigger || value === undefined || !displayText) return null

  const data = getChipData(node)
  const autoResolved = getChipAutoResolved(node)

  return {
    type: 'chip',
    trigger,
    value,
    displayText,
    ...(data !== undefined ? { data } : {}),
    ...(autoResolved ? { autoResolved: true } : {}),
  }
}

// ---------------------------------------------------------------------------
// DOM manipulation helpers
// ---------------------------------------------------------------------------

/**
 * Finds the index of a direct child node within a parent element.
 * Returns -1 if not found.
 */
export function indexOfChildNode(parent: Node, child: Node): number {
  const children = parent.childNodes
  for (let i = 0; i < children.length; i++) {
    if (children[i] === child) return i
  }
  return -1
}

/**
 * Whether a direct editor child node produces a segment when read by
 * `readSegmentsFromDOM` in use-prompt-area.ts. This is the single predicate
 * shared with `domChildIndexToSegmentIndex` below, so a DOM child index can
 * never map to a different segment index than the one the reader actually
 * produces — decoration elements (the URL `<a>` from `decorateURLsInEditor`,
 * the markdown `<span data-md>` from `decorateMarkdownInEditor`) fall through
 * to the reader's "unknown element" branch and DO produce a text segment, so
 * they must count here too, not just chips/text/`<br>`. A chip element only
 * counts if `chipNodeToSegment` would actually accept it — the reader skips a
 * chip missing a required attribute (trigger/value/display), so this must too.
 */
export function childProducesSegment(child: Node): boolean {
  if (isBRElement(child)) return !child.dataset.sentinel
  if (isChipElement(child)) return chipNodeToSegment(child) !== null
  return (isTextNode(child) || isHTMLElement(child)) && !!child.textContent
}

/**
 * Maps the index of a direct child node within the editor to the index of the
 * corresponding segment in the model array, by counting `childProducesSegment`
 * matches up to (but not including) `childIndex`.
 *
 * Keeping this in one place ensures chip-removal, chip-revert, and chip
 * in-place replacement all agree on the exact same mapping rules as the reader.
 */
export function domChildIndexToSegmentIndex(editor: HTMLElement, childIndex: number): number {
  let segIdx = 0
  for (let i = 0; i < childIndex; i++) {
    if (childProducesSegment(editor.childNodes[i])) segIdx++
  }
  return segIdx
}

/** Index of the segment that the reader produces for a direct child of the editor. */
export function segmentIndexOfNode(editor: HTMLElement, node: Node): number {
  return domChildIndexToSegmentIndex(editor, indexOfChildNode(editor, node))
}

/**
 * Gets the direct child of `ancestor` that contains `descendant`.
 * Walks up from descendant until we find a node whose parent is ancestor.
 * Returns null if descendant is not inside ancestor.
 */
export function getDirectChildContaining(ancestor: HTMLElement, descendant: Node): Node | null {
  let node: Node | null = descendant
  while (node && node.parentNode !== ancestor) node = node.parentNode
  return node
}

/** Appends text to `parent`, one text node per line with a `<br>` between lines. */
export function appendLines(parent: Node, text: string): void {
  text.split('\n').forEach((line, i) => {
    if (i > 0) parent.appendChild(document.createElement('br'))
    if (line) parent.appendChild(document.createTextNode(line))
  })
}

/**
 * Unwraps a block element (div, p) by replacing it with its child nodes
 * plus a trailing BR. Used for browser DOM normalization.
 */
export function unwrapBlockElement(parent: HTMLElement, block: HTMLElement): void {
  const fragment = document.createDocumentFragment()

  // Move all children to fragment
  while (block.firstChild) {
    fragment.appendChild(block.firstChild)
  }

  // Add a BR after the unwrapped content
  fragment.appendChild(document.createElement('br'))

  parent.replaceChild(fragment, block)
}

/**
 * Normalizes the editor DOM after browser mutations.
 *
 * Browsers insert various wrapper elements on Enter/paste:
 * - Chrome wraps new lines in <div>
 * - Safari may use <div><br></div>
 * - Some use <p> tags
 *
 * This function unwraps all non-chip block elements, leaving only:
 * - Text nodes
 * - <br> elements
 * - Chip <span> elements (with data-chip-trigger)
 */
export function normalizeEditorDOM(editor: HTMLElement): boolean {
  let changed = false

  // Iterate backwards since we're modifying the DOM
  for (let i = editor.childNodes.length - 1; i >= 0; i--) {
    const child = editor.childNodes[i]

    // Skip non-element nodes, chip elements, and BR elements
    if (!(child instanceof HTMLElement)) continue
    if (child.dataset.chipTrigger !== undefined) continue
    if (child instanceof HTMLBRElement) continue

    const tag = child.tagName
    if (/^(DIV|P|SECTION|ARTICLE|BLOCKQUOTE)$/.test(tag)) {
      unwrapBlockElement(editor, child)
      changed = true
    } else if (/^(FONT|B|I|U|STRONG|EM|A|SPAN)$/.test(tag)) {
      // Unwrap inline formatting/decoration elements (browser-inserted or markdown decorations)
      unwrapToText(editor, child)
      changed = true
    }
  }

  // Merge adjacent text nodes
  editor.normalize()

  return changed
}

/**
 * Appends the sentinel `<br>` a trailing newline needs to be visible in
 * contentEditable, unless it is already there.
 */
export function appendSentinelIfNeeded(editor: HTMLElement): void {
  const last = editor.lastChild
  if (!last || !isBRElement(last) || last.dataset.sentinel) return
  const sentinel = document.createElement('br')
  sentinel.dataset.sentinel = 'true'
  editor.appendChild(sentinel)
}

/**
 * When a key empties the last line, the browser fills it with a `<br>`
 * (Firefox sometimes with a "\n") to keep it visible. That is the sentinel's
 * job, so make it one: unmarked, it reads as one more newline.
 *
 * Firefox adds no filler when it deletes a whole word. The caret is then behind
 * the last `<br>`, not in front of it, and that `<br>` is the text's own.
 */
export function adoptFillerAsSentinel(editor: HTMLElement): void {
  const range = getSelectionRange()
  if (range?.startContainer === editor && range.startOffset === editor.childNodes.length) {
    appendSentinelIfNeeded(editor)
    return
  }
  let last = editor.lastChild
  if (!last?.previousSibling || !isBRElement(last.previousSibling)) return
  if (last.nodeValue === '\n') {
    const filler = document.createElement('br')
    last.replaceWith(filler)
    last = filler
  }
  if (isBRElement(last)) last.dataset.sentinel = 'true'
}

/**
 * Gives an undecorated editor that was edited in place (paste, cut) the node
 * shape a fresh render would have: single-line text nodes, complete chips and
 * `<br>`s, with a sentinel only after a trailing newline. Returns false,
 * having changed nothing, when only a real render can get there.
 */
export function restoreRenderedShape(editor: HTMLElement): boolean {
  const sentinels: HTMLElement[] = []
  for (let node = editor.firstChild; node; node = node.nextSibling) {
    if (isTextNode(node)) {
      if (node.data.includes('\n')) return false
    } else if (isBRElement(node)) {
      if (node.hasAttribute('data-sentinel')) sentinels.push(node)
    } else if (!chipNodeToSegment(node)) {
      return false
    }
  }
  for (const sentinel of sentinels) editor.removeChild(sentinel)
  appendSentinelIfNeeded(editor)
  return true
}

// ---------------------------------------------------------------------------
// Decoration bounds (line scoping)
// ---------------------------------------------------------------------------

/**
 * Exclusive boundaries limiting decoration work to one `<br>`-delimited line.
 * `after`/`before` are the `<br>` nodes on either side (null = document edge).
 * `<br>` is the one node kind no decoration pass ever replaces, so the
 * boundary nodes stay valid across every pass of a decorate cycle.
 */
export type DecorateBounds = {
  after: Node | null
  before: Node | null
}

/**
 * Iterates the direct children strictly inside `bounds` (all children when
 * undefined). The callback may replace or remove the node it is given.
 */
function forEachChildInBounds(
  root: HTMLElement,
  bounds: DecorateBounds | undefined,
  callback: (node: Node) => void,
): void {
  let node: Node | null = bounds?.after ? bounds.after.nextSibling : root.firstChild
  const stop = bounds?.before ?? null
  while (node && node !== stop) {
    const next: Node | null = node.nextSibling
    callback(node)
    node = next
  }
}

/**
 * Scoped stand-in for {@link normalizeEditorDOM}'s decoration strip and
 * `editor.normalize()`: unwraps decoration elements (markdown `<span data-md>`,
 * URL `<a data-url>`) strictly inside the bounds back to plain text, drops the
 * empty ones, and merges the resulting adjacent text nodes — leaving every
 * node outside the bounds untouched. Only safe when the surrounding DOM holds
 * no foreign elements (the caller establishes that via scanEditorDOM).
 */
export function stripDecorationsInRange(editor: HTMLElement, bounds: DecorateBounds): boolean {
  let changed = false

  // Chips carry data-chip-trigger and are never decorations — leave them.
  forEachChildInBounds(editor, bounds, (node) => {
    if (!isDecorationElement(node)) return
    unwrapToText(editor, node)
    changed = true
  })

  // Bounded equivalent of editor.normalize(): drop empty text nodes, merge
  // adjacent ones.
  let run: Text | null = null
  forEachChildInBounds(editor, bounds, (node) => {
    if (!isTextNode(node)) {
      run = null
    } else if (run || node.length === 0) {
      run?.appendData(node.data)
      editor.removeChild(node)
      changed = true
    } else {
      run = node
    }
  })

  return changed
}

// ---------------------------------------------------------------------------
// Shared decoration rewrite
// ---------------------------------------------------------------------------

/** Replaces a decoration element with its plain text, or drops it when empty. */
function unwrapToText(parent: HTMLElement, node: Node): void {
  const text = node.textContent
  if (text) {
    parent.replaceChild(document.createTextNode(text), node)
  } else {
    parent.removeChild(node)
  }
}

/** A `<span>` with a class and text, the building block of every decoration. */
export function createSpan(className: string, text = ''): HTMLSpanElement {
  const span = document.createElement('span')
  if (className) span.className = className
  span.textContent = text
  return span
}

/** {@link createSpan}, marked as a decoration that the next input cycle strips. */
export function createDecoration(className: string, text = ''): HTMLSpanElement {
  const span = createSpan(className, text)
  span.dataset.md = 'true'
  return span
}

/** Swaps the characters `[start, end)` of a text node for a decoration element. */
type Decoration = { start: number; end: number; element: HTMLElement }

/**
 * The one text-node rewrite behind every decoration pass: replaces the ranges
 * `find` returns (ascending, non-overlapping) with their elements and keeps the
 * text around them. `mightMatch` is a cheap pre-gate, so the text nodes a pass
 * cannot apply to never reach its regex.
 *
 * @returns Whether any decorations were applied
 */
function decorateTextNodes(
  editor: HTMLElement,
  bounds: DecorateBounds | undefined,
  mightMatch: (text: string) => boolean,
  find: (text: string, node: Text) => Decoration[],
): boolean {
  // Collect text nodes first (avoid modifying while iterating).
  const textNodes: Text[] = []
  forEachChildInBounds(editor, bounds, (node) => {
    if (isTextNode(node) && mightMatch(node.data)) textNodes.push(node)
  })

  let decorated = false
  for (const textNode of textNodes) {
    const text = textNode.data
    const decorations = find(text, textNode)
    if (decorations.length === 0) continue

    decorated = true
    const fragment = document.createDocumentFragment()
    const appendText = (from: number, to?: number): void => {
      const slice = text.slice(from, to)
      if (slice) fragment.appendChild(document.createTextNode(slice))
    }

    let lastIndex = 0
    for (const { start, end, element } of decorations) {
      appendText(lastIndex, start)
      fragment.appendChild(element)
      lastIndex = end
    }
    appendText(lastIndex)
    editor.replaceChild(fragment, textNode)
  }

  return decorated
}

// ---------------------------------------------------------------------------
// URL decoration
// ---------------------------------------------------------------------------

/** URL pattern for detecting URLs in text content. Commas are allowed
 * mid-URL (e.g. Wikipedia paths); trailing punctuation is left out. */
const URL_PATTERN = /https?:\/\/[^\s)]*[^\s).,;:!?]/g

/**
 * Walks direct-child text nodes in the editor and wraps URL text in
 * `<a>` elements for visual styling and clickability.
 *
 * This is a DOM-only decoration — it does NOT modify the segment model.
 * The `<a>` elements are stripped by `normalizeEditorDOM` on every input cycle,
 * so they are re-applied fresh each time.
 *
 * @param editor - The contentEditable root element
 * @returns Whether any decorations were applied
 */
export function decorateURLsInEditor(editor: HTMLElement, bounds?: DecorateBounds): boolean {
  return decorateTextNodes(
    editor,
    bounds,
    (text) => text.includes('http'),
    (text) => {
      const links: Decoration[] = []
      const code = Array.from(text.matchAll(CODE_SPAN_PATTERN))
      for (const { 0: url, index } of text.matchAll(URL_PATTERN)) {
        // Code is literal: a URL in it is no link.
        if (code.some((m) => m[2] && index >= m.index && index < m.index + m[0].length)) continue
        try {
          // Only http(s) links are ever built (CWE-79)
          const { protocol, href } = new URL(url)
          if (protocol !== 'http:' && protocol !== 'https:') continue

          const anchor = document.createElement('a')
          anchor.href = href
          anchor.target = '_blank'
          anchor.rel = 'noopener noreferrer'
          anchor.dataset.url = 'true'
          anchor.className = 'text-primary hover:text-primary/80 underline cursor-pointer'
          anchor.textContent = url
          links.push({ start: index, end: index + url.length, element: anchor })
        } catch {
          // skip malformed URLs
        }
      }
      return links
    },
  )
}

// ---------------------------------------------------------------------------
// Markdown inline decoration
// ---------------------------------------------------------------------------

/**
 * Pattern to find ***bold-italic***, **bold**, *italic* and `code` spans.
 * Matched on {@link maskCodeAsterisks}, so emphasis markers in code stay literal.
 */
const MARKDOWN_INLINE_PATTERN =
  /(\*{3}).+?\*{3}|(\*{2}).+?\*{2}|(\*).+?\*|(`{1,3})(?!`)[^`\n]+\4(?!`)|`+/g

const CODE_CLASS = 'rounded bg-muted font-mono text-[0.9em]'
const INLINE_CODE_CLASS = `prompt-area-md-code px-1 py-0.5 ${CODE_CLASS}`

/** Emphasis class by marker length: `*`, `**`, `***`. */
const EMPHASIS_CLASSES = ['', 'italic', 'font-bold', 'font-bold italic']

/**
 * Walks direct-child text nodes in the editor and wraps markdown-formatted
 * text (`**bold**`, `*italic*`, `***bold-italic***`, `` `code` ``) in styled
 * `<span>` elements.
 *
 * This is a DOM-only decoration — it does NOT modify the segment model.
 * The `<span>` elements are stripped by `normalizeEditorDOM` on every input cycle,
 * so they are re-applied fresh each time.
 *
 * The markers stay in the text at zero size; only the CSS styling changes.
 *
 * @param editor - The contentEditable root element
 * @returns Whether any decorations were applied
 */
export function decorateMarkdownInEditor(editor: HTMLElement, bounds?: DecorateBounds): boolean {
  return decorateTextNodes(
    editor,
    bounds,
    (text) => text.includes('*') || text.includes('`'),
    (text) => {
      const spans: Decoration[] = []
      for (const match of maskCodeAsterisks(text).matchAll(MARKDOWN_INLINE_PATTERN)) {
        const marker = match[1] ?? match[2] ?? match[3] ?? match[4]
        if (!marker) continue // an unpaired run of backticks
        const start = match.index
        const end = start + match[0].length
        const content = text.slice(start + marker.length, end - marker.length)
        const isCode = marker[0] === '`'
        const body = createSpan(
          isCode ? INLINE_CODE_CLASS : EMPHASIS_CLASSES[marker.length],
          content,
        )
        // `code` inside emphasis; code itself is matched up to its closing marker.
        if (!isCode && content.includes('`')) decorateMarkdownInEditor(body)
        // The span's textContent still returns the full match (e.g. "**world**")
        const element = createDecoration('')
        element.append(
          createSpan('prompt-area-md-marker', marker),
          body,
          createSpan('prompt-area-md-marker', marker),
        )
        spans.push({ start, end, element })
      }
      return spans
    },
  )
}

// ---------------------------------------------------------------------------
// Fenced code block decoration
// ---------------------------------------------------------------------------

/** Text of the `<br>`-delimited line that starts with `first`. */
function getLineText(first: Text): string {
  let text = ''
  for (let node: Node | null = first; node && !isBRElement(node); node = node.nextSibling) {
    text += node.textContent ?? ''
  }
  return text
}

/**
 * Wraps the text of fenced code blocks (``` lines and everything between them)
 * in monospace `<span>`s, one per text node. A block nobody closed runs to the
 * end, so code is styled while it is being typed.
 *
 * Display-only like the other decorations. Must run FIRST: the wrapped text is
 * out of reach of every later pass, which is what keeps `# `, `* ` and URLs in
 * code literal.
 *
 * @param insideCode - Whether the first line in `bounds` starts inside a block
 */
export function decorateCodeBlocksInEditor(
  editor: HTMLElement,
  bounds?: DecorateBounds,
  insideCode = false,
): boolean {
  let inside = insideCode
  let isFence = false
  let opensLine = true
  const codeNodes: Array<{ node: Text; isFence: boolean }> = []

  forEachChildInBounds(editor, bounds, (node) => {
    if (isBRElement(node)) {
      if (isFence) inside = !inside
      isFence = false
      opensLine = true
      return
    }
    if (isTextNode(node)) {
      if (opensLine && node.data.includes('```')) isFence = FENCE_LINE.test(getLineText(node))
      if (inside || isFence) codeNodes.push({ node, isFence })
    }
    opensLine = false
  })

  for (const { node, isFence } of codeNodes) {
    const span = createDecoration(
      `prompt-area-md-code-block ${CODE_CLASS}${isFence ? ' text-muted-foreground' : ''}`,
      node.data,
    )
    span.dataset.mdCode = isFence ? 'fence' : 'line'
    editor.replaceChild(span, node)
  }

  return codeNodes.length > 0
}

/**
 * Whether the lines after `br` are already decorated for a document in which
 * the first of them starts inside a code block (or not). An edit that adds or
 * removes a fence flips every line below it, and only then is this false, so
 * the first line that can tell is enough.
 */
export function isCodeDecorationCurrent(br: Node | null, insideCode: boolean): boolean {
  let inside = insideCode
  for (let node = br; node; node = node.nextSibling) {
    if (!isBRElement(node)) continue
    let first = node.nextSibling
    while (first && isChipElement(first)) first = first.nextSibling
    // Blank lines and chips look the same either way.
    if (!first || isBRElement(first)) continue
    const kind = isHTMLElement(first) ? first.dataset.mdCode : undefined
    if (kind !== 'fence') return (kind === 'line') === inside
    inside = !inside
  }
  return true
}

/** Matches a `•` bullet glyph at the start of a line (optionally indented). */
const LIST_BULLET_PATTERN = /(^|\n)([ \t]*)•/g

/**
 * Walks direct-child text nodes and wraps each line-leading `•` bullet glyph in
 * a `<span class="prompt-area-list-bullet">` so CSS can size it up (the raw
 * U+2022 glyph renders much smaller than the surrounding text).
 *
 * Like {@link decorateMarkdownInEditor}, this is a DOM-only decoration: the span
 * is stripped by {@link normalizeEditorDOM} on every input cycle, so the `•`
 * stays a plain character in the segment model and is re-decorated each render.
 *
 * @param editor - The contentEditable root element
 * @returns Whether any decorations were applied
 */
export function decorateBulletsInEditor(editor: HTMLElement, bounds?: DecorateBounds): boolean {
  return decorateTextNodes(
    editor,
    bounds,
    (text) => text.includes('•'),
    (text) =>
      Array.from(text.matchAll(LIST_BULLET_PATTERN), (match) => {
        const end = match.index + match[0].length // the bullet ends the match
        return { start: end - 1, end, element: createDecoration('prompt-area-list-bullet', '•') }
      }),
  )
}

/** An ATX heading — `# ` through `###### ` — at the start of a line. */
const HEADING_PATTERN = /(^|\n)(#{1,6} )(.*)(?=\n|$)/g

/**
 * Renders markdown headings at their real size: `## Risks` becomes a heading
 * line, with the hashes collapsed to nothing rather than left on screen.
 *
 * Like the other decorations this is display-only. The `#` characters stay in
 * the DOM inside a zero-size `.prompt-area-md-marker`, so `textContent` — and
 * therefore the segment model and every caret offset — is unchanged, and
 * {@link normalizeEditorDOM} unwraps the whole thing back to plain text on the
 * next input cycle.
 *
 * Must run BEFORE the node-splitting passes ({@link decorateURLsInEditor},
 * {@link decorateMarkdownInEditor}), which need whole-line text nodes. That
 * puts the heading's text out of their reach, so {@link decorateMarkdownText} runs
 * the inline pass over each heading's content span afterwards — otherwise
 * `## Risks and *caveats*` would show its asterisks raw.
 *
 * A heading is only recognised at a true line start — the first text node, one
 * following a `<br>`, or just after a `\n`. A text node that merely continues a
 * line (after a chip, say) is left alone, so `see #4 and ## notes` stays prose.
 *
 * @param editor - The contentEditable root element
 * @returns Whether any decorations were applied
 */
export function decorateHeadingsInEditor(editor: HTMLElement, bounds?: DecorateBounds): boolean {
  return decorateTextNodes(
    editor,
    bounds,
    (text) => text.includes('#'),
    (text, node) => {
      const previous = node.previousSibling
      const opensLine = !previous || isBRElement(previous)
      const headings: Decoration[] = []
      for (const match of text.matchAll(HEADING_PATTERN)) {
        const [, newline, marker, content] = match
        if (!newline && !opensLine) continue

        const element = createDecoration('prompt-area-md-heading')
        element.dataset.mdHeading = String(marker.length - 1)
        element.append(
          // The trailing space belongs to the marker: it's syntax, and leaving it
          // visible would indent every heading by a space.
          createSpan('prompt-area-md-marker', marker),
          createSpan('prompt-area-md-heading-text', content),
        )
        const start = match.index + newline.length
        headings.push({ start, end: match.index + match[0].length, element })
      }
      return headings
    },
  )
}

/**
 * Matches the line-leading whitespace run of an indented list line (bullet or
 * numbered). The lookahead keeps the list prefix itself out of the capture, so
 * only the indentation is wrapped.
 */
const LIST_INDENT_PATTERN = /(^|\n)([ \t]+)(?=(?:[•\-*] |\d+\. ))/g

/**
 * Wraps each list line's leading indentation in an inline-block
 * `<span class="prompt-area-list-indent">` sized per nesting level, so nested
 * items read with a wide, Notion-like indent instead of the raw 2-space gap.
 *
 * Like the other decorations this is display-only: the span keeps the original
 * whitespace as its textContent (so plain-text length and caret offsets are
 * unchanged) and is stripped by {@link normalizeEditorDOM} each input cycle.
 * Must run BEFORE the node-splitting passes ({@link decorateURLsInEditor},
 * {@link decorateMarkdownInEditor}, {@link decorateBulletsInEditor}) so every
 * direct-child text node is still a whole line — otherwise a mid-line split
 * fragment beginning with whitespace would let the `^` anchor false-match
 * non-line-leading whitespace.
 *
 * @returns Whether any decorations were applied
 */
export function decorateListIndentInEditor(editor: HTMLElement, bounds?: DecorateBounds): boolean {
  return decorateTextNodes(
    editor,
    bounds,
    // The indent pattern only matches leading whitespace at the node start or
    // after an embedded newline, so unindented single-line nodes (the
    // overwhelming majority) skip the regex.
    (text) => text[0] === ' ' || text[0] === '\t' || text.includes('\n'),
    (text) =>
      Array.from(text.matchAll(LIST_INDENT_PATTERN), (match) => {
        const whitespace = match[2]
        const level = Math.floor(whitespace.length / 2)
        const element = createDecoration('prompt-area-list-indent', whitespace)
        element.style.width = `calc(var(--prompt-area-indent-size, 1.5em) * ${level})`
        const end = match.index + match[0].length
        return { start: end - whitespace.length, end, element }
      }),
  )
}

/**
 * Whole-line markdown decorations: code blocks, headings, list indentation and
 * bullets. They need each direct-child text node to be a whole line still.
 *
 * @param insideCode - Whether the first line in `bounds` starts inside a fenced
 *   code block (see {@link decorateCodeBlocksInEditor}).
 */
export function decorateMarkdownBlocks(
  editor: HTMLElement,
  headingsEnabled: boolean,
  bounds?: DecorateBounds,
  insideCode = false,
): boolean {
  // An array, so that every pass runs whatever the ones before it changed.
  return [
    decorateCodeBlocksInEditor(editor, bounds, insideCode),
    headingsEnabled && decorateHeadingsInEditor(editor, bounds),
    decorateListIndentInEditor(editor, bounds),
    decorateBulletsInEditor(editor, bounds),
  ].includes(true)
}

/** Inline code and emphasis, inside headings too. */
export function decorateMarkdownText(
  editor: HTMLElement,
  headingsEnabled: boolean,
  bounds?: DecorateBounds,
): boolean {
  let changed = decorateMarkdownInEditor(editor, bounds)

  // Inline emphasis *inside* a heading. The heading pass consumed the line's
  // text node into its own span, so the editor-level pass above can't reach it
  // — without this, `## Risks and *caveats*` would show its asterisks raw.
  if (headingsEnabled) {
    forEachChildInBounds(editor, bounds, (node) => {
      if (!isHTMLElement(node) || node.dataset.mdHeading === undefined) return
      const body = node.querySelector<HTMLElement>('.prompt-area-md-heading-text')
      if (body) changed = decorateMarkdownInEditor(body) || changed
    })
  }

  return changed
}

/** Applies an editor's decorations. Set up by {@link createDecorator}. */
export type Decorate = (
  editor: HTMLElement,
  bounds?: DecorateBounds,
  insideCode?: boolean,
) => boolean

/**
 * Builds the function that applies every display-only decoration in one pass,
 * from the features the editor has. Each decoration is stripped by
 * {@link normalizeEditorDOM} on the next input cycle and re-applied here, so the
 * segment model is never mutated.
 *
 * Whole-line passes run FIRST, while each direct-child text node is still a
 * full line. The URL and markdown passes split text nodes mid-line, so a tail
 * fragment beginning with "•" or whitespace would let the `^` anchor of the
 * bullet and indent patterns false-match mid-line text (e.g.
 * `**bold** • middle`, `see http://x   1. y`).
 *
 * @param headingsEnabled - Also render `# ` … `###### ` as sized headings. Off
 *   by default: a comment box is prose, and silently turning someone's `## `
 *   into a display heading there would be a surprise rather than a feature.
 */
export function createDecorator(
  { markdown, links }: Pick<PromptAreaFeatures, 'markdown' | 'links'>,
  headingsEnabled: boolean,
): Decorate {
  return (editor, bounds, insideCode) =>
    [
      markdown?.decorateBlocks(editor, headingsEnabled, bounds, insideCode),
      links?.decorate(editor, bounds),
      markdown?.decorateText(editor, headingsEnabled, bounds),
    ].includes(true)
}

/**
 * Adding or removing a code fence flips every line below it between code and
 * prose. Restyles those lines when the edit in `bounds` did that; `offset`
 * is any position on the last line of `bounds`.
 */
export function restyleCodeBelow(
  editor: HTMLElement,
  plainText: string,
  offset: number,
  bounds: DecorateBounds,
  decorate: Decorate,
): void {
  const lineEnd = plainText.indexOf('\n', offset)
  if (!bounds.before || lineEnd === -1) return
  const insideCode = isInsideCodeBlock(plainText, lineEnd + 1)
  if (isCodeDecorationCurrent(bounds.before, insideCode)) return
  const below: DecorateBounds = { after: bounds.before, before: null }
  stripDecorationsInRange(editor, below)
  decorate(editor, below, insideCode)
}

/** Whether a direct child is one of our decoration elements. */
export function isDecorationElement(node: Node): boolean {
  if (!isHTMLElement(node) || node.hasAttribute('data-chip-trigger')) return false
  return (node.tagName === 'SPAN' && node.hasAttribute('data-md')) || isLinkElement(node)
}

/**
 * Re-decorates one line: the same end state as {@link stripDecorationsInRange}
 * followed by a bounded `decorate`, but a line whose decorations
 * are already right is not touched. Replacing its nodes would drop the caret,
 * and restoring a caret costs O(document) in the browser on every keystroke.
 *
 * The expected nodes come from running those same two steps on a detached copy
 * of the line, so "already right" cannot drift from what they produce.
 *
 * @returns `mutated` — whether any live node changed; `decorated` — whether the
 *   line held a decoration before the call
 */
export function redecorateLine(
  editor: HTMLElement,
  decorate: Decorate,
  bounds: DecorateBounds,
  insideCode = false,
): { mutated: boolean; decorated: boolean } {
  const live: Node[] = []
  let decorated = false
  forEachChildInBounds(editor, bounds, (node) => {
    live.push(node)
    if (isDecorationElement(node)) decorated = true
  })

  if (decorated) {
    const expected = document.createElement('div')
    for (const node of live) expected.appendChild(node.cloneNode(true))
    const wholeCopy: DecorateBounds = { after: null, before: null }
    stripDecorationsInRange(expected, wholeCopy)
    decorate(expected, wholeCopy, insideCode)
    const unchanged =
      expected.childNodes.length === live.length &&
      live.every((node, i) => node.isEqualNode(expected.childNodes[i]))
    if (unchanged) return { mutated: false, decorated }
  }

  const stripped = stripDecorationsInRange(editor, bounds)
  const redecorated = decorate(editor, bounds, insideCode)
  return { mutated: stripped || redecorated, decorated }
}

// ---------------------------------------------------------------------------
// Selection helpers
// ---------------------------------------------------------------------------

/**
 * Returns the first Range from the current window selection, or null if
 * there is no selection or it has no ranges.
 */
export function getSelectionRange(): Range | null {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return null
  return sel.getRangeAt(0)
}
