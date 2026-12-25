/**
 * Hook that types what the person says into the prompt, at the caret. Words
 * that can still change are shown in the muted color.
 *
 * Uses the browser's speech recognition where there is one, or the `engine` you
 * pass, such as a streaming transcription service. Editing or sending the
 * prompt while listening ends the dictation and keeps the text.
 *
 * @example
 * ```tsx
 * function Composer() {
 *   const { bind } = usePromptAreaState()
 *   const dictation = usePromptDictation(bind)
 *
 *   return (
 *     <>
 *       <PromptArea {...bind} />
 *       <ActionBar right={<DictationControls dictation={dictation} />} />
 *     </>
 *   )
 * }
 * ```
 */

'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { browserDictation, getSpeechRecognition, type DictationEngine } from './browser-dictation'
import {
  replaceTextRange,
  segmentsEqual,
  segmentsToPlainText,
  type TextRange,
} from './prompt-area-engine'
import { highlightText } from './text-highlight'
import type { Segment } from './types'
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect'
import type { PromptAreaBind } from './use-prompt-area-state'

export type UsePromptDictationOptions = {
  /** Replaces the browser's speech recognition. */
  engine?: DictationEngine
  /** Language to listen for, such as `'en-US'`. Defaults to the engine's choice. */
  lang?: string
  /** Called with a code such as `'not-allowed'` when listening fails. */
  onError?: (error: string) => void
}

export type PromptDictation = {
  /** Whether dictation can be used. `false` on the server and in browsers without an engine. */
  isSupported: boolean
  isListening: boolean
  start: () => void
  /** Ends the dictation and keeps the text. */
  stop: () => void
  /** Ends the dictation and brings back the prompt from before it. */
  cancel: () => void
}

type Session = {
  /** The prompt from before, and the part of it that the words replace. */
  base: Segment[]
  selection: TextRange
  /** The prompt with the words so far. */
  value: Segment[]
  interim: TextRange
  controls?: ReturnType<DictationEngine>
}

const subscribe = () => () => {}

export function usePromptDictation(
  { ref, value, onChange }: PromptAreaBind,
  { engine = browserDictation, lang, onError }: UsePromptDictationOptions = {},
): PromptDictation {
  const isSupported = useSyncExternalStore(
    subscribe,
    () => engine !== browserDictation || getSpeechRecognition() !== undefined,
    () => false,
  )
  const [isListening, setIsListening] = useState(false)
  const session = useRef<Session | null>(null)
  /** Where the caret goes once the cancelled words are gone. */
  const caretAfterCancel = useRef<number | null>(null)
  const latest = useRef({ onChange, onError })
  useIsomorphicLayoutEffect(() => {
    latest.current = { onChange, onError }
  })

  /** Ends the session, after which its engine is no longer heard. */
  const leave = useCallback((): Session | null => {
    const current = session.current
    session.current = null
    setIsListening(false)
    return current
  }, [])

  const start = useCallback(() => {
    if (session.current) return
    const plainText = segmentsToPlainText(value)
    const end = plainText.length
    const selection = ref.current?.getSelection() ?? { start: end, end }
    const current: Session = { base: value, selection, value, interim: selection }
    session.current = current
    setIsListening(true)

    const lead = /\S$/.test(plainText.slice(0, selection.start)) ? ' ' : ''
    const tail = /^\S/.test(plainText.slice(selection.end)) ? ' ' : ''
    const onEnd = (error?: string) => {
      if (session.current !== current) return
      leave()
      if (error) latest.current.onError?.(error)
    }
    try {
      current.controls = engine(
        {
          onText: (final, interim) => {
            if (session.current !== current) return
            const text = (final + interim).trim()
            const textStart = selection.start + lead.length
            current.interim = {
              start: textStart + Math.min(final.trimStart().length, text.length),
              end: textStart + text.length,
            }
            const words = text && lead + text + tail
            const isFirst = current.value === current.base
            if (isFirst && !text) return
            current.value = text
              ? replaceTextRange(current.base, selection.start, selection.end, words)
              : current.base
            // The first words go in as an edit, so that undo takes the dictation back.
            if (isFirst) ref.current?.replaceText(selection.start, selection.end, words)
            else latest.current.onChange(current.value)
          },
          onEnd,
        },
        lang,
      )
    } catch (error) {
      onEnd(error instanceof Error ? error.message : String(error))
    }
  }, [ref, value, engine, lang, leave])

  const stop = useCallback(() => session.current?.controls?.stop(), [])

  const cancel = useCallback(() => {
    const current = leave()
    if (!current) return
    current.controls?.cancel()
    if (current.value === current.base) return
    caretAfterCancel.current = current.selection.end
    latest.current.onChange(current.base)
  }, [leave])

  // The editor has drawn the value by now: its layout effects run first.
  useIsomorphicLayoutEffect(() => {
    // Only when the caret is in the editor: placing it there takes the focus.
    const moveCaret = (offset: number) => {
      if (ref.current?.getCursorPosition() !== null) ref.current?.setCursorPosition(offset)
    }
    if (caretAfterCancel.current !== null) {
      moveCaret(caretAfterCancel.current)
      caretAfterCancel.current = null
    }
    const current = session.current
    if (!current) return
    if (!segmentsEqual(value, current.value)) {
      // Edited, sent or replaced: the words no longer have a place to go.
      leave()?.controls?.cancel()
      return
    }
    const { interim } = current
    if (current.value === current.base) return
    moveCaret(interim.end)
    if (interim.start === interim.end) return
    return highlightText(ref.current?.getElement(), 'prompt-area-interim', [interim])
  }, [value, isListening, ref, leave])

  useEffect(
    () => () => {
      const current = session.current
      session.current = null
      current?.controls?.cancel()
    },
    [],
  )

  return { isSupported, isListening, start, stop, cancel }
}
