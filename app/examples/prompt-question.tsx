'use client'

import { useState } from 'react'
import {
  ActionBar,
  PromptArea,
  PromptQuestion,
  SendButton,
  segmentsToPlainText,
  usePromptAreaState,
  usePromptQuestion,
} from 'prompt-area'

const OPTIONS = [
  { value: 'postgres', label: 'Postgres', description: 'Recommended' },
  { value: 'sqlite', label: 'SQLite', description: 'Nothing to host' },
  { value: 'later', label: 'Decide later' },
]

export function PromptQuestionExample() {
  const { bind, clear, isEmpty } = usePromptAreaState()
  const [answer, setAnswer] = useState<string | null>(null)
  const isOpen = answer === null
  const { onKeyDown, ...card } = usePromptQuestion(bind, {
    options: isOpen ? OPTIONS : undefined,
    onAnswer: (option) => setAnswer(option.label),
    onSkip: () => setAnswer(''),
  })

  const send = () => {
    if (isEmpty) return
    if (isOpen) setAnswer(segmentsToPlainText(bind.value))
    clear()
  }

  return (
    <div>
      {isOpen ? (
        <PromptQuestion {...card} question="Which database should I set up?" />
      ) : (
        <p className="text-muted-foreground mb-2 flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate">
            {answer ? `Your answer: ${answer}` : 'You skipped the question.'}
          </span>
          <button
            type="button"
            onClick={() => setAnswer(null)}
            className="hover:text-foreground shrink-0 cursor-pointer text-xs underline underline-offset-4">
            Ask again
          </button>
        </p>
      )}
      <div className="rounded-xl border p-4">
        <PromptArea
          {...bind}
          onKeyDown={onKeyDown}
          onSubmit={send}
          placeholder={isOpen ? 'Pick one, or type your own answer...' : 'Ask anything...'}
          aria-describedby={isOpen ? card.id : undefined}
          minHeight={48}
        />
        <ActionBar right={<SendButton empty={isEmpty} onSend={send} />} />
      </div>
    </div>
  )
}

export const promptQuestionCode = `import { PromptArea } from '@/components/prompt-area'
import { PromptQuestion, usePromptQuestion } from '@/components/prompt-question'
import { usePromptAreaState } from '@/components/use-prompt-area-state'

// question: { text: string; options: { value, label, description? }[] } | null
function Composer({ question, onAnswer, onSkip }) {
  const { bind, clear } = usePromptAreaState()
  const { onKeyDown, ...card } = usePromptQuestion(bind, {
    options: question?.options,
    onAnswer: (option) => onAnswer(option.label),
    onSkip, // leave out when the question needs an answer
  })

  return (
    <div>
      {question && <PromptQuestion {...card} question={question.text} />}
      <PromptArea
        {...bind}
        onKeyDown={onKeyDown}
        onSubmit={(segments) => {
          sendMessage(segments) // the person's own answer
          clear()
        }}
        aria-describedby={question ? card.id : undefined}
      />
    </div>
  )
}`
