import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, act, createEvent, fireEvent } from '@testing-library/react'
import { PromptArea } from '../prompt-area'
import { usePromptAreaState, type PromptAreaState } from '../use-prompt-area-state'
import {
  usePromptHistory,
  type PromptHistory,
  type UsePromptHistoryOptions,
} from '../use-prompt-history'
import type { Segment, TriggerConfig } from '../types'
import { chip, text } from '../segment-helpers'
import { mockEditorGeometry, placeCursor, press, restoreRangeRect, type } from './test-helpers'

const one = [text('one')]
const two = [text('two\nlines')]
const withChip = [
  text('ask '),
  chip({ trigger: '@', value: 'u1', displayText: 'Ada', data: { id: 1 } }),
]

function setup(
  initialEntries: Segment[][] = [one, two],
  options: UsePromptHistoryOptions = {},
  triggers?: TriggerConfig[],
) {
  let state!: PromptAreaState
  let history!: PromptHistory
  function Host() {
    state = usePromptAreaState()
    history = usePromptHistory(state.bind, { initialEntries, ...options })
    return <PromptArea {...state.bind} triggers={triggers} onKeyDown={history.onKeyDown} />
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
  afterEach(restoreRangeRect)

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

  it('leaves the arrows to an open suggestion list', async () => {
    // jsdom has no scrollIntoView, which the list calls for its selected row.
    Element.prototype.scrollIntoView ??= () => {}
    const mention: TriggerConfig = {
      char: '@',
      position: 'any',
      mode: 'dropdown',
      onSearch: () => [
        { value: 'a', label: 'Ada' },
        { value: 'b', label: 'Bob' },
      ],
    }
    const { editor, text: plain } = setup([one, [text('ask @')]], {}, [mention])
    mockEditorGeometry(editor, { caretTop: 0 })
    press(editor, 'ArrowUp')
    type(editor, 'ask @')
    expect(await screen.findByRole('listbox')).toBeInTheDocument()
    press(editor, 'ArrowUp')
    expect(plain()).toBe('ask @')
  })

  it('leaves the arrows to an input method that is composing', () => {
    const { editor, text } = setup()
    press(editor, 'ArrowUp', { isComposing: true })
    expect(text()).toBe('')
  })

  it('keeps the caret in place at the oldest prompt', () => {
    const { editor } = setup([one])
    press(editor, 'ArrowUp')
    const event = createEvent.keyDown(editor, { key: 'ArrowUp' })
    act(() => void fireEvent(editor, event))
    expect(event.defaultPrevented).toBe(true)
  })

  it('walks past prompts with lists, and does not add them twice', () => {
    const { editor, text: plain, value, history } = setup([one, [text('- a\n- b')]])
    press(editor, 'ArrowUp')
    const sent = value()
    act(() => history().add(sent))
    expect(history().entries).toHaveLength(2)
    type(editor, '')
    press(editor, 'ArrowUp')
    press(editor, 'ArrowUp')
    expect(plain()).toBe('one')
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

  it('keeps nothing with maxEntries 0', () => {
    const { history } = setup([one], { maxEntries: 0 })
    act(() => history().add(two))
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
