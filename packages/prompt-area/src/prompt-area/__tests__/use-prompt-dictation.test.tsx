import { useEffect } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { DictationEngine, DictationEvents } from '../browser-dictation'
import { DictationControls } from '../dictation-controls'
import { PromptArea } from '../prompt-area'
import { chip, text } from '../segment-helpers'
import type { Segment } from '../types'
import { usePromptAreaState, type PromptAreaState } from '../use-prompt-area-state'
import { usePromptDictation } from '../use-prompt-dictation'

let state: PromptAreaState

function Host(props: { engine?: DictationEngine; initialValue?: Segment[]; onError?: () => void }) {
  const current = usePromptAreaState({ initialValue: props.initialValue })
  const dictation = usePromptDictation(current.bind, {
    engine: props.engine,
    onError: props.onError,
    lang: 'en-US',
  })
  useEffect(() => {
    state = current
  })
  return (
    <>
      <PromptArea {...current.bind} />
      <DictationControls dictation={dictation} />
    </>
  )
}

function fakeEngine() {
  const controls = { stop: vi.fn(), cancel: vi.fn() }
  let events: DictationEvents
  const engine = vi.fn<DictationEngine>((e) => {
    events = e
    return controls
  })
  return {
    ...controls,
    engine,
    hear: (final: string, interim = '') => act(() => events.onText(final, interim)),
    end: (error?: string) => act(() => events.onEnd(error)),
  }
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const isListening = () => screen.queryByRole('timer') !== null

describe('usePromptDictation', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('types the words at the caret, with spaces around them', () => {
    const fake = fakeEngine()
    const ada = chip({ trigger: '@', value: 'u', displayText: 'Ada' })
    render(<Host engine={fake.engine} initialValue={[text('Ask '), ada, text('about it')]} />)
    act(() => state.bind.ref.current?.setCursorPosition(8))
    press('Dictate')
    expect(fake.engine.mock.calls[0][1]).toBe('en-US')
    fake.hear('', 'pleas')
    fake.hear('please', ' and')
    expect(state.plainText).toBe('Ask @Ada please and about it')
    expect(state.chips).toEqual([ada])
    expect(state.bind.ref.current?.getCursorPosition()).toBe('Ask @Ada please and'.length)

    press('Finish dictation')
    expect(fake.stop).toHaveBeenCalledOnce()
    fake.hear('please answer')
    fake.end()
    expect(state.plainText).toBe('Ask @Ada please answer about it')
    expect(isListening()).toBe(false)
  })

  it('is one step to undo, apart from what was typed before', () => {
    const fake = fakeEngine()
    render(<Host engine={fake.engine} initialValue={[text('typed')]} />)
    press('Dictate')
    fake.hear('', 'one')
    fake.hear('one two')
    fake.end()
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'z', code: 'KeyZ', ctrlKey: true })
    expect(state.plainText).toBe('typed')
  })

  it('cancel brings back the prompt from before', () => {
    const fake = fakeEngine()
    render(<Host engine={fake.engine} initialValue={[text('before')]} />)
    press('Dictate')
    fake.hear('words')
    press('Cancel dictation')
    expect(fake.cancel).toHaveBeenCalledOnce()
    expect(state.plainText).toBe('before')
    fake.hear('late')
    expect(state.plainText).toBe('before')
  })

  it('cancel puts the caret back where it was', () => {
    const fake = fakeEngine()
    render(<Host engine={fake.engine} initialValue={[text('one two three')]} />)
    act(() => state.bind.ref.current?.setCursorPosition(4))
    press('Dictate')
    fake.hear('some words')
    press('Cancel dictation')
    expect(state.plainText).toBe('one two three')
    expect(state.bind.ref.current?.getCursorPosition()).toBe(4)
  })

  it('ends when the prompt is edited or sent, and keeps what is there', () => {
    const fake = fakeEngine()
    render(<Host engine={fake.engine} />)
    press('Dictate')
    fake.hear('words')
    act(() => state.clear())
    expect(fake.cancel).toHaveBeenCalledOnce()
    expect(isListening()).toBe(false)
    fake.hear('words again')
    expect(state.plainText).toBe('')
  })

  it('reports an error and stops listening', () => {
    const fake = fakeEngine()
    const onError = vi.fn()
    render(<Host engine={fake.engine} onError={onError} />)
    press('Dictate')
    fake.end('not-allowed')
    expect(onError.mock.calls).toEqual([['not-allowed']])
    expect(isListening()).toBe(false)
  })

  it('stops the engine when it leaves the page', () => {
    const fake = fakeEngine()
    const { unmount } = render(<Host engine={fake.engine} />)
    press('Dictate')
    unmount()
    expect(fake.cancel).toHaveBeenCalledOnce()
  })

  it('shows no button in a browser without speech recognition', () => {
    render(<Host />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it("uses the browser's speech recognition", () => {
    const recognition = {
      start: vi.fn(),
      stop: vi.fn(),
      abort: vi.fn(),
      onresult: (e: unknown) => void e,
      onend: () => {},
    }
    vi.stubGlobal(
      'webkitSpeechRecognition',
      vi.fn(function () {
        return recognition
      }),
    )
    render(<Host />)
    press('Dictate')
    expect(recognition).toMatchObject({ lang: 'en-US', interimResults: true, continuous: true })
    const result = (transcript: string, isFinal: boolean) => ({ isFinal, 0: { transcript } })
    act(() => recognition.onresult({ results: [result('one', true), result(' two', false)] }))
    expect(state.plainText).toBe('one two')
    act(() => recognition.onend())
    expect(isListening()).toBe(false)
  })

  it('reports why the speech recognition ended, or could not start', () => {
    const recognition: Record<string, (e?: unknown) => void> = { start: vi.fn() }
    vi.stubGlobal(
      'webkitSpeechRecognition',
      vi.fn(function () {
        return recognition
      }),
    )
    const onError = vi.fn()
    render(<Host onError={onError} />)
    press('Dictate')
    act(() => {
      recognition.onerror({ error: 'not-allowed' })
      recognition.onend()
    })
    recognition.start = () => {
      throw new Error('already started')
    }
    press('Dictate')
    expect(onError.mock.calls).toEqual([['not-allowed'], ['already started']])
    expect(isListening()).toBe(false)
  })

  it('replaces the selected text, and brings it back on cancel', () => {
    const fake = fakeEngine()
    render(<Host engine={fake.engine} initialValue={[text('Call Ada now')]} />)
    act(() => state.bind.ref.current?.setSelection(5, 8))
    press('Dictate')
    fake.hear('Bob')
    expect(state.plainText).toBe('Call Bob now')
    press('Cancel dictation')
    expect(state.plainText).toBe('Call Ada now')
  })
})
