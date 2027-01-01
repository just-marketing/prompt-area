import {
  applySelectionRange,
  createRangeAtOffset,
  findDOMPosition,
  getSelectionOffsets,
} from './cursor-helpers'
import { createDecoration, createSpan, isTextNode } from './dom-helpers'
import type { TextRange } from './prompt-area-engine'

const FIELD = 'prompt-area-blank'
const BLANK = /^\{\{.+\}\}$/

const getField = (editor: HTMLElement, start: number) =>
  findDOMPosition(editor, start + 1).node.parentElement?.closest('.' + FIELD)

/**
 * Wraps the `{{name}}` at `start` in a field with hidden braces, unless it has one.
 * A name that is split by other styling stays as it is.
 */
function wrapBlank(editor: HTMLElement, { start, end }: TextRange): boolean {
  const { node, offset } = findDOMPosition(editor, start + 1)
  const at = offset - 1
  if (!isTextNode(node) || node.parentElement?.closest('.' + FIELD)) return false
  const text = node.data.slice(at, at + end - start)
  // Also when the editor is a step ahead of `blanks`, which are drawn again then.
  if (text.length < end - start || !BLANK.test(text)) return false

  const field = createDecoration(FIELD)
  field.append(
    createSpan(FIELD + '-brace', text.slice(0, 2)),
    createSpan(FIELD + '-name', text.slice(2, -2)),
    createSpan(FIELD + '-brace', text.slice(-2)),
  )
  const rest = node.splitText(at)
  rest.deleteData(0, text.length)
  rest.before(field)
  for (const part of [node, rest]) if (part.length === 0) part.remove()
  return true
}

/**
 * Shows blanks as fields, with the decoration elements that the editor reads as
 * plain text and strips when their line changes. The blank at `activeStart` gets
 * a caret, as if it were empty. Keeps the fields when the editor is redrawn;
 * returns the undo of that.
 */
export function showBlankFields(
  editor: HTMLElement,
  blanks: TextRange[],
  activeStart: number | null,
  isComposing: { current: boolean },
): () => void {
  const draw = () => {
    // Words that replace a blank don't look like one, also before the editor redraws.
    for (const field of editor.querySelectorAll('.' + FIELD)) {
      if (BLANK.test(field.textContent ?? '')) continue
      field.removeAttribute('class')
      for (const part of field.children) part.removeAttribute('class')
    }
    // Moving text around would break off the input method.
    if (blanks.length === 0 || isComposing.current) return
    const selection = getSelectionOffsets(editor)
    if (blanks.map((blank) => wrapBlank(editor, blank)).includes(true) && selection) {
      const range = createRangeAtOffset(editor, selection.start, selection.end)
      applySelectionRange(editor, range, { scroll: false })
    }
    for (const { start } of blanks) {
      getField(editor, start)?.toggleAttribute('data-active', start === activeStart)
    }
    // Not the changes made here.
    observer.takeRecords()
  }
  const observer = new MutationObserver(draw)
  observer.observe(editor, { childList: true, characterData: true, subtree: true })
  draw()
  return () => observer.disconnect()
}
