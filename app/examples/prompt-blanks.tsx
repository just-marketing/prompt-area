'use client'

import { useState } from 'react'
import {
  ActionBar,
  PromptArea,
  SendButton,
  segmentsToPlainText,
  text,
  usePromptAreaState,
  usePromptBlanks,
} from 'prompt-area'
import { BlanksHint } from './blanks-hint'

const TEMPLATES = [
  {
    label: 'Launch email',
    text: 'Write a {{tone}} launch email about {{product}} for {{audience}}.',
  },
  { label: 'Compare', text: 'Compare {{first option}} with {{second option}} in a table.' },
]

export function PromptBlanksExample() {
  const { bind, clear, isEmpty } = usePromptAreaState({
    initialValue: [text(TEMPLATES[0].text)],
  })
  const blanks = usePromptBlanks(bind)
  const [sent, setSent] = useState<string | null>(null)

  const send = () => {
    // Go to the next blank instead of sending an unfinished prompt.
    if (blanks.selectNext()) return
    setSent(segmentsToPlainText(bind.value))
    clear()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        {TEMPLATES.map(({ label, text: template }) => (
          <button
            key={label}
            type="button"
            onClick={() => blanks.setTemplate(template)}
            className="hover:bg-accent cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors">
            {label}
          </button>
        ))}
      </div>
      <div className="group/composer rounded-lg border p-4">
        <PromptArea
          {...bind}
          onKeyDown={blanks.onKeyDown}
          onSubmit={send}
          placeholder="Pick a prompt above..."
          minHeight={48}
        />
        <ActionBar
          left={<BlanksHint blanks={blanks} />}
          right={<SendButton empty={isEmpty} onSend={send} />}
        />
      </div>
      {sent && <p className="text-muted-foreground text-xs">Sent: {sent}</p>}
    </div>
  )
}

export const promptBlanksCode = `import { PromptArea } from '@/components/prompt-area'
import { usePromptAreaState } from '@/components/use-prompt-area-state'
import { usePromptBlanks } from '@/components/use-prompt-blanks'

function Composer() {
  const { bind, clear } = usePromptAreaState()
  const blanks = usePromptBlanks(bind)

  return (
    <>
      <button
        onClick={() =>
          blanks.setTemplate('Write a {{tone}} launch email about {{product}} for {{audience}}.')
        }>
        Launch email
      </button>
      <PromptArea
        {...bind}
        onKeyDown={blanks.onKeyDown}
        onSubmit={(segments) => {
          // Go to the next blank instead of sending an unfinished prompt.
          if (blanks.selectNext()) return
          sendMessage(segments)
          clear()
        }}
      />
      {/* Say what to do next, so that nobody has to guess. */}
      {blanks.active ? (
        <p>Type to fill in {blanks.active}, Tab for the next</p>
      ) : (
        blanks.names.length > 0 && <p>Click a blank and type</p>
      )}
    </>
  )
}`
