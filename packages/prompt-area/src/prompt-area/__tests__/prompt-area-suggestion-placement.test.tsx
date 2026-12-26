import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { setCursorAtOffset } from '../cursor-helpers'
import { PromptArea } from '../prompt-area'
import { chip, text } from '../segment-helpers'
import { mentionTrigger } from '../trigger-presets'
import type { Segment } from '../types'

const triggers = [
  mentionTrigger({
    reopenOnChipClick: true,
    onSearch: () => [{ value: 'anna', label: 'Anna' }],
  }),
]

// jsdom has no layout. Like in a browser, a node outside the page measures as zeros.
let top = 300
const measure = vi.fn((node: Node) =>
  node.isConnected ? new DOMRect(200, top, 40, 20) : new DOMRect(),
)

let setValue: (value: Segment[]) => void

function setup(initial: Segment[]) {
  function Host() {
    const [value, set] = useState(initial)
    setValue = set
    return (
      <div data-testid="page">
        <div data-testid="log" />
        <PromptArea value={value} onChange={set} triggers={triggers} />
      </div>
    )
  }
  render(<Host />)
  return screen.getByRole('textbox') as HTMLDivElement
}

const listTop = () => screen.getByRole('listbox').style.top

beforeEach(() => {
  top = 300
  Element.prototype.scrollIntoView = vi.fn()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return measure(this)
  })
  Range.prototype.getBoundingClientRect = function () {
    return measure(this.startContainer)
  }
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect')
})

describe('placement of the suggestion list', () => {
  function typeTrigger() {
    const editor = setup([text('hi @')])
    act(() => {
      editor.focus()
      setCursorAtOffset(editor, 4)
      fireEvent.input(editor)
    })
    return editor
  }

  it('follows the trigger when something around the editor scrolls', () => {
    typeTrigger()
    const before = listTop()
    top = 250
    fireEvent.scroll(screen.getByTestId('page'))
    expect(parseInt(before) - parseInt(listTop())).toBe(50)
  })

  it.each([
    ['above', 40, 200],
    ['below', 900, 380],
  ])('stays at the edge when the trigger is scrolled out %s the editor', (_, y, edge) => {
    const editor = typeTrigger()
    editor.getBoundingClientRect = () => new DOMRect(100, 200, 400, 200)
    top = edge
    fireEvent.scroll(editor)
    const atEdge = listTop()
    top = y
    fireEvent.scroll(editor)
    expect(listTop()).toBe(atEdge)
    top = 300
    fireEvent.scroll(editor)
    expect(listTop()).not.toBe(atEdge)
  })

  it('measures nothing when the list or an unrelated element scrolls', () => {
    typeTrigger()
    measure.mockClear()
    fireEvent.scroll(screen.getByRole('listbox'))
    fireEvent.scroll(screen.getByTestId('log'))
    expect(measure).not.toHaveBeenCalled()
  })

  it('stays in place when a new value has replaced the clicked chip', () => {
    const anna = chip({ trigger: '@', value: 'anna', displayText: 'Anna' })
    const editor = setup([text('hi '), anna])
    const node = editor.querySelector('[data-chip-trigger]')!
    fireEvent.click(node)
    const before = listTop()
    act(() => setValue([text('hello '), anna]))
    expect(node.isConnected).toBe(false)
    fireEvent.scroll(screen.getByTestId('page'))
    expect(listTop()).toBe(before)
  })

  it('closes on undo, which can remove the trigger', () => {
    const editor = setup([text('hi')])
    act(() => {
      editor.focus()
      setCursorAtOffset(editor, 2)
      fireEvent.paste(editor, {
        clipboardData: {
          getData: (t: string) => (t === 'text/plain' ? ' @' : ''),
          items: [],
          files: [],
        },
      })
    })
    expect(screen.queryByRole('listbox')).not.toBeNull()
    fireEvent.keyDown(editor, { key: 'z', ctrlKey: true })
    expect(editor.textContent).toBe('hi')
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
