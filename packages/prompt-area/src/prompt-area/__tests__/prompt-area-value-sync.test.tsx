import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { PromptArea } from '../prompt-area'
import type { Segment, TriggerConfig } from '../types'
import { getCursorOffset, setCursorAtOffset } from '../cursor-helpers'
import { placeCursorAtEnd } from './test-helpers'

// ---------------------------------------------------------------------------
// The value -> DOM sync, through real React renders: an older value must never
// be drawn over newer typing, genuinely external values must be, and content
// that is already in the DOM must not be drawn twice.
// ---------------------------------------------------------------------------

const text = (value: string): Segment => ({ type: 'text', text: value })

const searchTrigger = (): TriggerConfig => ({
  char: '@',
  position: 'any',
  mode: 'dropdown',
  onSearch: () => [],
})

/** Counts full redraws: only renderSegmentsToDOM empties the editor. */
function countRedraws(editor: HTMLElement): () => number {
  let redraws = 0
  const removeChild = editor.removeChild.bind(editor)
  editor.removeChild = <T extends Node>(child: T): T => {
    const removed = removeChild(child)
    if (editor.childNodes.length === 0) redraws++
    return removed
  }
  return () => redraws
}

/** Types natively at the end of the editor, without wrapping the event in act. */
function typeAtEnd(editor: HTMLElement, typed: string) {
  editor.append(document.createTextNode(typed))
  editor.normalize()
  placeCursorAtEnd(editor)
  editor.dispatchEvent(new InputEvent('input', { bubbles: true }))
}

function clipboard(data: Record<string, string> = {}) {
  return {
    clipboardData: {
      files: [],
      items: [],
      getData: (type: string) => data[type] ?? '',
      setData: () => {},
    },
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('a re-render between two inputs', () => {
  // The window in which passive effects of the committed re-render are still
  // pending only exists outside act(), which flushes them.
  async function outsideAct(run: () => Promise<void>) {
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    const previous = env.IS_REACT_ACT_ENVIRONMENT
    env.IS_REACT_ACT_ENVIRONMENT = false
    try {
      await run()
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = previous
    }
  }

  it.each([
    ['no triggers prop', () => undefined],
    ['inline triggers', () => [searchTrigger()]],
  ])('does not draw the previous value over newer typing (%s)', async (_name, triggers) => {
    let rerender = () => {}
    // Runs inside the commit of the extra re-render, before its passive
    // effects: exactly where a fast keystroke can land.
    let onCommit: (() => void) | null = null
    function App() {
      const [value, setValue] = useState<Segment[]>([text('one')])
      const [tick, setTick] = useState(0)
      rerender = () => setTick((t) => t + 1)
      return (
        <div
          data-tick={tick}
          ref={() => {
            onCommit?.()
          }}>
          <PromptArea value={value} onChange={(next) => setValue(next)} triggers={triggers()} />
        </div>
      )
    }
    render(<App />)
    const editor = screen.getByRole('textbox')
    const redraws = countRedraws(editor)

    await outsideAct(async () => {
      onCommit = () => {
        onCommit = null
        queueMicrotask(() => typeAtEnd(editor, '!'))
      }
      rerender()
      await vi.waitFor(() => expect(editor.textContent).toBe('one!'))
      await new Promise((resolve) => setTimeout(resolve, 20))
    })

    expect(editor.textContent).toBe('one!')
    expect(redraws()).toBe(0)
  })

  it('leaves the editor alone when only its own state changes', () => {
    let calls = 0
    const onChange = () => calls++
    const value = [text('one')]
    render(<PromptArea value={value} onChange={onChange} autoGrow />)
    const editor = screen.getByRole('textbox')
    // The parent has not answered yet, so the prop still holds the old value.
    act(() => typeAtEnd(editor, '!'))
    act(() => void fireEvent.focus(editor))
    expect(calls).toBe(1)
    expect(editor.textContent).toBe('one!')
  })
})

describe('external values', () => {
  function renderControlled(decide: (next: Segment[], current: Segment[]) => Segment[]) {
    const api: { set: (value: Segment[]) => void } = { set: () => {} }
    function App() {
      const [value, setValue] = useState<Segment[]>([text('abc')])
      useEffect(() => {
        api.set = setValue
      }, [])
      return <PromptArea value={value} onChange={(next) => setValue(decide(next, value))} />
    }
    render(<App />)
    return { api, editor: screen.getByRole('textbox') }
  }

  it('draws the old value when the parent rejects a change', () => {
    const { editor } = renderControlled((_next, current) => [...current])
    act(() => typeAtEnd(editor, 'd'))
    expect(editor.textContent).toBe('abc')
  })

  it('draws what the parent transformed the change into', () => {
    const { editor } = renderControlled((next) =>
      next.map((seg) => (seg.type === 'text' ? text(seg.text.toUpperCase()) : seg)),
    )
    act(() => typeAtEnd(editor, 'd'))
    expect(editor.textContent).toBe('ABCD')
  })

  it('draws a reset to an earlier value, by reference', () => {
    const { api, editor } = renderControlled((next) => next)
    const earlier = [text('earlier')]
    act(() => api.set(earlier))
    act(() => typeAtEnd(editor, ' typed'))
    expect(editor.textContent).toBe('earlier typed')
    act(() => api.set(earlier))
    expect(editor.textContent).toBe('earlier')
  })

  it('normalizes the same external value every time it is passed', () => {
    const { api, editor } = renderControlled((next) => next)
    for (let i = 0; i < 3; i++) {
      act(() => api.set([text('- item')]))
      expect(editor.textContent).toBe('• item')
    }
  })

  it('asks for list-prefix normalization once when the parent declines it', () => {
    let asked = 0
    function App() {
      const [, setTick] = useState(0)
      return (
        <PromptArea
          value={[text('- item')]}
          onChange={() => {
            asked++
            setTick((t) => t + 1)
          }}
        />
      )
    }
    render(<App />)
    expect(asked).toBe(1)
    expect(screen.getByRole('textbox').textContent).toBe('- item')
  })

  it('draws the value as given when the parent ignores the normalization', () => {
    const onChange = vi.fn()
    const { rerender } = render(<PromptArea value={[text('abc')]} onChange={onChange} />)
    rerender(<PromptArea value={[text('- item')]} onChange={onChange} />)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('textbox').textContent).toBe('- item')
  })

  it('formats the text when markdown is turned on and the parent ignores the conversion', () => {
    const value = [text('- **item**')]
    const onChange = vi.fn()
    const { rerender } = render(<PromptArea value={value} onChange={onChange} markdown={false} />)
    const editor = screen.getByRole('textbox')
    expect(editor.querySelector('[data-md]')).toBeNull()
    rerender(<PromptArea value={value} onChange={onChange} markdown />)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(editor.textContent).toBe('- **item**')
    expect(editor.querySelector('[data-md]')).not.toBeNull()
  })
})

describe('chip data', () => {
  const chip = (data?: unknown): Segment => ({
    type: 'chip',
    trigger: '@',
    value: 'u1',
    displayText: 'Ann',
    ...(data === undefined ? {} : { data }),
  })

  it('is updated in place when nothing else about the value changed', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <PromptArea value={[text('hi '), chip({ role: 'old' })]} onChange={onChange} />,
    )
    const editor = screen.getByRole('textbox')
    const node = editor.querySelector('[data-chip-trigger]')
    const redraws = countRedraws(editor)

    rerender(<PromptArea value={[text('hi '), chip({ role: 'new' })]} onChange={onChange} />)
    expect(editor.querySelector('[data-chip-trigger]')).toBe(node)
    act(() => typeAtEnd(editor, ' x'))
    expect(onChange).toHaveBeenLastCalledWith([text('hi '), chip({ role: 'new' }), text(' x')])

    rerender(<PromptArea value={[text('hi '), chip(), text(' x')]} onChange={onChange} />)
    act(() => typeAtEnd(editor, 'y'))
    expect(onChange).toHaveBeenLastCalledWith([text('hi '), chip(), text(' xy')])
    expect(redraws()).toBe(0)
  })
})

describe('chip data round trip', () => {
  it('goes back to an earlier payload without typing in between', () => {
    const chip = (role: string): Segment => ({
      type: 'chip',
      trigger: '@',
      value: 'u1',
      displayText: 'Ann',
      data: { role },
    })
    const onChange = vi.fn()
    const { rerender } = render(<PromptArea value={[chip('a')]} onChange={onChange} />)
    rerender(<PromptArea value={[chip('b')]} onChange={onChange} />)
    rerender(<PromptArea value={[chip('a')]} onChange={onChange} />)
    act(() => typeAtEnd(screen.getByRole('textbox'), ' x'))
    expect(onChange).toHaveBeenLastCalledWith([chip('a'), text(' x')])
  })
})

describe('paste and cut', () => {
  function renderEditor(initial: Segment[]) {
    const onChange = vi.fn()
    let current = initial
    function App() {
      const [value, setValue] = useState(initial)
      return (
        <PromptArea
          value={value}
          onChange={(next) => {
            onChange(next)
            current = next
            setValue(next)
          }}
        />
      )
    }
    render(<App />)
    const editor = screen.getByRole('textbox')
    return { editor, onChange, redraws: countRedraws(editor), current: () => current }
  }

  /** What a fresh editor draws for `value`. */
  function freshHTML(value: Segment[]): string {
    const { container, unmount } = render(<PromptArea value={value} onChange={() => {}} />)
    const html = container.querySelector('[role="textbox"]')?.innerHTML ?? ''
    unmount()
    return html
  }

  function selectFirstChars(node: Node, count: number) {
    const range = document.createRange()
    range.setStart(node, 0)
    range.setEnd(node, count)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }

  it('a paste is drawn once, and ends up as a fresh render would', () => {
    const { editor, onChange, redraws, current } = renderEditor([text('start\n')])
    placeCursorAtEnd(editor)
    fireEvent.paste(
      editor,
      clipboard({ 'text/plain': '• a **bold** line\nsee https://example.com now\n' }),
    )
    expect(redraws()).toBe(0)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(editor.querySelectorAll('[data-md], [data-url]')).toHaveLength(3)
    expect(editor.innerHTML).toBe(freshHTML(current()))
  })

  it('a cut is drawn once, and ends up as a fresh render would', () => {
    const { editor, redraws, current } = renderEditor([text('cut me\n**keep** this\n')])
    selectFirstChars(editor.childNodes[0], 4)
    fireEvent.cut(editor, clipboard())
    expect(redraws()).toBe(0)
    expect(editor.textContent).toBe('me**keep** this')
    expect(editor.innerHTML).toBe(freshHTML(current()))
  })

  it('keeps the caret after pasted text in the middle of a line', () => {
    const { editor } = renderEditor([text('ab cd')])
    setCursorAtOffset(editor, 3)
    fireEvent.paste(editor, clipboard({ 'text/plain': '**x** ' }))
    expect(editor.textContent).toBe('ab **x** cd')
    expect(getCursorOffset(editor)).toBe(9)
  })

  it('keeps the caret where text was cut from a formatted line', () => {
    const { editor } = renderEditor([text('ab cut **x** cd')])
    const range = document.createRange()
    range.setStart(editor.childNodes[0], 3)
    range.setEnd(editor.childNodes[0], 7)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    fireEvent.cut(editor, clipboard())
    expect(editor.textContent).toBe('ab **x** cd')
    expect(getCursorOffset(editor)).toBe(3)
  })

  it('still normalizes a list prefix that a cut exposes', () => {
    const { editor } = renderEditor([text('x- item')])
    selectFirstChars(editor.childNodes[0], 1)
    fireEvent.cut(editor, clipboard())
    expect(editor.textContent).toBe('• item')
    expect(editor.querySelector('.prompt-area-list-bullet')).not.toBeNull()
  })
})
