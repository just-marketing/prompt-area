'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Icon } from './prompt-icon'
import type { PromptDictation } from './use-prompt-dictation'

const MIC = 'M12 19v3M19 10v2a7 7 0 0 1-14 0v-2M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z'
const X = 'M18 6 6 18M6 6l12 12'
const CHECK = 'M20 6 9 17l-5-5'

export type DictationControlsProps = {
  /** What `usePromptDictation` returned. */
  dictation: PromptDictation
  disabled?: boolean
  /** Added to each button. */
  className?: string
}

/** Counts up from 0:00 for as long as it is on the page. */
function Timer() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const startedAt = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250)
    return () => clearInterval(timer)
  }, [])
  return (
    <span role="timer" className="text-muted-foreground flex items-center gap-1.5 px-1 text-xs">
      <span
        aria-hidden="true"
        className="bg-destructive size-2 animate-pulse rounded-full motion-reduce:animate-none"
      />
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </span>
  )
}

/**
 * A microphone button that turns into a timer with cancel and done buttons.
 * Shows nothing where dictation isn't supported.
 */
export function DictationControls({ dictation, disabled, className }: DictationControlsProps) {
  const { isSupported, isListening, start, stop, cancel } = dictation
  if (!isSupported) return null

  const button = (label: string, path: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      // Keeps the caret, and a phone's keyboard, where they are.
      onMouseDown={(e) => e.preventDefault()}
      disabled={disabled && !isListening}
      aria-label={label}
      className={cn(
        'prompt-area-button text-muted-foreground hover:bg-accent hover:text-foreground flex size-9 shrink-0 items-center justify-center rounded-full transition-colors',
        'disabled:pointer-events-none disabled:opacity-50',
        className,
      )}>
      <Icon path={path} />
    </button>
  )
  if (!isListening) return button('Dictate', MIC, start)
  return (
    <>
      <Timer />
      {button('Cancel dictation', X, cancel)}
      {button('Finish dictation', CHECK, stop)}
    </>
  )
}
