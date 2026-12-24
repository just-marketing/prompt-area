'use client'

import { PromptArea, usePromptAreaState, mentionTrigger, type TriggerSuggestion } from 'prompt-area'

const SOURCES: TriggerSuggestion[] = [
  { value: 'user-ada', label: 'Ada', description: 'Engineering', group: 'People' },
  { value: 'user-grace', label: 'Grace', description: 'Research', group: 'People' },
  { value: 'file-roadmap', label: 'roadmap.md', description: 'docs/', group: 'Files' },
  { value: 'file-budget', label: 'budget.csv', description: 'finance/', group: 'Files' },
]

const TRIGGERS = [
  mentionTrigger({
    onSearch: (q) => SOURCES.filter((s) => s.label.toLowerCase().includes(q.toLowerCase())),
  }),
]

export function GroupedSuggestionsExample() {
  const { bind } = usePromptAreaState()
  return (
    <div className="rounded-lg border p-4">
      <PromptArea
        {...bind}
        triggers={TRIGGERS}
        placeholder="Type @ to mention a person or a file..."
        minHeight={48}
      />
    </div>
  )
}

export const groupedSuggestionsCode = `import { PromptArea } from '@/components/prompt-area'
import { usePromptAreaState } from '@/components/use-prompt-area-state'
import { mentionTrigger } from '@/components/trigger-presets'

// Keep the suggestions of one group together: a heading shows where the group changes.
const SOURCES = [
  { value: 'user-ada', label: 'Ada', description: 'Engineering', group: 'People' },
  { value: 'user-grace', label: 'Grace', description: 'Research', group: 'People' },
  { value: 'file-roadmap', label: 'roadmap.md', description: 'docs/', group: 'Files' },
  { value: 'file-budget', label: 'budget.csv', description: 'finance/', group: 'Files' },
]

const TRIGGERS = [
  mentionTrigger({
    onSearch: (q) => SOURCES.filter((s) => s.label.toLowerCase().includes(q.toLowerCase())),
  }),
]

function GroupedSuggestionsExample() {
  const { bind } = usePromptAreaState()
  return (
    <PromptArea
      {...bind}
      triggers={TRIGGERS}
      placeholder="Type @ to mention a person or a file..."
    />
  )
}`
