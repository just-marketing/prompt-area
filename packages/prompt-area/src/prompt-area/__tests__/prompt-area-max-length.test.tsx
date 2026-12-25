import { describe, it, expect, vi } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { PromptArea } from '../prompt-area'
import { truncateSegmentsToLength, segmentsToPlainText } from '../prompt-area-engine'
import { getCursorOffset } from '../cursor-helpers'
import { placeCursor, placeCursorAtEnd } from './test-helpers'
import type { Segment } from '../types'

const chip = (trigger: string, displayText: string): Segment => ({
  type: 'chip',
  trigger,
  value: displayText,
  displayText,
})

describe('truncateSegmentsToLength', () => {
  it('returns segments unchanged when under the limit', () => {
    const segs: Segment[] = [{ type: 'text', text: 'hello' }]
    expect(truncateSegmentsToLength(segs, 10)).toEqual(segs)
  })

  it('keeps text that lands exactly on the limit', () => {
    const segs: Segment[] = [{ type: 'text', text: 'hello' }]
    expect(truncateSegmentsToLength(segs, 5)).toEqual(segs)
  })

  it('slices a text segment that crosses the limit', () => {
    const segs: Segment[] = [{ type: 'text', text: 'hello world' }]
    expect(truncateSegmentsToLength(segs, 5)).toEqual([{ type: 'text', text: 'hello' }])
  })

  it('counts a chip as trigger + displayText and slices the following text', () => {
    // '@bob' = 4 chars; cap 6 keeps the chip + 2 chars of the next text
    const segs: Segment[] = [chip('@', 'bob'), { type: 'text', text: ' hello' }]
    expect(truncateSegmentsToLength(segs, 6)).toEqual([
      chip('@', 'bob'),
      { type: 'text', text: ' h' },
    ])
  })

  it('drops a chip that would cross the limit (cannot be partial)', () => {
    // 'hi ' = 3 fits; '@alice' = 6 would cross cap 5 -> dropped
    const segs: Segment[] = [{ type: 'text', text: 'hi ' }, chip('@', 'alice')]
    expect(truncateSegmentsToLength(segs, 5)).toEqual([{ type: 'text', text: 'hi ' }])
  })

  it('returns empty for a non-positive limit', () => {
    expect(truncateSegmentsToLength([{ type: 'text', text: 'x' }], 0)).toEqual([])
  })

  it('does not split a surrogate pair at the cap boundary', () => {
    // 😀 is one code point but two UTF-16 code units; a cap that lands mid-emoji
    // drops the whole pair instead of emitting a lone surrogate.
    const segs: Segment[] = [{ type: 'text', text: 'ab😀c' }]
    expect(truncateSegmentsToLength(segs, 3)).toEqual([{ type: 'text', text: 'ab' }])
  })
})

describe('PromptArea maxLength prop', () => {
  function renderWithCap(maxLength: number, initial: Segment[] = []) {
    const onChangeSpy = vi.fn()
    function Wrap() {
      const [value, setValue] = useState(initial)
      return (
        <PromptArea
          value={value}
          maxLength={maxLength}
          onChange={(s) => {
            onChangeSpy(s)
            setValue(s)
          }}
        />
      )
    }
    render(<Wrap />)
    return { editor: screen.getByRole('textbox') as HTMLDivElement, onChangeSpy }
  }

  it('truncates typed input past the cap (editor + onChange)', () => {
    const { editor, onChangeSpy } = renderWithCap(5)
    act(() => {
      editor.textContent = 'hello world'
      fireEvent.input(editor)
    })
    const last = onChangeSpy.mock.calls.at(-1)?.[0] as Segment[]
    expect(segmentsToPlainText(last)).toBe('hello')
    expect(editor.textContent).toBe('hello')
  })

  it('leaves input at or under the cap untouched', () => {
    const { editor, onChangeSpy } = renderWithCap(20)
    act(() => {
      editor.textContent = 'short text'
      fireEvent.input(editor)
    })
    const last = onChangeSpy.mock.calls.at(-1)?.[0] as Segment[]
    expect(segmentsToPlainText(last)).toBe('short text')
    expect(editor.textContent).toBe('short text')
  })

  it('keeps the caret where the edit happened when truncating past the cap', () => {
    const { editor } = renderWithCap(5)
    act(() => {
      editor.textContent = 'helloX' // one past the cap
      placeCursor(editor, 3) // caret mid-text, not at the end
      fireEvent.input(editor)
    })
    // Truncated back to 5; the caret stays at 3 (clamped to the cap) instead of
    // being forced to the end.
    expect(getCursorOffset(editor)).toBe(3)
  })

  it('never emits an over-cap value mid-composition, leaves the DOM alone, and enforces the cap when composition ends', () => {
    const { editor, onChangeSpy } = renderWithCap(4)

    fireEvent.compositionStart(editor)
    for (const text of ['a', 'abcd', 'abcdef', 'abcdefgh']) {
      act(() => {
        editor.textContent = text
        fireEvent.input(editor)
      })
      // The IME owns the DOM until compositionend.
      expect(editor.textContent).toBe(text)
    }
    fireEvent.compositionEnd(editor)

    const emitted = onChangeSpy.mock.calls.map(([s]) => segmentsToPlainText(s as Segment[]))
    expect(emitted.length).toBeGreaterThan(0)
    for (const text of emitted) expect(text.length).toBeLessThanOrEqual(4)
    expect(emitted.at(-1)).toBe('abcd')
    expect(editor.textContent).toBe('abcd')
  })

  it('does not re-render the DOM when the truncated value round-trips mid-composition', () => {
    const { editor } = renderWithCap(4)
    fireEvent.compositionStart(editor)
    const textNode = document.createTextNode('abcdef')
    act(() => {
      editor.textContent = ''
      editor.appendChild(textNode)
      fireEvent.input(editor)
    })
    // Consumer fed the truncated value back as `value`; the IME's node must survive.
    expect(editor.firstChild).toBe(textNode)
    expect(editor.textContent).toBe('abcdef')
    fireEvent.compositionEnd(editor)
    expect(editor.textContent).toBe('abcd')
  })

  for (const [how, finish] of [
    ['ends', (editor: HTMLElement) => fireEvent.compositionEnd(editor)],
    [
      'ends after the focus left',
      (editor: HTMLElement) => {
        fireEvent.blur(editor)
        fireEvent.compositionEnd(editor)
      },
    ],
  ] as const) {
    it(`never emits a value without a chip that is past the cap when a composition ${how}`, () => {
      const { editor, onChangeSpy } = renderWithCap(3, [
        { type: 'text', text: 'hi ' },
        chip('@', 'alice'),
        { type: 'text', text: ' ' },
      ])
      act(() => editor.focus())
      fireEvent.compositionStart(editor)
      for (const text of [' k', ' ka']) {
        act(() => {
          editor.lastChild!.textContent = text
          placeCursorAtEnd(editor)
          fireEvent.input(editor)
        })
      }
      act(() => finish(editor))

      const emitted = onChangeSpy.mock.calls.map(([s]) => segmentsToPlainText(s as Segment[]))
      expect(new Set(emitted)).toEqual(new Set(['hi @alice ']))
      expect(editor.textContent).toBe('hi @alice ')
    })
  }
})
