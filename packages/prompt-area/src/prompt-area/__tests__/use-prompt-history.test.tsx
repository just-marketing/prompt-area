import { describe, it, expect } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { PromptArea } from '../prompt-area'
import { usePromptAreaState, type PromptAreaState } from '../use-prompt-area-state'
import {
  usePromptHistory,
  type PromptHistory,
  type UsePromptHistoryOptions,
} from '../use-prompt-history'
import type { Segment } from '../types'
import { chip, text } from '../segment-helpers'
import { placeCursor, press, type } from './test-helpers'

const one = [text('one')]
const two = [text('two\nlines')]
const withChip = [
  text('ask '),
  chip({ trigger: '@', value: 'u1', displayText: 'Ada', data: { id: 1 } }),
]

function setup(initialEntries: Segment[][] = [one, two], options: UsePromptHistoryOptions = {}) {
  let state!: PromptAreaState
  let history!: PromptHistory
  function Host() {
    state = usePromptAreaState()
    history = usePromptHistory(state.bind, { initialEntries, ...options })
    return <PromptArea {...state.bind} onKeyDown={history.onKeyDown} />
  }
  render(<Host />)
  const editor = screen.getByRole('textbox')
  act(() => editor.focus())
  return {
    editor,
    text: () => state.plainText,
    value: () => state.bind.value,
    cursor: () => state.bind.ref.current?.getCursorPosition(),
    history: () => history,
  }
}

describe('usePromptHistory', () => {
  it('walks back with ArrowUp, stops at the oldest, and returns with ArrowDown', () => {
    const { editor, text, cursor } = setup()
    press(editor, 'ArrowUp')
    expect(text()).toBe('two\nlines')
    expect(cursor()).toBe('two\nlines'.length)
    press(editor, 'ArrowUp')
    expect(text()).toBe('one')
    press(editor, 'ArrowUp')
    expect(text()).toBe('one')
    press(editor, 'ArrowDown')
    expect(text()).toBe('two\nlines')
    press(editor, 'ArrowDown')
    expect(text()).toBe('')
    press(editor, 'ArrowDown')
    expect(text()).toBe('')
  })

  it('never replaces text that was typed', () => {
    const { editor, text } = setup()
    type(editor, 'draft')
    press(editor, 'ArrowUp')
    expect(text()).toBe('draft')
  })

  it('gives the arrows back once a recalled prompt is edited', () => {
    const { editor, text } = setup()
    press(editor, 'ArrowUp')
    type(editor, 'two changed')
    press(editor, 'ArrowUp')
    press(editor, 'ArrowDown')
    expect(text()).toBe('two changed')
  })

  it('gives the arrows back once the caret leaves the end', () => {
    const { editor, text } = setup()
    press(editor, 'ArrowUp')
    act(() => placeCursor(editor, 1))
    press(editor, 'ArrowUp')
    expect(text()).toBe('two\nlines')
  })

  it('restores chips with their data', () => {
    const { editor, value } = setup([withChip])
    press(editor, 'ArrowUp')
    expect(value()).toEqual(withChip)
  })

  it('leaves modified arrows alone', () => {
    const { editor, text } = setup()
    press(editor, 'ArrowUp', { shiftKey: true })
    press(editor, 'ArrowUp', { metaKey: true })
    expect(text()).toBe('')
  })

  it('does nothing without entries', () => {
    const { editor, text } = setup([])
    press(editor, 'ArrowUp')
    expect(text()).toBe('')
  })

  it('adds prompts, skipping empty ones and repeats, up to the limit', () => {
    const { history } = setup([], { maxEntries: 2 })
    for (const entry of [one, one, [text('  ')], two, withChip]) act(() => history().add(entry))
    expect(history().entries).toEqual([two, withChip])
    act(() => history().clear())
    expect(history().entries).toEqual([])
  })

  it('starts from the newest again after a recalled prompt is sent', () => {
    const { editor, text, history } = setup()
    press(editor, 'ArrowUp')
    press(editor, 'ArrowUp')
    act(() => history().add(one))
    type(editor, '')
    press(editor, 'ArrowUp')
    expect(text()).toBe('one')
    press(editor, 'ArrowUp')
    expect(text()).toBe('two\nlines')
  })
})
