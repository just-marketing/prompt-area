/**
 * Hook for prompts with blanks to fill in, written as `{{name}}`.
 *
 * A blank works like an empty field with a placeholder: the active one has the
 * caret, typing fills it in, and erasing the words brings the placeholder back.
 * `setTemplate` puts such a prompt into the editor and starts at the first blank.
 * Tab goes on to the next blank and Shift+Tab back. After the last blank, Tab
 * leaves the editor as usual. `{{x}}` that the person
 * types or pastes, such as code of a template language, stays plain text.
 *
 * Name a blank after what belongs there, and show a hint next to the editor:
 * `active` says which blank is being filled in.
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
 *       {blanks.active && <p>Type to fill in "{blanks.active}". Tab for the next blank.</p>}
 *     </>
 *   )
 * }
 * ```
 */

'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { showBlankFields } from './blank-fields'
import { hasOpenSuggestions } from './dom-helpers'
import {
  mergeAdjacentTextSegments,
  segmentsToPlainText,
  type TextRange,
} from './prompt-area-engine'
import type { Segment } from './types'
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect'
import type { PromptAreaBind } from './use-prompt-area-state'

type Blank = TextRange & { name: string }

/** The blank that was selected last: its own text, and the prompt around it. */
type Field = { before: string; blank: string; after: string; isFilled: boolean }

export type PromptBlanks = {
  /** Names of the blanks that are still to be filled in, in order. */
  names: string[]
  /** Name of the blank that typing fills in now, `null` when the caret is elsewhere. */
  active: string | null
  /** Replaces the prompt with a text that can have `{{blanks}}`, and starts at the first one. */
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
  // Names from the template, or from the prompt that the app starts with.
  const [known, setKnown] = useState(() => findBlanks(value).map(({ name }) => name))
  const blanks = useMemo(() => {
    const found = findBlanks(value).filter(({ name }) => known.includes(name))
    return found.length > 0 ? found : NO_BLANKS
  }, [value, known])
  const [activeStart, setActiveStart] = useState<number | null>(null)
  const active = blanks.find(({ start }) => start === activeStart)
  /** Where a blank is about to appear that has to be selected. */
  const selectFrom = useRef<number | null>(null)
  const field = useRef<Field | null>(null)
  const isDeleting = useRef(false)
  const isComposing = useRef(false)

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

  // Looks after each render, since an app can mount the editor later, or again.
  const [editor, setEditor] = useState<HTMLElement | null>(null)
  useIsomorphicLayoutEffect(() => setEditor(ref.current?.getElement() ?? null))

  // The editor has drawn the value by now: its layout effects run first.
  useIsomorphicLayoutEffect(() => {
    if (editor && known.length > 0) {
      return showBlankFields(editor, blanks, active?.start ?? null, isComposing)
    }
  }, [editor, blanks, value, known, active])

  useIsomorphicLayoutEffect(() => {
    if (!editor || blanks.length === 0) return
    // A caret inside a blank selects it, ready to be typed over. A click on selected
    // text moves the caret only after the event, so wait for that.
    let timer: ReturnType<typeof setTimeout>
    const onMove = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const selection = ref.current?.getSelection()
        if (!selection || selection.start !== selection.end) return
        select(blanks.find(({ start, end }) => start < selection.start && selection.end < end))
      })
    }
    editor.addEventListener('click', onMove)
    editor.addEventListener('keyup', onMove)
    return () => {
      clearTimeout(timer)
      editor.removeEventListener('click', onMove)
      editor.removeEventListener('keyup', onMove)
    }
  }, [editor, blanks, ref, select])

  useIsomorphicLayoutEffect(() => {
    const from = selectFrom.current
    selectFrom.current = null
    if (from !== null) select(blanks.find(({ start }) => start >= from))
  }, [blanks, value, select])

  // Follows the selection from blank to blank.
  useIsomorphicLayoutEffect(() => {
    if (!editor || blanks.length === 0) return setActiveStart(null)
    const update = () => {
      const selection = document.activeElement === editor && ref.current?.getSelection()
      const blank =
        selection &&
        blanks.find(({ start, end }) => start === selection.start && end === selection.end)
      setActiveStart(blank ? blank.start : null)
      if (!blank) return
      const plainText = segmentsToPlainText(value)
      field.current = {
        before: plainText.slice(0, blank.start),
        blank: plainText.slice(blank.start, blank.end),
        after: plainText.slice(blank.end),
        isFilled: false,
      }
    }
    update()
    document.addEventListener('selectionchange', update)
    editor.addEventListener('focus', update)
    editor.addEventListener('blur', update)
    return () => {
      document.removeEventListener('selectionchange', update)
      editor.removeEventListener('focus', update)
      editor.removeEventListener('blur', update)
    }
  }, [editor, blanks, value, ref])

  useIsomorphicLayoutEffect(() => {
    if (!editor) return
    const onEdit = (e: Event) => {
      const { type, inputType, data } = e as InputEvent
      isComposing.current =
        type === 'compositionstart' || (type === 'input' && (e as InputEvent).isComposing)
      // An input method erases words by ending with none.
      isDeleting.current =
        type === 'compositionend'
          ? !data
          : !isComposing.current && !!inputType?.startsWith('delete')
    }
    // A browser may leave out compositionend when the focus is gone.
    const types = ['compositionstart', 'compositionend', 'input', 'blur']
    types.forEach((type) => editor.addEventListener(type, onEdit))
    return () => types.forEach((type) => editor.removeEventListener(type, onEdit))
  }, [editor])

  // Brings a blank back once its words are erased. Undo and a new prompt don't
  // count as erasing, and neither does deleting a blank that was never filled in.
  useIsomorphicLayoutEffect(() => {
    const wasDeleting = isDeleting.current
    isDeleting.current = false
    if (!field.current) return
    const { before, blank, after, isFilled } = field.current
    const plainText = segmentsToPlainText(value)
    if (plainText === before + blank + after) return
    const words = plainText.length - before.length - after.length
    if (words > 0 && plainText.startsWith(before) && plainText.endsWith(after)) {
      field.current.isFilled = true
      return
    }
    // Wait for the end of the composition: a change now would break it off.
    if (isComposing.current && plainText === before + after) return
    field.current = null
    if (!isFilled || !wasDeleting || plainText !== before + after) return
    selectFrom.current = before.length
    ref.current?.replaceText(before.length, before.length, blank)
  }, [value, ref])

  const setTemplate = useCallback(
    (template: string) => {
      selectFrom.current = 0
      field.current = null
      setKnown(findBlanks([{ type: 'text', text: template }]).map(({ name }) => name))
      ref.current?.setText(template)
      ref.current?.focus()
    },
    [ref],
  )

  const selectNext = useCallback(() => select(findNext() ?? blanks[0]), [select, findNext, blanks])

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.defaultPrevented || e.nativeEvent.isComposing) return
      const isBackspace = e.key === 'Backspace'
      if (isBackspace || e.key === 'Delete') {
        // Cmd deletes the whole line.
        if (e.metaKey) return
        // Takes away the whole blank, not one of its hidden braces.
        const { start, end } = ref.current?.getSelection() ?? {}
        if (start !== end) return
        const blank = blanks.find((blank) => start === (isBackspace ? blank.end : blank.start))
        if (blank) ref.current?.setSelection(blank.start, blank.end)
        return
      }
      if (e.key !== 'Tab' || e.altKey || e.metaKey || e.ctrlKey) return
      // An open suggestion list owns Tab.
      if (hasOpenSuggestions(e.currentTarget)) return
      if (select(findNext(e.shiftKey))) e.preventDefault()
    },
    [select, findNext, blanks, ref],
  )

  const names = useMemo(() => blanks.map(({ name }) => name), [blanks])
  return { names, active: active?.name ?? null, setTemplate, selectNext, onKeyDown }
}
