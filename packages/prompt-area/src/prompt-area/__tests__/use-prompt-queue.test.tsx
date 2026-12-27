import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { PromptQueue } from '../prompt-queue'
import { text } from '../segment-helpers'
import { SendButton } from '../send-button'
import { usePromptQueue } from '../use-prompt-queue'

function setup(props: { busy: boolean; paused?: boolean }) {
  const onSend = vi.fn()
  const onStop = vi.fn()
  const hook = renderHook((p) => usePromptQueue({ ...p, onSend, onStop }), { initialProps: props })
  const submit = (value: string, data?: unknown) =>
    act(() => hook.result.current.submit([text(value)], data))
  const sent = () => onSend.mock.calls.map(([segments]) => segments[0].text)
  const queued = () => hook.result.current.items.map(({ segments }) => segments)
  return { ...hook, onSend, onStop, submit, sent, queued }
}

describe('usePromptQueue', () => {
  it('sends right away when idle, and skips empty messages', () => {
    const q = setup({ busy: false })
    q.submit('  ')
    q.submit('a', 'file')
    expect(q.onSend.mock.calls).toEqual([[[text('a')], 'file']])
  })

  it('sends and queues a message that is only files', () => {
    const q = setup({ busy: false })
    act(() => q.result.current.submit([], 'a.png'))
    q.rerender({ busy: true })
    act(() => q.result.current.submit([], 'b.png'))
    q.rerender({ busy: false })
    expect(q.onSend.mock.calls).toEqual([
      [[], 'a.png'],
      [[], 'b.png'],
    ])
  })

  it('sends one queued message each time an answer ends', () => {
    const q = setup({ busy: true })
    q.submit('a', 'file')
    q.submit('b')
    expect(q.onSend).not.toHaveBeenCalled()
    q.rerender({ busy: false })
    expect(q.onSend.mock.calls).toEqual([[[text('a')], 'file']])
    expect(q.queued()).toEqual([[text('b')]])
    q.rerender({ busy: true })
    q.rerender({ busy: false })
    expect(q.sent()).toEqual(['a', 'b'])
    expect(q.queued()).toEqual([])
  })

  it('removes a message', () => {
    const q = setup({ busy: true })
    q.submit('a')
    q.submit('b')
    act(() => q.result.current.remove(q.result.current.items[0].id))
    q.rerender({ busy: false })
    expect(q.sent()).toEqual(['b'])
  })

  it('waits after a stop until the next message is sent', () => {
    const q = setup({ busy: true })
    q.submit('a')
    act(() => q.result.current.stop())
    expect(q.onStop).toHaveBeenCalledOnce()
    q.rerender({ busy: false })
    expect(q.onSend).not.toHaveBeenCalled()
    expect(q.result.current.isWaiting).toBe(true)

    q.submit('new')
    q.rerender({ busy: true })
    q.rerender({ busy: false })
    expect(q.sent()).toEqual(['new', 'a'])
  })

  it('sends a message written before the stop took effect first', () => {
    const q = setup({ busy: true })
    q.submit('a')
    act(() => q.result.current.stop())
    q.submit('new')
    q.rerender({ busy: false })
    expect(q.sent()).toEqual(['new'])
    expect(q.queued()).toEqual([[text('a')]])
  })

  it('waits while paused, and sends the next one on request', () => {
    const q = setup({ busy: true })
    q.submit('a')
    q.rerender({ busy: false, paused: true })
    expect(q.onSend).not.toHaveBeenCalled()
    act(() => q.result.current.sendNext())
    act(() => q.result.current.sendNext())
    expect(q.sent()).toEqual(['a'])
  })

  it('does not stop when nothing is being answered', () => {
    const q = setup({ busy: false })
    act(() => q.result.current.stop())
    expect(q.onStop).not.toHaveBeenCalled()
  })
})

describe('PromptQueue and SendButton', () => {
  function Host() {
    const [busy, setBusy] = useState(true)
    const queue = usePromptQueue({
      busy,
      onSend: () => setBusy(true),
      onStop: () => setBusy(false),
    })
    return (
      <>
        <PromptQueue queue={queue} />
        <SendButton
          busy={busy}
          empty={queue.items.length === 2}
          onSend={() => queue.submit([text(`message ${queue.items.length}`)])}
          onStop={queue.stop}
        />
      </>
    )
  }

  it('scrolls to a message that was just added, but not after a removal', () => {
    const items = [1, 2, 3].map((id) => ({ id, segments: [text(`m${id}`)] }))
    const queue = (shown: typeof items) =>
      ({ items: shown, isWaiting: false, remove: vi.fn(), sendNext: vi.fn() }) as never
    const { rerender } = render(<PromptQueue queue={queue(items.slice(0, 2))} />)
    const list = screen.getByRole('list')
    Object.defineProperty(list, 'scrollHeight', { value: 300 })
    rerender(<PromptQueue queue={queue(items)} />)
    expect(list.scrollTop).toBe(300)
    list.scrollTop = 40
    rerender(<PromptQueue queue={queue(items.slice(1))} />)
    expect(list.scrollTop).toBe(40)
  })

  it('lists, removes and sends messages by hand', () => {
    render(<Host />)
    const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    expect(screen.queryByRole('list')).toBeNull()
    press('Queue message')
    press('Queue message')
    // Nothing to send, so only the stop button is left.
    expect(screen.queryByRole('button', { name: 'Queue message' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send now' })).toBeNull()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('2 queued')).toBeTruthy()
    expect(screen.getAllByRole('listitem')[0].textContent).toContain('Next')
    expect(screen.queryByText('Paused')).toBeNull()

    press('Stop answering')
    expect(screen.getByText('Paused')).toBeTruthy()
    // The second click of a double click.
    fireEvent.click(screen.getByRole('button', { name: 'Send now' }), { detail: 2 })
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    press('Send now')
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    press('Remove from queue: message 1')
    expect(screen.queryByRole('list')).toBeNull()
  })
})
