/**
 * A question from the AI, shown above the prompt area. While the input is
 * empty, the number keys answer it, and the arrow keys and Enter pick an option.
 * Any other text is the person's own answer, sent with Enter as usual.
 *
 * @example
 * ```tsx
 * function Composer({ question, answer }) {
 *   const { bind } = usePromptAreaState()
 *   const { onKeyDown, ...card } = usePromptQuestion(bind, {
 *     options: question?.options,
 *     onAnswer: (option) => answer(option.value),
 *   })
 *
 *   return (
 *     <>
 *       {question && <PromptQuestion {...card} question={question.text} />}
 *       <PromptArea {...bind} onKeyDown={onKeyDown} aria-describedby={card.id} />
 *     </>
 *   )
 * }
 * ```
 */

'use client'

import { useCallback, useId, useState } from 'react'
import { cn } from '@/lib/utils'
import { segmentsToPlainText } from './prompt-area-engine'
import type { PromptAreaBind } from './use-prompt-area-state'

export type QuestionOption = {
  value: string
  label: string
  /** Shown after the label. */
  description?: string
}

export type UsePromptQuestionOptions<Option extends QuestionOption = QuestionOption> = {
  /** The answers to choose from. Leave out while there is no question. */
  options?: Option[]
  onAnswer: (option: Option) => void
}

export type PromptQuestionState<Option extends QuestionOption = QuestionOption> = {
  /** Id of the question's text, for the prompt area's `aria-describedby`. */
  id: string
  options: Option[]
  /** Index of the option Enter answers with, or -1. */
  selectedIndex: number
  onAnswer: (option: Option) => void
  /** Pass to `<PromptArea onKeyDown={...} />`. */
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void
}

const NO_OPTIONS: never[] = []

export function usePromptQuestion<Option extends QuestionOption = QuestionOption>(
  { ref, value }: PromptAreaBind,
  { options = NO_OPTIONS, onAnswer }: UsePromptQuestionOptions<Option>,
): PromptQuestionState<Option> {
  const id = useId()
  // By value, so that a new question starts with nothing selected.
  const [selected, setSelected] = useState<string | null>(null)
  // Typing an own answer or closing the question drops the selection.
  if (selected !== null && (options.length === 0 || segmentsToPlainText(value) !== '')) {
    setSelected(null)
  }
  const selectedIndex = options.findIndex((option) => option.value === selected)

  const answer = useCallback(
    (option: Option) => {
      setSelected(null)
      onAnswer(option)
      // The focused button may be gone now.
      ref.current?.focus()
    },
    [onAnswer, ref],
  )

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (options.length === 0 || e.defaultPrevented || e.nativeEvent.isComposing) return
      if (e.altKey || e.metaKey || e.ctrlKey) return
      // Some keyboards need Shift for digits.
      if (e.shiftKey && !/^\d$/.test(e.key)) return
      // With text in the input, the keys are for the text.
      if (segmentsToPlainText(value) !== '') return

      const isDown = e.key === 'ArrowDown'
      if (isDown || e.key === 'ArrowUp') {
        e.preventDefault()
        const last = options.length - 1
        const next = isDown ? Math.min(selectedIndex + 1, last) : selectedIndex - 1
        setSelected(options[next < 0 ? 0 : next].value)
        return
      }
      const option = e.key === 'Enter' ? options[selectedIndex] : options[Number(e.key) - 1]
      // Holding a key down must not answer the next question as well.
      if (!option) return
      e.preventDefault()
      if (!e.repeat) answer(option)
    },
    [options, value, selectedIndex, answer],
  )

  return { id, options, selectedIndex, onAnswer: answer, onKeyDown }
}

export type PromptQuestionProps<Option extends QuestionOption = QuestionOption> = Omit<
  PromptQuestionState<Option>,
  'onKeyDown'
> & {
  question: React.ReactNode
  className?: string
}

export function PromptQuestion<Option extends QuestionOption = QuestionOption>({
  id,
  question,
  options,
  selectedIndex,
  onAnswer,
  className,
}: PromptQuestionProps<Option>) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      className={cn(
        'prompt-question border-border bg-background text-foreground mb-2 rounded-xl border p-2 text-sm shadow-xs',
        className,
      )}>
      <div id={id} className="px-2 pt-1 pb-1.5 font-medium">
        {question}
      </div>
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onAnswer(option)}
          data-selected={index === selectedIndex || undefined}
          className={cn(
            'prompt-area-button hover:bg-accent flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors',
            index === selectedIndex && 'bg-accent',
          )}>
          {index < 9 && (
            <kbd
              aria-hidden="true"
              className="border-border bg-muted text-muted-foreground grid size-5 shrink-0 place-items-center rounded border font-mono text-xs">
              {index + 1}
            </kbd>
          )}
          <span className="min-w-0">
            {option.label}
            {option.description && (
              <span className="text-muted-foreground"> {option.description}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  )
}
