import { StrictMode, useEffect } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { PromptArea } from '../prompt-area'
import { chip, text } from '../segment-helpers'
import type { Segment } from '../types'
import { usePromptAreaState, type PromptAreaState } from '../use-prompt-area-state'
import { usePromptDraft, type UsePromptDraftOptions } from '../use-prompt-draft'

const withChip = [
  text('ask '),
  chip({ trigger: '@', value: 'u1', displayText: 'Ada', data: { id: 1 } }),
]

let state: PromptAreaState

type HostProps = {
  draftKey: string
  initialValue?: Segment[]
  storage?: UsePromptDraftOptions['storage']
}

function DraftHost({ draftKey, initialValue, storage }: HostProps) {
  const current = usePromptAreaState({ initialValue })
  usePromptDraft(current.bind, { key: draftKey, storage })
  useEffect(() => {
    state = current
  })
  return <PromptArea {...current.bind} />
}

const write = (value: Segment[]) => act(() => state.bind.onChange(value))
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')

describe('usePromptDraft', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each([false, true])('saves after a pause and restores on the next load (strict: %s)', (s) => {
    const wrapper = s ? StrictMode : undefined
    const first = render(<DraftHost draftKey="a" />, { wrapper })
    write(withChip)
    wait(299)
    expect(stored('a')).toBeNull()
    wait(1)
    expect(stored('a')).toEqual(withChip)
    first.unmount()

    render(<DraftHost draftKey="a" />, { wrapper })
    expect(state.bind.value).toEqual(withChip)
    expect(screen.getByRole('textbox')).toHaveTextContent('ask @Ada')
    wait(1000)
    expect(stored('a')).toEqual(withChip)
  })

  it('saves right away when the page or the component goes away', () => {
    const { unmount } = render(<DraftHost draftKey="a" />)
    write([text('one')])
    act(() => window.dispatchEvent(new Event('pagehide')))
    expect(stored('a')).toEqual([text('one')])
    write([text('two')])
    unmount()
    expect(stored('a')).toEqual([text('two')])
  })

  it('forgets the draft at once when the prompt is sent', () => {
    render(<DraftHost draftKey="a" />)
    write([text('one')])
    wait(300)
    act(() => state.clear())
    expect(stored('a')).toBeNull()
    wait(1000)
    expect(stored('a')).toBeNull()
  })

  it('keeps one draft per key', () => {
    localStorage.setItem('b', JSON.stringify([text('for b')]))
    const { rerender } = render(<DraftHost draftKey="a" />)
    write([text('for a')])
    rerender(<DraftHost draftKey="b" />)
    expect(state.plainText).toBe('for b')
    expect(stored('a')).toEqual([text('for a')])
    rerender(<DraftHost draftKey="c" />)
    expect(state.plainText).toBe('')
    rerender(<DraftHost draftKey="a" />)
    expect(state.plainText).toBe('for a')
    wait(1000)
    expect([stored('a'), stored('b'), stored('c')]).toEqual([
      [text('for a')],
      [text('for b')],
      null,
    ])
  })

  it('forgets a prompt that is sent together with a new key', () => {
    localStorage.setItem('b', JSON.stringify([text('for b')]))
    const { rerender } = render(<DraftHost draftKey="a" />)
    write([text('sent')])
    act(() => {
      state.clear()
      rerender(<DraftHost draftKey="b" />)
    })
    expect(stored('a')).toBeNull()
    expect(state.plainText).toBe('for b')
    expect(stored('b')).toEqual([text('for b')])
  })

  it('does not undo into the prompt of another key', () => {
    const { rerender } = render(<DraftHost draftKey="a" />)
    const editor = screen.getByRole('textbox')
    act(() => state.bind.ref.current?.setText('for a'))
    act(() => state.bind.ref.current?.setText('more for a'))
    rerender(<DraftHost draftKey="b" />)
    fireEvent.keyDown(editor, { key: 'z', ctrlKey: true })
    expect(state.plainText).toBe('')
  })

  it('does not replace a prompt that the app starts with', () => {
    localStorage.setItem('a', JSON.stringify([text('draft')]))
    render(<DraftHost draftKey="a" initialValue={[text('given')]} />)
    expect(state.plainText).toBe('given')
  })

  it.each(['not json', '{}', '[{"type":"text"}]', '[{"type":"chip","value":1}]', '[null]'])(
    'ignores stored data that is not a prompt: %s',
    (json) => {
      localStorage.setItem('a', json)
      render(<DraftHost draftKey="a" />)
      expect(state.bind.value).toEqual([])
    },
  )

  it('keeps the input working when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    render(
      <DraftHost
        draftKey="a"
        storage={{ getItem: blocked, setItem: blocked, removeItem: blocked }}
      />,
    )
    write([text('one')])
    wait(300)
    expect(state.plainText).toBe('one')
  })

  it('does not take the focus when it restores a draft', () => {
    localStorage.setItem('a', JSON.stringify([text('draft')]))
    render(<DraftHost draftKey="a" />)
    expect(document.body).toHaveFocus()
  })

  it.each([
    [0, false],
    [0, true],
    [1000, false],
    [1000, true],
  ])('forgets a prompt cleared while unmounting (after %s ms, strict: %s)', (ms, strict) => {
    const wrapper = strict ? StrictMode : undefined
    const { rerender } = render(<DraftHost draftKey="a" />, { wrapper })
    write(withChip)
    wait(ms)
    act(() => {
      state.clear()
      rerender(<p>Chat</p>)
    })
    expect(stored('a')).toBeNull()
  })

  it('keeps the draft when the composer unmounts with a prompt in it', () => {
    const { rerender } = render(<DraftHost draftKey="a" />, { wrapper: StrictMode })
    write(withChip)
    rerender(<p>Settings</p>)
    expect(stored('a')).toEqual(withChip)
  })

  it('leaves the stored draft alone when the app starts with a prompt', () => {
    localStorage.setItem('a', JSON.stringify(withChip))
    render(<DraftHost draftKey="a" initialValue={[text('hi')]} />, {
      wrapper: StrictMode,
    }).unmount()
    expect(stored('a')).toEqual(withChip)
  })
})
