import { createRangeAtOffset } from './cursor-helpers'

/** Plain-text offsets in the editor. */
export type TextRange = { start: number; end: number }

/**
 * Styles ranges of the editor's text with the `::highlight(name)` rule of the
 * stylesheet, without changing the DOM. Returns the undo. Browsers without the
 * CSS Custom Highlight API show the text as it is.
 */
export function highlightText(
  editor: HTMLElement | null | undefined,
  name: string,
  offsets: TextRange[],
): (() => void) | undefined {
  if (!editor || typeof Highlight === 'undefined' || !CSS.highlights) return
  // Shared by every editor on the page.
  const highlight = CSS.highlights.get(name) ?? new Highlight()
  CSS.highlights.set(name, highlight)
  let ranges: Range[] = []
  const clear = () => ranges.forEach((range) => highlight.delete(range))
  const draw = () => {
    clear()
    ranges = offsets.map(({ start, end }) => createRangeAtOffset(editor, start, end))
    ranges.forEach((range) => highlight.add(range))
  }
  draw()
  // The editor can be redrawn with the same text, e.g. when `markdown` changes.
  const observer = new MutationObserver(draw)
  observer.observe(editor, { childList: true, subtree: true })
  return () => {
    observer.disconnect()
    clear()
  }
}
