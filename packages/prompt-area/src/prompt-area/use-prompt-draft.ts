/**
 * Hook that keeps an unsent prompt in the browser's storage, so that it
 * survives a reload. The draft goes away when the prompt is emptied, which
 * `clear()` after a submit does, also when the submit unmounts the composer.
 *
 * Chips are stored with their `data`. Attached files are not stored.
 *
 * @example
 * ```tsx
 * function Composer({ chatId }: { chatId: string }) {
 *   const { bind } = usePromptAreaState()
 *   usePromptDraft(bind, { key: `draft-${chatId}` })
 *
 *   return <PromptArea {...bind} />
 * }
 * ```
 */

'use client'

import { useEffect, useInsertionEffect, useRef } from 'react'
import { isSegmentsEmpty } from './segment-helpers'
import type { Segment } from './types'
import type { PromptAreaBind } from './use-prompt-area-state'

export type UsePromptDraftOptions = {
  /** Where the draft is stored. When it changes, the draft of the new key is shown. */
  key: string
  /** Defaults to `localStorage`. Pass `sessionStorage` to keep drafts to one tab. */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  /** Milliseconds to wait after the last change before saving. Defaults to `300`. */
  delay?: number
}

function isSegment(value: unknown): value is Segment {
  if (typeof value !== 'object' || value === null || !('type' in value)) return false
  const has = (...keys: string[]) =>
    keys.every((key) => typeof (value as Record<string, unknown>)[key] === 'string')
  return value.type === 'text'
    ? has('text')
    : value.type === 'chip' && has('trigger', 'value', 'displayText')
}

function parseDraft(json: string | null): Segment[] {
  if (!json) return []
  const value: unknown = JSON.parse(json)
  return Array.isArray(value) && value.every(isSegment) ? value : []
}

export function usePromptDraft(
  { ref, value, onChange }: PromptAreaBind,
  { key, storage, delay = 300 }: UsePromptDraftOptions,
): void {
  const latest = useRef({ ref, value, onChange, storage })
  const loadedKey = useRef<string | null>(null)
  const seenValue = useRef(value)
  /** Saves the newest change right away. Null when there is nothing to save. */
  const save = useRef<(() => void) | null>(null)
  const moveCaret = useRef(false)

  useEffect(() => {
    latest.current = { ref, value, onChange, storage }
  })

  // A prompt cleared in the update that unmounts the composer never arrives as a
  // new value, but `clear()` has already emptied the editor. An insertion effect
  // is cleaned up while the ref is still set, and doesn't warn on the server.
  useInsertionEffect(
    () => () => {
      const editor = latest.current.ref.current
      if (!editor || isSegmentsEmpty(seenValue.current) || editor.getPlainText().trim()) return
      save.current = null
      try {
        ;(latest.current.storage ?? localStorage).removeItem(loadedKey.current ?? '')
      } catch {
        // Storage is blocked.
      }
    },
    [],
  )

  // Declared before the effect that saves, which skips the value it has seen.
  useEffect(() => {
    const oldKey = loadedKey.current
    if (oldKey !== key) {
      loadedKey.current = key
      const { value, onChange } = latest.current
      let draft: Segment[] = []
      try {
        draft = parseDraft((latest.current.storage ?? localStorage).getItem(key))
      } catch {
        // Storage is blocked, or holds something else under this key.
      }
      if (oldKey !== null) {
        // Emptied together with the switch, like a prompt sent to a new chat.
        if (seenValue.current !== value && isSegmentsEmpty(value)) {
          try {
            ;(latest.current.storage ?? localStorage).removeItem(oldKey)
          } catch {
            // Storage is blocked.
          }
        }
        seenValue.current = value
        // Undo must not bring the prompt of the old key into this one.
        latest.current.ref.current?.clear()
      }
      // On load, a prompt that the app starts with wins over the draft.
      if (oldKey !== null || (draft.length > 0 && isSegmentsEmpty(value))) {
        moveCaret.current = draft.length > 0
        onChange(draft)
      }
    }
    const flush = () => save.current?.()
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [key])

  useEffect(() => {
    if (seenValue.current === value) return
    seenValue.current = value
    if (moveCaret.current) {
      moveCaret.current = false
      // Only when the caret is in the editor: placing it there takes the focus.
      const editor = latest.current.ref.current
      if (editor?.getCursorPosition() !== null) editor?.setCursorToEnd()
    }
    save.current = () => {
      save.current = null
      try {
        const target = latest.current.storage ?? localStorage
        if (isSegmentsEmpty(value)) target.removeItem(key)
        else target.setItem(key, JSON.stringify(value))
      } catch {
        // Storage is full or blocked: the prompt works, only without a draft.
      }
    }
    // A sent prompt must not come back, so don't wait to forget it.
    if (isSegmentsEmpty(value)) save.current()
    const timer = setTimeout(() => save.current?.(), delay)
    return () => clearTimeout(timer)
  }, [value, key, delay])
}
