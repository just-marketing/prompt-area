/**
 * A question from the AI, shown above the prompt area. While the input is
 * empty, the number keys answer it, and the arrow keys and Enter pick an option.
 * Any other text is the person's own answer, sent with Enter as usual. With
 * `onSkip`, an X button and Escape close the question without an answer.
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
import { Icon } from './prompt-icon'
import type { PromptAreaBind } from './use-prompt-area-state'

export type QuestionOption = {
  value: string
  label: string
  /** Shown after the label. */
  description?: string
}

export type UsePromptQuestionOptions<Option extends QuestionOption = QuestionOption> = {
  /**
   * The answers to choose from, or an empty array for an open question. Leave out
   * while there is no question.
   */
  options?: Option[]
  onAnswer: (option: Option) => void
  /**
   * The values picked so far, for a question with several answers. The number keys,
   * Space and clicks then call `onAnswer` to pick or unpick an option, and Enter
   * submits the prompt area.
   */
  picked?: string[]
  /**
   * Lets the person close the question without an answer, with the X button or
   * Escape. Remove the question then. Leave out when it needs an answer.
   */
  onSkip?: () => void
}

export type PromptQuestionState<Option extends QuestionOption = QuestionOption> = {
  /** Id of the question's text, for the prompt area's `aria-describedby`. */
  id: string
  options: Option[]
  picked?: string[]
  /** Index of the option Enter answers with, or -1. */
  selectedIndex: number
  onAnswer: (option: Option) => void
  /** Set when the question can be skipped. */
  onSkip?: () => void
  /** Pass to `<PromptArea onKeyDown={...} />`. */
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void
}

const NO_OPTIONS: never[] = []
const CHECK = 'M20 6 9 17l-5-5'

export function usePromptQuestion<Option extends QuestionOption = QuestionOption>(
  { ref, value }: PromptAreaBind,
  { options: givenOptions, onAnswer, onSkip, picked }: UsePromptQuestionOptions<Option>,
): PromptQuestionState<Option> {
  const id = useId()
  const isOpen = givenOptions !== undefined
  const options = givenOptions ?? NO_OPTIONS
  const isMultiple = picked !== undefined
  // By value, so that a new question starts with nothing selected.
  const [selected, setSelected] = useState<string | null>(null)
  // Typing an own answer or closing the question drops the selection.
  if (selected !== null && (options.length === 0 || segmentsToPlainText(value) !== '')) {
    setSelected(null)
  }
  const selectedIndex = options.findIndex((option) => option.value === selected)

  const answer = useCallback(
    (option: Option) => {
      if (!isMultiple) setSelected(null)
      onAnswer(option)
      // The focused button may be gone now.
      ref.current?.focus()
    },
    [isMultiple, onAnswer, ref],
  )

  const skip = useCallback(() => {
    setSelected(null)
    onSkip?.()
    ref.current?.focus()
  }, [onSkip, ref])

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isOpen || e.defaultPrevented || e.nativeEvent.isComposing) return
      if (e.altKey || e.metaKey || e.ctrlKey) return
      // Some keyboards need Shift for digits.
      if (e.shiftKey && !/^\d$/.test(e.key)) return
      // With text in the input, the keys are for the text.
      if (segmentsToPlainText(value) !== '') return

      const isDown = e.key === 'ArrowDown'
      if (options.length > 0 && (isDown || e.key === 'ArrowUp')) {
        e.preventDefault()
        const last = options.length - 1
        const next = isDown ? Math.min(selectedIndex + 1, last) : selectedIndex - 1
        setSelected(options[next < 0 ? 0 : next].value)
        return
      }
      if (e.key === 'Escape' && onSkip) {
        e.preventDefault()
        if (!e.repeat) skip()
        return
      }
      const option =
        e.key === (isMultiple ? ' ' : 'Enter') ? options[selectedIndex] : options[Number(e.key) - 1]
      // Holding a key down must not answer the next question as well.
      if (!option) return
      e.preventDefault()
      if (!e.repeat) answer(option)
    },
    [isOpen, isMultiple, options, value, selectedIndex, answer, onSkip, skip],
  )

  return {
    id,
    options,
    picked,
    selectedIndex,
    onAnswer: answer,
    onSkip: onSkip && skip,
    onKeyDown,
  }
}

export type PromptQuestionProps<Option extends QuestionOption = QuestionOption> = Omit<
  PromptQuestionState<Option>,
  'onKeyDown'
> & {
  question: React.ReactNode
  /** Shown under the question. */
  description?: React.ReactNode
  /** Shown under the options. */
  children?: React.ReactNode
  className?: string
}

export function PromptQuestion<Option extends QuestionOption = QuestionOption>({
  id,
  question,
  description,
  options,
  picked,
  selectedIndex,
  onAnswer,
  onSkip,
  children,
  className,
}: PromptQuestionProps<Option>) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      className={cn(
        'prompt-question border-border bg-background text-foreground mb-2 rounded-xl border p-2 text-sm [overflow-wrap:anywhere] shadow-xs',
        className,
      )}>
      <div className="flex items-start gap-2 px-2 pt-1 pb-1.5">
        <div id={id} className="min-w-0 flex-1">
          <div className="font-medium">{question}</div>
          {description && <div className="text-foreground/70">{description}</div>}
        </div>
        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip question"
            title="Skip question (Esc)"
            className="prompt-area-button text-muted-foreground hover:bg-accent hover:text-foreground relative -my-0.5 -mr-1 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md transition-colors before:absolute before:-inset-1">
            <Icon path="M18 6 6 18M6 6l12 12" />
          </button>
        )}
      </div>
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onAnswer(option)}
          aria-pressed={picked?.includes(option.value)}
          data-selected={index === selectedIndex || undefined}
          className={cn(
            'prompt-area-button hover:bg-accent flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors [&>svg]:mt-0.5',
            index === selectedIndex && 'bg-accent',
          )}>
          {index < 9 && (
            <kbd
              aria-hidden="true"
              className={cn(
                'box-border grid size-5 shrink-0 place-items-center rounded border font-mono text-xs',
                picked?.includes(option.value)
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-muted text-foreground/70',
              )}>
              {index + 1}
            </kbd>
          )}
          <span className="min-w-0 flex-1">
            {option.label}
            {option.description && (
              <span className="text-foreground/70"> {option.description}</span>
            )}
          </span>
          {picked?.includes(option.value) && <Icon path={CHECK} />}
        </button>
      ))}
      {children}
    </div>
  )
}
