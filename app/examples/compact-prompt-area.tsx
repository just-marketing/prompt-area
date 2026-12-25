'use client'

import { Mic } from 'lucide-react'
import { CompactPromptArea, type TriggerConfig } from 'prompt-area'
import { useSubmittablePrompt } from './use-submittable-prompt'
import { SubmittedPreview } from './submitted-preview'

const USERS = [
  { value: 'copywriter', label: 'Copywriter', description: 'Ad copy & content' },
  { value: 'strategist', label: 'Strategist', description: 'Campaign planning' },
  { value: 'analyst', label: 'Analyst', description: 'Performance insights' },
]

const COMMANDS = [
  { value: 'deep-research', label: 'deep-research', description: 'Research a topic in depth' },
  { value: 'summarize', label: 'summarize', description: 'Summarize the conversation' },
]

const TRIGGERS: TriggerConfig[] = [
  {
    char: '@',
    position: 'any',
    mode: 'dropdown',
    chipClassName: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
    onSearch: (q) => USERS.filter((u) => u.label.toLowerCase().includes(q.toLowerCase())),
  },
  {
    char: '/',
    position: 'start',
    mode: 'dropdown',
    chipStyle: 'inline',
    chipClassName: 'text-violet-700 dark:text-violet-400',
    onSearch: (q) => COMMANDS.filter((c) => c.label.toLowerCase().includes(q.toLowerCase())),
  },
]

const MIC_BUTTON_CLASS =
  'flex items-center justify-center rounded-full size-8 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors'

export function CompactPromptAreaExample() {
  const { segments, setSegments, submitted, promptRef, submit, reset } = useSubmittablePrompt()

  return (
    <div className="flex flex-col gap-2">
      <CompactPromptArea
        ref={promptRef}
        value={segments}
        onChange={setSegments}
        triggers={TRIGGERS}
        placeholder="Ask anything..."
        onSubmit={submit}
        onPlusClick={() => alert('Plus clicked')}
        beforeSubmitSlot={
          <button type="button" className={MIC_BUTTON_CLASS} aria-label="Voice input">
            <Mic className="size-4" />
          </button>
        }
      />
      <SubmittedPreview text={submitted?.text} onReset={reset} />
    </div>
  )
}

export const compactPromptAreaCode = `import { useCallback, useRef, useState } from 'react'
import { Mic, RotateCcw } from 'lucide-react'
import { CompactPromptArea } from '@/components/compact-prompt-area'
import { segmentsToPlainText } from '@/components/prompt-area-engine'
import type { Segment, TriggerConfig, PromptAreaHandle } from '@/components/types'

const USERS = [
  { value: 'copywriter', label: 'Copywriter', description: 'Ad copy & content' },
  { value: 'strategist', label: 'Strategist', description: 'Campaign planning' },
  { value: 'analyst', label: 'Analyst', description: 'Performance insights' },
]

const COMMANDS = [
  { value: 'deep-research', label: 'deep-research', description: 'Research a topic in depth' },
  { value: 'summarize', label: 'summarize', description: 'Summarize the conversation' },
]

// Suggestions whose label contains the typed text.
const matching = <T extends { label: string }>(items: T[], query: string) =>
  items.filter(({ label }) => label.toLowerCase().includes(query.toLowerCase()))

const triggers: TriggerConfig[] = [
  { char: '@', position: 'any', mode: 'dropdown', onSearch: (q) => matching(USERS, q) },
  { char: '/', position: 'start', mode: 'dropdown', chipStyle: 'inline', onSearch: (q) => matching(COMMANDS, q) },
]

function CompactPromptAreaExample() {
  const [segments, setSegments] = useState<Segment[]>([])
  // Snapshot of the last submission so Reset can restore it for another send.
  const [submitted, setSubmitted] = useState<Segment[] | null>(null)
  const promptRef = useRef<PromptAreaHandle>(null)

  const handleSubmit = useCallback((segs: Segment[]) => {
    const text = segmentsToPlainText(segs)
    if (!text.trim()) return
    sendMessage(text)
    setSubmitted(segs)
    promptRef.current?.clear()
    setSegments([])
  }, [])
  const reset = () => {
    if (submitted) setSegments(submitted)
    setSubmitted(null)
    promptRef.current?.focus()
  }

  return (
    <div className="flex flex-col gap-2">
      <CompactPromptArea
        ref={promptRef}
        value={segments}
        onChange={setSegments}
        triggers={triggers}
        placeholder="Ask anything..."
        onSubmit={handleSubmit}
        onPlusClick={() => console.log('Plus clicked')}
        beforeSubmitSlot={
          <button aria-label="Voice input">
            <Mic className="size-4" />
          </button>
        }
      />
      {submitted && (
        <div className="bg-muted/50 flex items-center justify-between rounded-lg border p-3 text-sm">
          <span className="text-muted-foreground">Submitted — clear to send again.</span>
          <button onClick={reset} className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs" aria-label="Reset">
            <RotateCcw className="size-3.5" /> Reset
          </button>
        </div>
      )}
    </div>
  )
}`
