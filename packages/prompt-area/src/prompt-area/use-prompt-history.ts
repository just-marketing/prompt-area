/**
 * Hook that recalls earlier prompts with the arrow keys, as in a terminal.
 *
 * ArrowUp in an empty editor brings back the last prompt, and again the one
 * before it. ArrowDown goes forward and ends on an empty editor. Editing a
 * recalled prompt or moving the caret away from its end returns the arrows to
 * normal caret movement.
 *
 * @example
 * ```tsx
 * function Composer() {
 *   const { bind, clear } = usePromptAreaState()
 *   const history = usePromptHistory(bind)
 *
 *   return (
 *     <PromptArea
 *       {...bind}
 *       onKeyDown={history.onKeyDown}
 *       onSubmit={(segments) => {
 *         history.add(segments)
 *         clear()
 *       }}
 *     />
 *   )
 * }
 * ```
 */

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Segment } from './types'
import type { PromptAreaBind } from './use-prompt-area-state'
import { segmentsEqual, segmentsToPlainText } from './prompt-area-engine'
import { isSegmentsEmpty } from './segment-helpers'

export type UsePromptHistoryOptions = {
  /** Prompts to start with, oldest first (e.g. restored from storage). */
  initialEntries?: Segment[][]
  /** How many prompts to keep; the oldest are dropped. Defaults to `50`. */
  maxEntries?: number
}

export type PromptHistory = {
  /** Remembered prompts, oldest first. Chips and their data are kept. */
  entries: Segment[][]
  /** Remember a submitted prompt. Empty prompts and immediate repeats are skipped. */
  add: (segments: Segment[]) => void
  /** Forget all prompts. */
  clear: () => void
  /** Pass to `<PromptArea onKeyDown={...} />`. */
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void
}

export function usePromptHistory(
  { ref, value, onChange }: PromptAreaBind,
  { initialEntries = [], maxEntries = 50 }: UsePromptHistoryOptions = {},
): PromptHistory {
  const [entries, setEntries] = useState<Segment[][]>(() => initialEntries.slice(-maxEntries))
  /** Index of the prompt on screen, or null when not browsing. */
  const recalled = useRef<number | null>(null)
  const moveCaret = useRef(false)

  // The editor renders a new value in a layout effect, so the caret can move
  // to the end only after it.
  useEffect(() => {
    if (!moveCaret.current) return
    moveCaret.current = false
    ref.current?.setCursorToEnd()
  }, [value, ref])

  const add = useCallback(
    (segments: Segment[]) => {
      recalled.current = null
      if (isSegmentsEmpty(segments)) return
      setEntries((prev) => {
        const last = prev[prev.length - 1]
        if (last && segmentsEqual(last, segments)) return prev
        return [...prev, segments].slice(-maxEntries)
      })
    },
    [maxEntries],
  )

  const clear = useCallback(() => {
    recalled.current = null
    setEntries([])
  }, [])

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      if (e.defaultPrevented || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.nativeEvent.isComposing) return

      const plainText = segmentsToPlainText(value)
      const current = recalled.current === null ? undefined : entries[recalled.current]
      const isBrowsing =
        current !== undefined &&
        segmentsEqual(current, value) &&
        ref.current?.getCursorPosition() === plainText.length

      let next: number
      if (isBrowsing && recalled.current !== null) {
        next = recalled.current + (e.key === 'ArrowUp' ? -1 : 1)
      } else if (plainText === '' && e.key === 'ArrowUp') {
        next = entries.length - 1
      } else {
        recalled.current = null
        return
      }

      if (next < 0) {
        // Already at the oldest prompt: keep the caret where it is.
        if (isBrowsing) e.preventDefault()
        return
      }
      e.preventDefault()
      recalled.current = next < entries.length ? next : null
      moveCaret.current = true
      onChange(entries[next] ?? [])
    },
    [entries, value, onChange, ref],
  )

  return { entries, add, clear, onKeyDown }
}
