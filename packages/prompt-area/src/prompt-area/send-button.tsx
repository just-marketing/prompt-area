import { cn } from '@/lib/utils'
import { Icon } from './prompt-icon'

const ARROW_UP = 'm5 12 7-7 7 7M12 19V5'
const SQUARE = 'M7 7h10v10H7z'

export type SendButtonProps = {
  onSend: () => void
  /** Stops the answer. Without it there is no stop button. */
  onStop?: () => void
  /** Whether an answer is on its way. Shows the stop button. */
  busy?: boolean
  /** Whether there is nothing to send. */
  empty?: boolean
  disabled?: boolean
  /** Replaces the arrow. */
  icon?: React.ReactNode
  /** Added to both buttons. */
  className?: string
}

/**
 * The send button. While an answer is on its way it is a stop button, joined by
 * the send button once there is a message to queue.
 */
export function SendButton({
  onSend,
  onStop,
  busy = false,
  empty = false,
  disabled = false,
  icon,
  className,
}: SendButtonProps) {
  const canStop = busy && onStop
  const buttonClass =
    'flex size-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:pointer-events-none disabled:opacity-50'
  const primary = 'bg-primary text-primary-foreground hover:bg-primary/90'
  return (
    <>
      {canStop && (
        <button
          type="button"
          // The second click of a double click on send lands here.
          onClick={(e) => e.detail < 2 && onStop()}
          className={cn(
            'prompt-area-button',
            buttonClass,
            empty ? primary : 'bg-muted text-foreground hover:bg-accent',
            className,
          )}
          aria-label="Stop answering">
          <Icon path={SQUARE} fill="currentColor" />
        </button>
      )}
      {!(canStop && empty) && (
        <button
          type="button"
          onClick={onSend}
          disabled={disabled || empty}
          className={cn('prompt-area-button', buttonClass, primary, className)}
          aria-label={busy ? 'Queue message' : 'Send message'}>
          {icon ?? <Icon path={ARROW_UP} />}
        </button>
      )}
    </>
  )
}
