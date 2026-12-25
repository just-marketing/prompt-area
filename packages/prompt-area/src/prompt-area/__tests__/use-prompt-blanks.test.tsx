import { describe, it, expect } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { PromptArea } from '../prompt-area'
import { chip, text } from '../segment-helpers'
import type { Segment } from '../types'
import { usePromptAreaState, type PromptAreaState } from '../use-prompt-area-state'
import { usePromptBlanks, type PromptBlanks } from '../use-prompt-blanks'

let state: PromptAreaState
let blanks: PromptBlanks

function Host({ initialValue }: { initialValue?: Segment[] }) {
  const current = usePromptAreaState({ initialValue })
  const currentBlanks = usePromptBlanks(current.bind)
  useEffect(() => {
    state = current
    blanks = currentBlanks
  })
  return <PromptArea {...current.bind} onKeyDown={currentBlanks.onKeyDown} />
}

/** Presses Tab and says whether the editor kept the focus. */
const tab = (shiftKey = false) =>
  !fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab', shiftKey })
const selected = () => {
  const { start, end } = state.bind.ref.current?.getSelection() ?? { start: 0, end: 0 }
  return state.plainText.slice(start, end)
}

describe('usePromptBlanks', () => {
  it('selects the first blank of a template, then goes on with Tab', () => {
    render(<Host />)
    act(() => blanks.setTemplate('A {{tone}} email to {{ full name }}.'))
    expect(blanks.names).toEqual(['tone', 'full name'])
    expect(selected()).toBe('{{tone}}')
    expect(tab()).toBe(true)
    expect(selected()).toBe('{{ full name }}')
    // Tab leaves the editor after the last blank.
    expect(tab()).toBe(false)
    expect(tab(true)).toBe(true)
    expect(selected()).toBe('{{tone}}')
    expect(tab(true)).toBe(false)
  })

  it('selects the first blank again when the same template is set twice', () => {
    render(<Host />)
    act(() => blanks.setTemplate('{{a}} {{b}}'))
    tab()
    act(() => blanks.setTemplate('{{a}} {{b}}'))
    expect(selected()).toBe('{{a}}')
  })

  it('goes back to a skipped blank before sending', () => {
    render(<Host initialValue={[text('{{a}} and more')]} />)
    act(() => state.bind.ref.current?.setCursorToEnd())
    expect(blanks.selectNext()).toBe(true)
    expect(selected()).toBe('{{a}}')
    act(() => state.bind.onChange([text('done')]))
    expect(blanks.names).toEqual([])
    expect(blanks.selectNext()).toBe(false)
  })

  it('counts chips when it looks for blanks', () => {
    const ada = chip({ trigger: '@', value: 'u', displayText: 'Ada' })
    render(<Host initialValue={[ada, text(' {{'), text('a}} {b} {{}}')]} />)
    expect(blanks.names).toEqual(['a'])
    act(() => void blanks.selectNext())
    expect(selected()).toBe('{{a}}')
  })

  it('selects a blank that is clicked', async () => {
    render(<Host initialValue={[text('to {{name}}')]} />)
    act(() => state.bind.ref.current?.setCursorPosition(6))
    fireEvent.click(screen.getByRole('textbox'))
    await waitFor(() => expect(selected()).toBe('{{name}}'))
  })
})
