'use client'

import { useState } from 'react'
import {
  ActionBar,
  DictationControls,
  PromptArea,
  SendButton,
  usePromptAreaState,
  usePromptDictation,
} from 'prompt-area'

export function PromptDictationExample() {
  const { bind, clear, isEmpty } = usePromptAreaState()
  const [error, setError] = useState<string | null>(null)
  const dictation = usePromptDictation(bind, { onError: setError })

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border p-4">
        <PromptArea
          {...bind}
          onSubmit={clear}
          placeholder="Type, or press the microphone and speak..."
          minHeight={48}
        />
        <ActionBar
          right={
            <>
              <DictationControls dictation={dictation} />
              <SendButton empty={isEmpty} onSend={clear} />
            </>
          }
        />
      </div>
      {!dictation.isSupported && (
        <p className="text-muted-foreground text-xs">
          This browser has no speech recognition, so the microphone is hidden.
        </p>
      )}
      {error && (
        <p className="text-muted-foreground text-xs" role="status">
          {error === 'not-allowed'
            ? 'Allow the microphone for this site to dictate.'
            : `Dictation ended: ${error}`}
        </p>
      )}
    </div>
  )
}

export const promptDictationCode = `import { ActionBar } from '@/components/action-bar'
import { DictationControls } from '@/components/dictation-controls'
import { PromptArea } from '@/components/prompt-area'
import { usePromptAreaState } from '@/components/use-prompt-area-state'
import { usePromptDictation } from '@/components/use-prompt-dictation'

function Composer() {
  const { bind } = usePromptAreaState()
  const dictation = usePromptDictation(bind, {
    onError: (error) => showError(error), // e.g. 'not-allowed'
  })

  return (
    <div className="rounded-lg border p-4">
      <PromptArea {...bind} onSubmit={sendMessage} />
      {/* Hidden in browsers without speech recognition. */}
      <ActionBar right={<DictationControls dictation={dictation} />} />
    </div>
  )
}`
