'use client'

import { PromptArea, usePromptAreaState, usePromptHistory, text } from 'prompt-area'

const SENT = [[text('Summarize this thread')], [text('Draft a reply in a friendly tone')]]

export function PromptHistoryExample() {
  const { bind, clear } = usePromptAreaState()
  const history = usePromptHistory(bind, { initialEntries: SENT })

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border p-4">
        <PromptArea
          {...bind}
          onKeyDown={history.onKeyDown}
          onSubmit={(segments) => {
            history.add(segments)
            clear()
          }}
          placeholder="Press ↑ to bring back an earlier prompt..."
          minHeight={48}
        />
      </div>
      <div className="text-muted-foreground text-xs">
        prompts remembered: {history.entries.length}
      </div>
    </div>
  )
}

export const promptHistoryCode = `import { PromptArea } from '@/components/prompt-area'
import { usePromptAreaState } from '@/components/use-prompt-area-state'
import { usePromptHistory } from '@/components/use-prompt-history'

function Composer() {
  const { bind, clear } = usePromptAreaState()
  const history = usePromptHistory(bind)

  return (
    <PromptArea
      {...bind}
      onKeyDown={history.onKeyDown}
      onSubmit={(segments) => {
        sendMessage(segments)
        history.add(segments)
        clear()
      }}
      placeholder="Press ↑ to bring back an earlier prompt..."
    />
  )
}`
