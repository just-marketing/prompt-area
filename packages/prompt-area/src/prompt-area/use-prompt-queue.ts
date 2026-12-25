/**
 * Hook that lines up messages sent while the AI is still answering, and sends
 * them one at a time as each answer ends.
 *
 * After a stop or while `paused`, the queue waits until the next message is
 * sent, so that a stop isn't followed by an answer to something else.
 *
 * @example
 * ```tsx
 * function Composer() {
 *   const { bind, clear, isEmpty } = usePromptAreaState()
 *   const { status, sendMessage, stop } = useChat()
 *   const busy = status === 'submitted' || status === 'streaming'
 *   const queue = usePromptQueue({
 *     busy,
 *     paused: status === 'error',
 *     onSend: (segments) => sendMessage({ text: segmentsToPlainText(segments) }),
 *     onStop: stop,
 *   })
 *   const send = () => {
 *     queue.submit(bind.value)
 *     clear()
 *   }
 *
 *   return (
 *     <>
 *       <PromptQueue queue={queue} />
 *       <PromptArea {...bind} onSubmit={send} onEscape={queue.stop} />
 *       <SendButton busy={busy} empty={isEmpty} onSend={send} onStop={queue.stop} />
 *     </>
 *   )
 * }
 * ```
 */

'use client'

import { useCallback, useRef, useState } from 'react'
import { isSegmentsEmpty } from './segment-helpers'
import type { Segment } from './types'
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect'

export type QueuedPrompt<Data = unknown> = {
  id: number
  segments: Segment[]
  /** What `submit` was given along with the message. */
  data?: Data
}

export type UsePromptQueueOptions<Data = unknown> = {
  /** Whether an answer is on its way. Messages are queued until it ends. */
  busy: boolean
  /** Holds the queue back when an answer ends, e.g. because it failed. */
  paused?: boolean
  /** Sends a message, right away or once it is its turn. */
  onSend: (segments: Segment[], data?: Data) => void
  /** Stops the answer. */
  onStop?: () => void
}

export type PromptQueueState<Data = unknown> = {
  /** Messages waiting for their turn, next one first. */
  items: QueuedPrompt<Data>[]
  /** `true` when messages are left but nothing is being answered. */
  isWaiting: boolean
  /** Sends the message, or queues it while busy. `data` (e.g. its files) goes with it. */
  submit: (segments: Segment[], data?: Data) => void
  /** Takes a message out of the queue. */
  remove: (id: number) => void
  /** Sends the next message now. */
  sendNext: () => void
  /** Stops the answer and holds the queue. Does nothing unless busy. */
  stop: () => void
}

export function usePromptQueue<Data = unknown>(
  options: UsePromptQueueOptions<Data>,
): PromptQueueState<Data> {
  const { busy } = options
  const [items, setItems] = useState<QueuedPrompt<Data>[]>([])
  const latest = useRef({ options, items })
  const wasBusy = useRef(busy)
  const isHeld = useRef(false)
  const lastId = useRef(0)

  const update = useCallback((next: QueuedPrompt<Data>[]) => {
    latest.current.items = next
    setItems(next)
  }, [])

  const submit = useCallback(
    (segments: Segment[], data?: Data) => {
      if (isSegmentsEmpty(segments) && data === undefined) return
      const { options, items } = latest.current
      if (!options.busy) {
        options.onSend(segments, data)
        return
      }
      const item = { id: ++lastId.current, segments, data }
      // Sent after a stop that hasn't ended the answer yet: it is up next.
      update(isHeld.current ? [item, ...items] : [...items, item])
      isHeld.current = false
    },
    [update],
  )

  const remove = useCallback(
    (id: number) => update(latest.current.items.filter((item) => item.id !== id)),
    [update],
  )

  const sendNext = useCallback(() => {
    const { options, items } = latest.current
    if (options.busy || items.length === 0) return
    update(items.slice(1))
    options.onSend(items[0].segments, items[0].data)
  }, [update])

  const stop = useCallback(() => {
    if (!latest.current.options.busy) return
    isHeld.current = true
    latest.current.options.onStop?.()
  }, [])

  // Layout effects, so that the queue never shows as waiting between two answers.
  useIsomorphicLayoutEffect(() => {
    latest.current.options = options
  })
  useIsomorphicLayoutEffect(() => {
    if (wasBusy.current === busy) return
    wasBusy.current = busy
    if (busy) isHeld.current = false
    else if (!isHeld.current && !latest.current.options.paused) sendNext()
  }, [busy, sendNext])

  return { items, isWaiting: !busy && items.length > 0, submit, remove, sendNext, stop }
}
