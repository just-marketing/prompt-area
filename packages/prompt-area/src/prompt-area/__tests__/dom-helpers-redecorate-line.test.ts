import { describe, it, expect, beforeEach } from 'vitest'
import { links, markdown } from '../features'
import { decorateEditor } from './test-helpers'
import {
  normalizeEditorDOM,
  redecorateLine,
  createDecorator,
  type DecorateBounds,
} from '../dom-helpers'

// ---------------------------------------------------------------------------
// redecorateLine must always reach what a full normalize + decorate produces,
// and must not touch a line that is already there.
// ---------------------------------------------------------------------------

const decorate = createDecorator({ links, markdown }, true)
const WHOLE: DecorateBounds = { after: null, before: null }

function makeEditor(line: string): HTMLDivElement {
  const editor = document.createElement('div')
  editor.append(document.createTextNode(line))
  decorateEditor(editor, true, true)
  document.body.append(editor)
  return editor
}

function fullPassHTML(editor: HTMLElement): string {
  const reference = document.createElement('div')
  for (const node of Array.from(editor.childNodes)) reference.append(node.cloneNode(true))
  normalizeEditorDOM(reference)
  decorateEditor(reference, true, true)
  return reference.innerHTML
}

/** Every text node in the editor, i.e. every place a native edit can land. */
function textNodes(editor: HTMLElement): Text[] {
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
  const found: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text) found.push(node)
  }
  return found
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('redecorateLine', () => {
  it.each([
    ['text after bold', 'a **bold** tail', 'last'],
    ['inside bold', 'a **bold**', 'bold'],
    ['text after a link', 'see https://example.com tail', 'last'],
    ['bullet item', '• item', 'last'],
    ['indented bullet item', '    • item', 'last'],
    ['heading', '## Title with *stress* here', 'last'],
  ])('leaves the nodes alone when the decorations still hold: %s', (_name, line, where) => {
    const editor = makeEditor(line)
    const nodes = textNodes(editor)
    const target = where === 'last' ? nodes[nodes.length - 1] : nodes.find((n) => n.data === where)
    target?.appendData('x')
    const before = Array.from(editor.childNodes)
    const expected = fullPassHTML(editor)

    expect(redecorateLine(editor, decorate, WHOLE)).toEqual({ mutated: false, decorated: true })
    expect(Array.from(editor.childNodes)).toEqual(before)
    before.forEach((node, i) => expect(editor.childNodes[i]).toBe(node))
    expect(editor.innerHTML).toBe(expected)
  })

  it('matches the full pass for every single-character edit of decorated lines', () => {
    const lines = [
      '• a **bold** and *it* https://example.com/x end',
      '  - nested ***both*** tail',
      '### Head *one* **two**',
      '**a****b** https://a.example,https://b.example',
    ]
    for (const line of lines) {
      const nodeCount = textNodes(makeEditor(line)).length
      for (let n = 0; n < nodeCount; n++) {
        const length = textNodes(makeEditor(line))[n].length
        for (let at = 0; at <= length; at++) {
          for (const typed of ['x', ' ', '*', '']) {
            const editor = makeEditor(line)
            const node = textNodes(editor)[n]
            // '' deletes the character at `at` instead of typing one.
            node.replaceData(at, typed ? 0 : 1, typed)
            const expected = fullPassHTML(editor)
            redecorateLine(editor, decorate, WHOLE)
            expect(editor.innerHTML, `${line} | node ${n} @${at} "${typed}"`).toBe(expected)
          }
        }
      }
    }
  })

  it('merges split text nodes even when the markup looks right', () => {
    const editor = makeEditor('a **bold** tail')
    editor.append(document.createTextNode('x'))
    expect(redecorateLine(editor, decorate, WHOLE).mutated).toBe(true)
    expect(editor.childNodes).toHaveLength(3)
  })
})
