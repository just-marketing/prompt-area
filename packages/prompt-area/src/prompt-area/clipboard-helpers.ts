/**
 * Clipboard-related DOM utilities for the PromptArea component.
 * Handles serializing selections and inserting pasted segments at the cursor.
 *
 * Not merged into dom-helpers.ts to avoid overcrowding that file with
 * clipboard I/O concerns alongside its DOM traversal and chip-accessor helpers.
 */
import type { Segment } from './types'
import {
  chipNodeToSegment,
  getChipDisplay,
  getChipTrigger,
  getSelectionRange,
  isChipElement,
  isHTMLElement,
} from './dom-helpers'
import { mergeAdjacentTextSegments, segmentText } from './prompt-area-engine'
import { getTextLengthInRange } from './cursor-helpers'

/**
 * Visitor callbacks for {@link walkFragmentNodes}. Each fires for the
 * corresponding node kind encountered during a depth-first walk.
 */
type FragmentVisitor = {
  /** A text node — receives its text content (may be empty). */
  onText: (text: string) => void
  /** A chip element (has `data-chip-trigger`). */
  onChip: (node: HTMLElement) => void
  /** A `<br>` line break. */
  onBreak: () => void
}

/**
 * Depth-first walk of a selection fragment, classifying each node as text,
 * chip, or line break and recursing into any other element (decoration spans,
 * anchors, browser-inserted wrappers).
 *
 * Both fragment serializers share this single traversal so they cannot drift
 * on which nodes count as chips/breaks or how nested decorations are unwrapped.
 */
function walkFragmentNodes(fragment: DocumentFragment, visitor: FragmentVisitor): void {
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      visitor.onText(node.textContent ?? '')
    } else if (isChipElement(node)) {
      visitor.onChip(node)
    } else if (isHTMLElement(node) && node.tagName === 'BR') {
      visitor.onBreak()
    } else {
      node.childNodes.forEach(walk)
    }
  }

  fragment.childNodes.forEach(walk)
}

/**
 * Serializes a DocumentFragment (from selection) to plain text,
 * converting chip elements to their `trigger + displayText` form.
 */
export function serializeFragmentToPlainText(fragment: DocumentFragment): string {
  let text = ''

  walkFragmentNodes(fragment, {
    onText: (value) => {
      text += value
    },
    onChip: (node) => {
      text += (getChipTrigger(node) ?? '') + (getChipDisplay(node) ?? '')
    },
    onBreak: () => {
      text += '\n'
    },
  })

  return text
}

/**
 * Serializes a DocumentFragment to an array of Segment objects,
 * preserving chip data for internal copy/paste.
 */
export function serializeFragmentToSegments(fragment: DocumentFragment): Segment[] {
  const segments: Segment[] = []

  walkFragmentNodes(fragment, {
    onText: (value) => {
      if (value) segments.push({ type: 'text', text: value })
    },
    onChip: (node) => {
      const chip = chipNodeToSegment(node)
      if (chip) segments.push(chip)
    },
    onBreak: () => {
      segments.push({ type: 'text', text: '\n' })
    },
  })

  return segments
}

/** Clipboard type holding a reference to this page's own latest chip copy. */
export const SEGMENTS_CLIPBOARD_TYPE = 'text/prompt-area-segments'

/**
 * The latest copy that contained chips. One entry is enough because the system
 * clipboard holds one copy. The segments are kept as JSON so every paste gets
 * fresh objects, whatever consumers do with the `data` they receive.
 */
let latestCopy: { reference: string; plainText: string; json: string } | null = null

/** 128 random bits as hex. `crypto.randomUUID` is missing on plain-http pages. */
function createReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Clipboards may rewrite line endings and non-breaking spaces, so compare without whitespace. */
function withoutWhitespace(text: string): string {
  return text.replace(/\s+/g, '')
}

/**
 * Keeps a copy's segments in this page's memory, replacing the previous one,
 * and returns the reference to put on the clipboard in their place.
 */
export function rememberCopiedSegments(segments: Segment[], plainText: string): string {
  const reference = createReference()
  latestCopy = { reference, plainText, json: JSON.stringify(segments) }
  return reference
}

/** Drops the remembered copy, once a chip-free copy has replaced it on the clipboard. */
export function forgetCopiedSegments(): void {
  latestCopy = null
}

/**
 * Restores chips only from this page's own copy. Returns null when the
 * clipboard's reference or plain text belongs to any other copy, so the caller
 * pastes the plain text instead.
 */
export function recallCopiedSegments(reference: string, plainText: string): Segment[] | null {
  if (!latestCopy || reference !== latestCopy.reference) return null
  if (withoutWhitespace(plainText) !== withoutWhitespace(latestCopy.plainText)) return null
  return JSON.parse(latestCopy.json) as Segment[]
}

/** Whether any part of `node` is selected. Firefox can hold several ranges. */
export function selectionIncludes(selection: Selection, node: Node): boolean {
  if (selection.isCollapsed) return false
  for (let i = 0; i < selection.rangeCount; i++) {
    if (selection.getRangeAt(i).intersectsNode(node)) return true
  }
  return false
}

/** Whether any part of a chip inside `editor` is selected. */
export function selectionIncludesChip(selection: Selection, editor: HTMLElement): boolean {
  if (!selectionIncludes(selection, editor)) return false
  return Array.from(editor.querySelectorAll('[data-chip-trigger]')).some((chip) =>
    selectionIncludes(selection, chip),
  )
}

/**
 * Inserts pasted segments at the current cursor position within existing segments.
 * Splits any text segment that straddles the cursor so the pasted content lands
 * exactly at the cursor and nothing before or after is lost.
 */
export function insertSegmentsAtCursor(
  currentSegments: Segment[],
  pastedSegments: Segment[],
  editor: HTMLElement,
): Segment[] {
  const range = getSelectionRange()
  if (!range) return [...currentSegments, ...pastedSegments]

  const preRange = document.createRange()
  preRange.selectNodeContents(editor)
  preRange.setEnd(range.startContainer, range.startOffset)
  const cursorOffset = getTextLengthInRange(preRange)

  const result: Segment[] = []
  let offset = 0
  let inserted = false

  const insertOnce = (): void => {
    if (!inserted) for (const seg of pastedSegments) result.push(seg)
    inserted = true
  }

  for (const seg of currentSegments) {
    const splitAt = cursorOffset - offset
    const { length } = segmentText(seg)
    offset += length

    if (splitAt <= 0) insertOnce()
    if (seg.type === 'text' && splitAt > 0 && splitAt < length) {
      // Cursor falls inside this text segment — split it.
      result.push({ type: 'text', text: seg.text.slice(0, splitAt) })
      insertOnce()
      result.push({ type: 'text', text: seg.text.slice(splitAt) })
    } else {
      result.push(seg)
    }
  }

  insertOnce()
  return mergeAdjacentTextSegments(result)
}
