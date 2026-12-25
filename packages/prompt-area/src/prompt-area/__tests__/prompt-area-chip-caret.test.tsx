import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCursorOffset, moveSelectionOutOfChips } from '../cursor-helpers'
import { resolveTriggersInSegments } from '../prompt-area-engine'
import { PromptArea } from '../prompt-area'
import { hashtagTrigger, mentionTrigger } from '../trigger-presets'
import type { Segment } from '../types'
import { redoKey, restoreRangeRect, undoKey } from './test-helpers'

const chip = (value: string): Segment => ({ type: 'chip', trigger: '@', value, displayText: value })
const text = (value: string): Segment => ({ type: 'text', text: value })

function renderEditor(initial: Segment[]) {
  function Wrap() {
    const [value, setValue] = useState(initial)
    return <PromptArea value={value} onChange={setValue} markdown />
  }
  render(<Wrap />)
  const editor = screen.getByRole<HTMLDivElement>('textbox')
  editor.focus()
  return editor
}

const place = (node: Node, offset: number) => window.getSelection()!.collapse(node, offset)

/** Presses a key and says whether the browser was left to handle it. */
const press = (editor: HTMLElement, key: string, init = {}) =>
  fireEvent.keyDown(editor, { key, ...init })

const caretAt = () => {
  const { anchorNode, anchorOffset } = window.getSelection()!
  return [anchorNode, anchorOffset]
}

afterEach(() => vi.restoreAllMocks())

describe('caret inside a chip', () => {
  it.each([
    ['start', 0, 0],
    ['end', 2, 1],
  ])('moves out to the %s before a key is handled', (_, inside, outside) => {
    const editor = renderEditor([chip('a')])
    place(editor.firstChild!.firstChild!, inside)
    press(editor, 'x')
    expect(caretAt()).toEqual([editor, outside])
  })

  it('keeps the direction of a backward selection', () => {
    const editor = renderEditor([chip('a'), text('yy')])
    const sel = window.getSelection()!
    sel.setBaseAndExtent(editor.childNodes[1], 2, editor.firstChild!, 0)
    moveSelectionOutOfChips(editor)
    expect([sel.anchorNode, sel.anchorOffset]).toEqual([editor.childNodes[1], 2])
    expect([sel.focusNode, sel.focusOffset]).toEqual([editor, 0])
  })
})

describe('caret keys next to a chip', () => {
  it('steps over a chip that starts the prompt, and between chips', () => {
    const editor = renderEditor([chip('a'), chip('b')])
    place(editor, 2)
    press(editor, 'ArrowLeft')
    expect(caretAt()).toEqual([editor, 1])
    press(editor, 'ArrowLeft')
    expect(caretAt()).toEqual([editor, 0])
    press(editor, 'ArrowRight')
    expect(caretAt()).toEqual([editor, 1])
  })

  it('swaps the arrows in a right-to-left editor', () => {
    const editor = renderEditor([chip('a')])
    editor.style.direction = 'rtl'
    place(editor, 0)
    press(editor, 'ArrowLeft')
    expect(caretAt()).toEqual([editor, 1])
  })

  it('leaves the keys to the browser next to text, a line break or with a modifier', () => {
    const editor = renderEditor([text('x'), chip('a'), text('y\n'), chip('b')])
    place(editor.childNodes[2], 0)
    expect(press(editor, 'ArrowLeft')).toBe(true)
    place(editor, 5)
    expect(press(editor, 'ArrowLeft')).toBe(true)
    expect(press(editor, 'ArrowLeft', { shiftKey: true })).toBe(true)
  })

  it('moves to a chip at the edge of the line with Home and End', () => {
    const editor = renderEditor([chip('a'), text(' x '), chip('b'), text('\ny')])
    place(editor.childNodes[1], 1)
    press(editor, 'End')
    expect(caretAt()).toEqual([editor, 3])
    press(editor, 'Home')
    expect(caretAt()).toEqual([editor, 0])
  })

  it.each(['End', 'ArrowDown'])('passes the chips in front of it before %s', (key) => {
    const editor = renderEditor([chip('a'), chip('b'), text(' x\ny')])
    place(editor, 0)
    expect(press(editor, key)).toBe(true)
    expect(caretAt()).toEqual([editor.childNodes[2], 0])

    place(editor, 0)
    expect(press(editor, key, { shiftKey: true })).toBe(true)
    const { anchorNode, anchorOffset, focusNode, focusOffset } = window.getSelection()!
    expect([anchorNode, anchorOffset]).toEqual([editor, 0])
    expect([focusNode, focusOffset]).toEqual([editor.childNodes[2], 0])
  })

  it('leaves Home to the browser on a lower row of a wrapped line', () => {
    const editor = renderEditor([chip('a'), text(' x y')])
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 20, 16),
    )
    // At a wrap, the caret is measured at the end of the row above it.
    Range.prototype.getBoundingClientRect = () => new DOMRect(60, 0, 0, 16)
    Range.prototype.getClientRects = () => [new DOMRect(0, 20, 30, 16)] as unknown as DOMRectList
    try {
      place(editor.childNodes[1], 3)
      expect(press(editor, 'Home')).toBe(true)
      expect(caretAt()).toEqual([editor.childNodes[1], 3])
    } finally {
      restoreRangeRect()
      Reflect.deleteProperty(Range.prototype, 'getClientRects')
    }
  })

  it('does not take the next line for a lower row when Home is pressed at the end of a line', () => {
    const editor = renderEditor([chip('a'), text(' x\ny')])
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 20, 16),
    )
    Range.prototype.getBoundingClientRect = () => new DOMRect(60, 0, 0, 16)
    Range.prototype.getClientRects = function (this: Range) {
      const reachesNextLine = this.cloneContents().textContent?.includes('y')
      return (reachesNextLine ? [new DOMRect(0, 20, 30, 16)] : []) as unknown as DOMRectList
    }
    try {
      place(editor.childNodes[1], 2)
      press(editor, 'Home')
      expect(caretAt()).toEqual([editor, 0])
    } finally {
      restoreRangeRect()
      Reflect.deleteProperty(Range.prototype, 'getClientRects')
    }
  })

  it('uses Cmd+arrow, not Home and End, on macOS', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
    const editor = renderEditor([text('x '), chip('a')])
    place(editor.firstChild!, 0)
    expect(press(editor, 'End')).toBe(true)
    press(editor, 'ArrowRight', { metaKey: true })
    expect(caretAt()).toEqual([editor, 2])
  })
})

describe('caret after a change', () => {
  it('is after pasted chips', () => {
    const editor = renderEditor([text('ab')])
    place(editor.firstChild!, 1)
    const data = new Map<string, string>()
    const clipboardData = {
      files: [],
      items: [],
      setData: (type: string, value: string) => data.set(type, value),
      getData: (type: string) => data.get(type) ?? '',
    }
    act(() => {
      const source = document.createRange()
      const chipNode = document.createElement('span')
      chipNode.dataset.chipTrigger = '@'
      chipNode.dataset.chipValue = 'anna'
      chipNode.dataset.chipDisplay = 'anna'
      chipNode.textContent = '@anna'
      editor.appendChild(chipNode)
      source.selectNode(chipNode)
      const sel = window.getSelection()!
      sel.removeAllRanges()
      sel.addRange(source)
      fireEvent.copy(editor, { clipboardData })
      chipNode.remove()
    })
    place(editor.firstChild!, 1)
    fireEvent.paste(editor, { clipboardData })
    expect(editor.textContent).toBe('a@annab')
    expect(getCursorOffset(editor)).toBe(6)
  })

  it('is after the text that undo and redo changed', () => {
    const editor = renderEditor([text('say '), chip('anna'), text(' hi')])
    place(editor.childNodes[2], 0)
    press(editor, 'Backspace')
    expect(editor.textContent).toBe('say  hi')
    press(editor, 'z', undoKey)
    expect(editor.textContent).toBe('say @anna hi')
    expect(getCursorOffset(editor)).toBe(9)
    press(editor, 'z', redoKey)
    expect(getCursorOffset(editor)).toBe(4)
  })

  it('stays in place when undo changes a chip but not the text', () => {
    const auto: Segment = { ...chip('anna'), autoResolved: true } as Segment
    const editor = renderEditor([text('hi '), auto, text(' and more')])
    place(editor.childNodes[2], 0)
    press(editor, 'Backspace')
    expect(editor.querySelector('[data-chip-trigger]')).toBeNull()
    press(editor, 'z', undoKey)
    expect(editor.querySelector('[data-chip-trigger]')).not.toBeNull()
    expect(getCursorOffset(editor)).toBe(8)
  })
})

it('does not turn the marker of a pasted heading into a chip', () => {
  const triggers = [hashtagTrigger()]
  const segments = [text('## Title #tag')]
  expect(resolveTriggersInSegments(segments, triggers)).toEqual([
    text('## Title '),
    expect.objectContaining({ type: 'chip', value: 'tag' }),
  ])
})

describe('Home and End in front of a chip', () => {
  it.each([
    ['the prompt', [chip('a'), text(' b')], 0],
    ['a line', [text('x\n'), chip('a'), text(' b')], 2],
  ])('Home stays at the start of %s', (_, value, offset) => {
    const editor = renderEditor(value)
    place(editor, offset)
    expect(press(editor, 'Home')).toBe(false)
    expect(caretAt()).toEqual([editor, offset])
  })

  it.each([' b', '**b** c'])('End starts from inside the text after it: %s', (after) => {
    const editor = renderEditor([chip('a'), text(after)])
    place(editor, 0)
    expect(press(editor, 'End')).toBe(true)
    const [node, offset] = caretAt()
    expect(node).toBeInstanceOf(Text)
    expect([getCursorOffset(editor), offset]).toEqual([2, 0])
  })
})

describe('deleting a chip', () => {
  const prompt = [
    text('from '),
    chip('Ann'),
    text(' and '),
    chip('Copywriter'),
    text(', tag **it**'),
  ]
  const [ann, copywriter] = [1, 3]

  it.each([
    ['Backspace', 'after', 'text', prompt, copywriter, 14],
    ['Delete', 'before', 'text', prompt, copywriter, 14],
    ['Backspace', 'after', 'the first of two chips', prompt, ann, 5],
    ['Backspace', 'after', 'a line break', [text('one\n'), chip('Ann'), text(' two')], 1, 4],
    ['Backspace', 'after', 'another chip', [chip('a'), chip('Ann'), text(' b')], 1, 2],
    ['Backspace', 'after', 'nothing', [chip('Ann'), text(' some text')], 0, 0],
  ])('%s with the caret %s it leaves the caret there: %s', (key, side, _, value, index, offset) => {
    const editor = renderEditor(value)
    const chips = value.slice(0, index).filter((s) => s.type === 'chip').length
    const node = editor.querySelectorAll('[data-chip-trigger]')[chips]
    const at = [...editor.childNodes].indexOf(node as ChildNode)
    place(editor, side === 'after' ? at + 1 : at)
    press(editor, key)
    expect(editor.querySelectorAll('[data-chip-trigger]')).toHaveLength(
      value.filter((s) => s.type === 'chip').length - 1,
    )
    expect(getCursorOffset(editor)).toBe(offset)
  })

  it.each(['Backspace', 'Delete'])('%s does not search for the chip next to it', (key) => {
    const onSearch = vi.fn(() => [])
    const value = [chip('Ann'), chip('Bob')]
    render(
      <PromptArea value={value} onChange={vi.fn()} triggers={[mentionTrigger({ onSearch })]} />,
    )
    const editor = screen.getByRole<HTMLDivElement>('textbox')
    editor.focus()
    place(editor, key === 'Backspace' ? 2 : 1)
    press(editor, key)
    expect(editor).toHaveTextContent('@Ann')
    expect(onSearch).not.toHaveBeenCalled()
  })

  it('puts the caret after the chip again on undo', () => {
    const editor = renderEditor(prompt)
    const node = editor.querySelectorAll('[data-chip-trigger]')[1]
    place(node.nextSibling!, 0)
    press(editor, 'Backspace')
    press(editor, 'z', undoKey)
    expect(getCursorOffset(editor)).toBe('from @Ann and @Copywriter'.length)
  })
})
