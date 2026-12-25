'use client'

import { cn } from '@/lib/utils'
import { segmentsToPlainText } from './prompt-area-engine'
import type { PromptQueueState } from './use-prompt-queue'

export type PromptQueueProps = {
  /** What `usePromptQueue` returned. */
  queue: Pick<PromptQueueState, 'items' | 'isWaiting' | 'remove' | 'sendNext'>
  className?: string
  /** Accessible label of the list. Defaults to 'Queued messages'. */
  'aria-label'?: string
}

/** The messages that wait for their turn, made to sit on top of the prompt area's box. */
export function PromptQueue({
  queue,
  className,
  'aria-label': ariaLabel = 'Queued messages',
}: PromptQueueProps) {
  const { items, isWaiting, remove, sendNext } = queue
  if (items.length === 0) return null
  return (
    <ol
      aria-label={ariaLabel}
      className={cn(
        'prompt-queue border-border bg-muted mx-3 my-0 max-h-40 list-none overflow-y-auto rounded-t-xl border border-b-0 px-3 py-1.5 text-sm',
        className,
      )}>
      {items.map(({ id, segments }, index) => {
        const text = segmentsToPlainText(segments)
        return (
          <li key={id} className="flex items-center gap-2 py-1">
            <span aria-hidden="true" className="text-muted-foreground w-4 shrink-0 text-xs">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 truncate">{text}</span>
            {isWaiting && index === 0 && (
              <button
                type="button"
                onClick={sendNext}
                className="prompt-area-button text-foreground cursor-pointer rounded-md px-1.5 text-xs font-medium hover:underline">
                Send now
              </button>
            )}
            <button
              type="button"
              onClick={() => remove(id)}
              aria-label={`Remove from queue: ${text}`}
              className="prompt-area-button text-muted-foreground hover:text-foreground grid size-6 shrink-0 cursor-pointer place-items-center rounded-md transition-colors">
              <svg
                width="12"
                height="12"
                viewBox="0 0 10 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                aria-hidden="true">
                <path d="m2 2 6 6M8 2 2 8" />
              </svg>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
