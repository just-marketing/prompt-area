import { describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { PromptArea } from '../prompt-area'
import { PromptQuestion, usePromptQuestion } from '../prompt-question'
import { text } from '../segment-helpers'
import type { Segment } from '../types'
import { usePromptAreaState, type PromptAreaState } from '../use-prompt-area-state'

const options = [
  { value: 'pg', label: 'Postgres', description: 'Recommended' },
  { value: 'lite', label: 'SQLite' },
]

function setup(initialValue: Segment[] = [], withOptions = true) {
  const onAnswer = vi.fn()
  const onSubmit = vi.fn()
  function Host() {
    const { bind } = usePromptAreaState({ initialValue })
    const { onKeyDown, ...card } = usePromptQuestion(bind, {
      options: withOptions ? options : undefined,
      onAnswer,
    })
    return (
      <>
        {withOptions && <PromptQuestion {...card} question="Which database?" />}
        <PromptArea
          {...bind}
          onKeyDown={onKeyDown}
          onSubmit={onSubmit}
          submitOnEnter
          aria-describedby={card.id}
        />
      </>
    )
  }
  render(<Host />)
  const editor = screen.getByRole('textbox')
  const press = (key: string, init = {}) => fireEvent.keyDown(editor, { key, ...init })
  return { onAnswer, onSubmit, press, editor }
}

describe('PromptQuestion', () => {
  it('names the group and describes the input', () => {
    const { editor } = setup()
    expect(screen.getByRole('group', { name: 'Which database?' })).toBeInTheDocument()
    expect(editor).toHaveAccessibleDescription('Which database?')
  })

  it('answers with a number key or a click', () => {
    const { press, onAnswer, editor } = setup()
    press('2')
    press('3')
    press('0')
    press('1', { ctrlKey: true })
    press('ArrowDown', { shiftKey: true })
    press('Enter')
    press('1', { repeat: true })
    expect(onAnswer.mock.calls).toEqual([[options[1]]])
    fireEvent.click(screen.getByRole('button', { name: /Postgres/ }))
    expect(onAnswer).toHaveBeenLastCalledWith(options[0])
    expect(editor).toHaveFocus()
  })

  it('answers with the arrow keys and Enter, and not with Enter alone', () => {
    const { press, onAnswer, onSubmit } = setup()
    press('Enter')
    expect(onAnswer).not.toHaveBeenCalled()
    onSubmit.mockClear()
    press('ArrowDown')
    press('ArrowDown')
    press('ArrowDown')
    press('ArrowUp')
    press('ArrowDown')
    press('Enter')
    expect(onAnswer.mock.calls).toEqual([[options[1]]])
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('leaves the keys alone when there is text or no question', () => {
    const typed = setup([text('own answer')])
    expect(typed.press('1')).toBe(true)
    typed.press('Enter')
    expect(typed.onAnswer).not.toHaveBeenCalled()
    expect(typed.onSubmit).toHaveBeenCalledOnce()
  })

  it('does nothing without options', () => {
    const none = setup([], false)
    expect(none.press('1')).toBe(true)
    expect(none.press('ArrowDown')).toBe(true)
    expect(none.onAnswer).not.toHaveBeenCalled()
  })

  it('answers with digits typed with Shift, as on a French keyboard', () => {
    const { press, onAnswer } = setup()
    press('1', { shiftKey: true })
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(options[0])
  })

  it('starts the next question with nothing selected', () => {
    type Answer = { value: 'yes' | 'no'; label: string; score: number }
    const yesNo: Answer[] = [
      { value: 'yes', label: 'Yes', score: 1 },
      { value: 'no', label: 'No', score: 0 },
    ]
    const onAnswer = vi.fn<(option: Answer) => void>()
    let state!: PromptAreaState
    function Host() {
      const [isAsking, setIsAsking] = useState(true)
      const current = usePromptAreaState()
      const { onKeyDown, ...card } = usePromptQuestion(current.bind, {
        options: isAsking ? yesNo : undefined,
        onAnswer,
      })
      useEffect(() => {
        state = current
      })
      return (
        <>
          <button onClick={() => setIsAsking(!isAsking)}>Toggle</button>
          {isAsking && <PromptQuestion {...card} question="Continue?" />}
          <PromptArea {...current.bind} onKeyDown={onKeyDown} />
        </>
      )
    }
    render(<Host />)
    const press = (key: string) => fireEvent.keyDown(screen.getByRole('textbox'), { key })

    // Withdrawn after an arrow key.
    press('ArrowDown')
    fireEvent.click(screen.getByText('Toggle'))
    fireEvent.click(screen.getByText('Toggle'))
    press('Enter')
    expect(onAnswer).not.toHaveBeenCalled()

    // Answered in the person's own words after an arrow key.
    press('ArrowDown')
    act(() => state.bind.ref.current?.setText('Maybe'))
    act(() => state.clear())
    press('Enter')
    expect(onAnswer).not.toHaveBeenCalled()
    press('2')
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(yesNo[1])
  })

  it('can be skipped with the X button or Escape when the app allows it', () => {
    const onSkip = vi.fn()
    const onEscape = vi.fn()
    let state!: PromptAreaState
    function Host({ canSkip }: { canSkip: boolean }) {
      const current = usePromptAreaState()
      const { onKeyDown, ...card } = usePromptQuestion(current.bind, {
        options,
        onAnswer: vi.fn(),
        onSkip: canSkip ? onSkip : undefined,
      })
      useEffect(() => {
        state = current
      })
      return (
        <>
          <PromptQuestion {...card} question="Which database?" />
          <PromptArea {...current.bind} onKeyDown={onKeyDown} onEscape={onEscape} />
        </>
      )
    }
    const { rerender } = render(<Host canSkip={false} />)
    const editor = screen.getByRole('textbox')
    const escape = (repeat = false) => fireEvent.keyDown(editor, { key: 'Escape', repeat })
    expect(screen.queryByRole('button', { name: 'Skip question' })).toBeNull()
    escape()
    expect(onSkip).not.toHaveBeenCalled()
    expect(onEscape).toHaveBeenCalledOnce()

    rerender(<Host canSkip />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip question' }))
    expect(onSkip).toHaveBeenCalledOnce()
    expect(editor).toHaveFocus()
    escape()
    escape(true)
    expect(onSkip).toHaveBeenCalledTimes(2)
    // Skipping must not also stop the answer or close a dialog.
    expect(onEscape).toHaveBeenCalledOnce()

    act(() => state.bind.ref.current?.setText('Maybe'))
    escape()
    expect(onSkip).toHaveBeenCalledTimes(2)
    expect(onEscape).toHaveBeenCalledTimes(2)
  })
})
