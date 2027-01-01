'use client'

import { useRef } from 'react'
import { cn } from '@/lib/utils'
import { segmentsToPlainText } from './prompt-area-engine'
import { ARROW_UP, Icon, X } from './prompt-icon'
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect'
import type { PromptQueueState } from './use-prompt-queue'

export type PromptQueueProps = {
  /** What `usePromptQueue` returned. */
  queue: Pick<PromptQueueState, 'items' | 'isWaiting' | 'remove' | 'sendNext'>
  className?: string
  /** Accessible label of the list. Defaults to 'Queued messages'. */
  'aria-label'?: string
}

/**
 * The messages that wait for their turn, made to sit on top of the prompt
 * area's box. The next one stays in view while the others scroll.
 */
export function PromptQueue({
  queue,
  className,
  'aria-label': ariaLabel = 'Queued messages',
}: PromptQueueProps) {
  const { items, isWaiting, remove, sendNext } = queue
  const listRef = useRef<HTMLOListElement>(null)
  const lastId = items[items.length - 1]?.id ?? 0
  const shownId = useRef(lastId)

  // Shows a message that was just added at the end.
  useIsomorphicLayoutEffect(() => {
    const list = listRef.current
    if (list && lastId > shownId.current) list.scrollTop = list.scrollHeight
    shownId.current = lastId
  }, [lastId])

  if (items.length === 0) return null
  return (
    <div
      className={cn(
        'prompt-queue border-border bg-muted text-foreground mx-3 rounded-t-xl border border-b-0 p-1.5 text-sm',
        className,
      )}>
      <div className="text-foreground/70 flex items-center justify-between px-2 pb-1.5 text-xs">
        <span>{items.length} queued</span>
        {isWaiting && <span>Paused</span>}
      </div>
      <ol
        ref={listRef}
        aria-label={ariaLabel}
        // Five whole rows, and scrolling never stops halfway through one.
        className="m-0 max-h-40 [scroll-snap-type:y_mandatory] scroll-pt-8 [scrollbar-width:thin] list-none overflow-y-auto overscroll-contain p-0">
        {items.map(({ id, segments }, index) => {
          const text = segmentsToPlainText(segments)
          const isNext = index === 0
          return (
            <li
              key={id}
              className={cn(
                'box-border flex h-8 snap-start items-center gap-2 rounded-lg border px-2',
                isNext
                  ? 'border-border bg-background sticky top-0 shadow-xs'
                  : 'border-transparent',
              )}>
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-5 shrink-0 place-items-center rounded-full text-xs',
                  isNext
                    ? 'bg-primary text-primary-foreground [&_svg]:size-3'
                    : 'text-foreground/70',
                )}>
                {isNext ? <Icon path={ARROW_UP} /> : index + 1}
              </span>
              <span className={cn('min-w-0 flex-1 truncate', !isNext && 'text-foreground/80')}>
                {text}
              </span>
              {isNext &&
                (isWaiting ? (
                  <button
                    type="button"
                    // The second click of a double click would send the message after it.
                    onClick={(e) => e.detail < 2 && sendNext()}
                    className="prompt-area-button bg-primary text-primary-foreground hover:bg-primary/90 shrink-0 cursor-pointer rounded-md px-2 py-0.5 text-xs font-medium transition-colors">
                    Send now
                  </button>
                ) : (
                  <span className="text-foreground/70 shrink-0 text-xs">Next</span>
                ))}
              <button
                type="button"
                onClick={() => remove(id)}
                aria-label={`Remove from queue: ${text}`}
                className="prompt-area-button text-foreground/70 hover:bg-foreground/10 hover:text-foreground relative grid size-6 shrink-0 cursor-pointer place-items-center rounded-md transition-colors before:absolute before:-inset-1 [&_svg]:size-3.5">
                <Icon path={X} />
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
