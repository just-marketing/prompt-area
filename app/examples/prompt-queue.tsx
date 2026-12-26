'use client'

import { useEffect, useState } from 'react'
import {
  ActionBar,
  PromptArea,
  PromptQueue,
  SendButton,
  segmentsToPlainText,
  text,
  usePromptAreaState,
  usePromptQueue,
} from 'prompt-area'

const ANSWER_MS = 5000
const SAMPLES = ['Plan a trip to Lisbon', 'Make it three days', 'Add a day at the beach']

export function PromptQueueExample() {
  const { bind, clear, isEmpty } = usePromptAreaState()
  const [prompt, setPrompt] = useState<string | null>(null)
  const [samples, setSamples] = useState(0)
  const busy = prompt !== null
  const queue = usePromptQueue({
    busy,
    onSend: (segments) => setPrompt(segmentsToPlainText(segments)),
    onStop: () => setPrompt(null),
  })

  // Stands in for the AI: every answer takes five seconds.
  useEffect(() => {
    if (prompt === null) return
    const timer = setTimeout(() => setPrompt(null), ANSWER_MS)
    return () => clearTimeout(timer)
  }, [prompt])

  const send = () => {
    queue.submit(bind.value)
    clear()
  }

  const sendSample = () => {
    queue.submit([text(SAMPLES[samples % SAMPLES.length])])
    setSamples(samples + 1)
  }

  return (
    <div>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground line-clamp-2" aria-live="polite">
          {busy
            ? `Answering "${prompt}"...`
            : 'Send a message, then send more while it is answered.'}
        </p>
        <button
          type="button"
          onClick={sendSample}
          className="hover:bg-accent shrink-0 cursor-pointer rounded-full border px-3 py-1 transition-colors">
          {busy ? 'Queue another' : 'Send an example'}
        </button>
      </div>
      <PromptQueue queue={queue} />
      <div className="rounded-xl border p-4">
        <PromptArea
          {...bind}
          onSubmit={send}
          onEscape={queue.stop}
          placeholder={busy ? 'Queue the next message...' : 'Ask anything...'}
          minHeight={48}
        />
        <ActionBar
          right={<SendButton busy={busy} empty={isEmpty} onSend={send} onStop={queue.stop} />}
        />
      </div>
    </div>
  )
}

export const promptQueueCode = `import { useChat } from '@ai-sdk/react'
import { ActionBar } from '@/components/action-bar'
import { PromptArea } from '@/components/prompt-area'
import { segmentsToPlainText } from '@/components/prompt-area-engine'
import { PromptQueue } from '@/components/prompt-queue'
import { SendButton } from '@/components/send-button'
import { usePromptAreaState } from '@/components/use-prompt-area-state'
import { usePromptQueue } from '@/components/use-prompt-queue'

function Composer() {
  const { bind, clear, isEmpty } = usePromptAreaState()
  const { status, sendMessage, stop } = useChat()
  const busy = status === 'submitted' || status === 'streaming'
  const queue = usePromptQueue({
    busy,
    paused: status === 'error', // don't send the next message after a failed answer
    onSend: (segments) => sendMessage({ text: segmentsToPlainText(segments) }),
    onStop: stop,
  })

  const send = () => {
    queue.submit(bind.value) // sent now, or queued while busy
    clear()
  }

  return (
    <div>
      <PromptQueue queue={queue} />
      <div className="rounded-xl border p-4">
        <PromptArea {...bind} onSubmit={send} onEscape={queue.stop} />
        <ActionBar
          right={<SendButton busy={busy} empty={isEmpty} onSend={send} onStop={queue.stop} />}
        />
      </div>
    </div>
  )
}`
