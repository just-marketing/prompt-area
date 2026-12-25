/**
 * Hook for prompts with blanks to fill in, written as `{{name}}`.
 *
 * `setTemplate` puts such a prompt into the editor and selects the first blank,
 * so that typing replaces it. Tab goes on to the next blank and Shift+Tab back.
 * After the last blank, Tab leaves the editor as usual.
 *
 * @example
 * ```tsx
 * function Composer() {
 *   const { bind } = usePromptAreaState()
 *   const blanks = usePromptBlanks(bind)
 *
 *   return (
 *     <>
 *       <button onClick={() => blanks.setTemplate('Write a {{tone}} email to {{name}}.')}>
 *         Email
 *       </button>
 *       <PromptArea
 *         {...bind}
 *         onKeyDown={blanks.onKeyDown}
 *         onSubmit={(segments) => {
 *           // Go to the next blank instead of sending an unfinished prompt.
 *           if (!blanks.selectNext()) send(segments)
 *         }}
 *       />
 *     </>
 *   )
 * }
 * ```
 */

'use client'

import { useCallback, useMemo, useRef } from 'react'
import { mergeAdjacentTextSegments, segmentsToPlainText } from './prompt-area-engine'
import { highlightText, type TextRange } from './text-highlight'
import type { Segment } from './types'
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect'
import type { PromptAreaBind } from './use-prompt-area-state'

type Blank = TextRange & { name: string }

export type PromptBlanks = {
  /** Names of the blanks that are still to be filled in, in order. */
  names: string[]
  /** Replaces the prompt with a text that can have `{{blanks}}`, and selects the first one. */
  setTemplate: (template: string) => void
  /** Selects the blank after the caret, else the first one. `false` when none is left. */
  selectNext: () => boolean
  /** Pass to `<PromptArea onKeyDown={...} />`. */
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void
}

const NO_BLANKS: Blank[] = []

function findBlanks(segments: Segment[]): Blank[] {
  // Runs on every key press, so look before reading the whole prompt.
  if (!segments.some((seg) => seg.type === 'text' && seg.text.includes('{{'))) return NO_BLANKS
  const blanks: Blank[] = []
  let offset = 0
  for (const seg of mergeAdjacentTextSegments(segments)) {
    if (seg.type === 'text') {
      for (const match of seg.text.matchAll(/\{\{([^{}\n]+)\}\}/g)) {
        const start = offset + match.index
        blanks.push({ name: match[1].trim(), start, end: start + match[0].length })
      }
    }
    offset += segmentsToPlainText([seg]).length
  }
  return blanks
}

export function usePromptBlanks({ ref, value }: PromptAreaBind): PromptBlanks {
  const blanks = useMemo(() => findBlanks(value), [value])
  const selectFirst = useRef(false)

  const select = useCallback(
    (blank: Blank | undefined): boolean => {
      if (!blank) return false
      ref.current?.focus()
      ref.current?.setSelection(blank.start, blank.end)
      return true
    },
    [ref],
  )

  const findNext = useCallback(
    (back = false): Blank | undefined => {
      const selection = ref.current?.getSelection()
      if (!selection) return
      const { start, end } = selection
      return back
        ? blanks.filter((blank) => blank.start < start).pop()
        : blanks.find((blank) => blank.end > end)
    },
    [ref, blanks],
  )

  // The editor has drawn the value by now: its layout effects run first.
  useIsomorphicLayoutEffect(() => {
    if (blanks.length === 0) return
    const editor = ref.current?.getElement()
    // The braces stay in the text, but are not shown.
    const names = highlightText(editor, 'prompt-area-blank', blanks)
    const braces = highlightText(
      editor,
      'prompt-area-blank-braces',
      blanks.flatMap(({ start, end }) => [
        { start, end: start + 2 },
        { start: end - 2, end },
      ]),
    )
    // Clicking a blank selects it, ready to be typed over. A click on selected
    // text moves the caret only after the event, so wait for that.
    let timer: ReturnType<typeof setTimeout>
    const onClick = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const selection = ref.current?.getSelection()
        if (!selection || selection.start !== selection.end) return
        select(blanks.find(({ start, end }) => start < selection.start && selection.end < end))
      })
    }
    editor?.addEventListener('click', onClick)
    return () => {
      names?.()
      braces?.()
      clearTimeout(timer)
      editor?.removeEventListener('click', onClick)
    }
  }, [blanks, ref, select])

  useIsomorphicLayoutEffect(() => {
    if (!selectFirst.current) return
    selectFirst.current = false
    select(blanks[0])
  }, [blanks, value, select])

  const setTemplate = useCallback(
    (template: string) => {
      selectFirst.current = true
      ref.current?.setText(template)
      ref.current?.focus()
    },
    [ref],
  )

  const selectNext = useCallback(() => select(findNext() ?? blanks[0]), [select, findNext, blanks])

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'Tab' || e.defaultPrevented) return
      if (e.altKey || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing) return
      // An open suggestion list owns Tab.
      const root = e.currentTarget.closest('.prompt-area-container')
      if (root?.querySelector('[role="listbox"]')) return
      if (select(findNext(e.shiftKey))) e.preventDefault()
    },
    [select, findNext],
  )

  const names = useMemo(() => blanks.map(({ name }) => name), [blanks])
  return { names, setTemplate, selectNext, onKeyDown }
}
