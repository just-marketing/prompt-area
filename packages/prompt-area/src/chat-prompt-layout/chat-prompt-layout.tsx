'use client'

import { forwardRef } from 'react'
import { joinClasses } from '@/registry/new-york/blocks/prompt-area/join-classes'
import type { ChatPromptLayoutProps } from './types'
import { useScrollObserver } from './use-scroll-observer'

const NAV_BUTTON_CLASS =
  'prompt-area-button pointer-events-auto rounded-full border border-border bg-background p-2 shadow-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-colors animate-in fade-in-0 zoom-in-95'

/** Icon in the lucide defaults (no dependency), drawn as a single path. */
function Icon({ path }: { path: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-4">
      <path d={path} />
    </svg>
  )
}

const ARROW_UP = 'm5 12 7-7 7 7M12 19V5'
const ARROW_DOWN = 'M12 5v14M19 12l-7 7-7-7'

/**
 * ChatPromptLayout - A full-height chat layout with scrollable messages
 * and a bottom-anchored prompt slot.
 *
 * Pass chat messages as `children` and the prompt area via the `prompt`
 * prop. Contextual scroll buttons appear when the user scrolls away
 * from the top or bottom of the messages area.
 *
 * @example
 * ```tsx
 * <ChatPromptLayout
 *   className="h-[600px]"
 *   prompt={
 *     <div className="border-t p-4">
 *       <PromptArea ... />
 *       <ActionBar ... />
 *     </div>
 *   }
 * >
 *   {messages.map(msg => <ChatBubble key={msg.id} {...msg} />)}
 * </ChatPromptLayout>
 * ```
 */
export const ChatPromptLayout = /* @__PURE__ */ forwardRef<HTMLDivElement, ChatPromptLayoutProps>(
  function ChatPromptLayout(
    { children, prompt, className, 'aria-label': ariaLabel, 'data-test-id': dataTestId },
    ref,
  ) {
    const { scrollRef, showGoToTop, showGoToBottom, scrollToTop, scrollToBottom } =
      useScrollObserver()

    return (
      <div
        ref={ref}
        role="region"
        aria-label={ariaLabel ?? 'Chat layout'}
        data-test-id={dataTestId}
        className={joinClasses(
          'chat-prompt-layout',
          '[:where(&)]:flex [:where(&)]:h-full [:where(&)]:flex-col',
          className,
        )}>
        <div ref={scrollRef} className="relative flex-1 overflow-y-auto">
          {children}

          <div className="pointer-events-none sticky bottom-4 flex justify-end gap-2 px-4 pb-2">
            {showGoToTop && (
              <button
                type="button"
                onClick={scrollToTop}
                className={NAV_BUTTON_CLASS}
                aria-label="Scroll to top">
                <Icon path={ARROW_UP} />
              </button>
            )}
            {showGoToBottom && (
              <button
                type="button"
                onClick={scrollToBottom}
                className={NAV_BUTTON_CLASS}
                aria-label="Scroll to bottom">
                <Icon path={ARROW_DOWN} />
              </button>
            )}
          </div>
        </div>

        <div className="shrink-0">{prompt}</div>
      </div>
    )
  },
)
