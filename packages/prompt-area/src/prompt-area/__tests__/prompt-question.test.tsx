import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PromptArea } from '../prompt-area'
import { PromptQuestion, usePromptQuestion } from '../prompt-question'
import { text } from '../segment-helpers'
import type { Segment } from '../types'
import { usePromptAreaState } from '../use-prompt-area-state'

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
})
