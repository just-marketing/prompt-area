import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { PromptArea } from '../prompt-area'
import { segmentsToPlainText } from '../prompt-area-engine'
import type { Segment } from '../types'
import { undoKey, redoKey, press, pause, hasChip } from './test-helpers'

const DRAFT = 'check #file:"a.txt"'
const chip: Segment = { type: 'chip', trigger: '#', displayText: 'file:"a.txt"', value: 'a.txt' }
const parsed: Segment[] = [{ type: 'text', text: 'check ' }, chip]

function Host({ onValue }: { onValue: (s: Segment[]) => void }) {
  const [value, setValue] = useState<Segment[]>([])
  const shown = segmentsToPlainText(value) === DRAFT ? parsed : value
  return (
    <PromptArea
      value={shown}
      markdown={false}
      onChange={(s) => {
        onValue(s)
        setValue(s)
      }}
    />
  )
}

function setup(side: 'after' | 'before') {
  const values: Segment[][] = []
  render(<Host onValue={(s) => values.push(s)} />)
  const editor = screen.getByRole('textbox') as HTMLDivElement
  act(() => {
    editor.textContent = DRAFT
    fireEvent.input(editor)
  })
  const chipEl = editor.querySelector('[data-chip-trigger]')!
  expect(chipEl).not.toBeNull()
  const range = document.createRange()
  if (side === 'after') range.setStartAfter(chipEl)
  else range.setStartBefore(chipEl)
  range.collapse(true)
  const sel = window.getSelection()!
  sel.removeAllRanges()
  sel.addRange(range)
  return { editor, values }
}

describe('undo after removing a chip beside the caret', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const cases = [
    { removal: 'Backspace', side: 'after' },
    { removal: 'Delete', side: 'before' },
  ] as const

  for (const { removal, side } of cases) {
    for (const paused of [true, false]) {
      it(`${removal} with caret ${side} the chip restores it on undo and removes it on redo (${paused ? 'after' : 'within'} the typing pause)`, () => {
        const { editor } = setup(side)
        if (paused) pause()

        press(editor, removal)
        expect(hasChip(editor)).toBe(false)
        expect(editor.textContent).toBe('check ')

        press(editor, 'z', undoKey)
        expect(hasChip(editor)).toBe(true)
        expect(editor.textContent).toBe(DRAFT)

        press(editor, 'z', redoKey)
        expect(hasChip(editor)).toBe(false)
        expect(editor.textContent).toBe('check ')

        // The earlier typing is still its own undo step beneath the chip removal.
        press(editor, 'z', undoKey)
        press(editor, 'z', undoKey)
        expect(editor.textContent).toBe('')
      })
    }
  }
})

describe('undo after deleting a selection that spans a chip', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('restores the draft in one step when deleted inside the typing pause', () => {
    const { editor } = setup('after')
    press(editor, 'ArrowLeft', { shiftKey: true })
    const range = window.getSelection()!.getRangeAt(0)
    range.setStart(editor.firstChild!, 0)
    press(editor, 'Backspace')
    expect(editor.textContent).toBe('')

    press(editor, 'z', undoKey)
    expect(editor.textContent).toBe(DRAFT)
    expect(hasChip(editor)).toBe(true)
  })
})
