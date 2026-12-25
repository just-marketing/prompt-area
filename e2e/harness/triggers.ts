import {
  callbackTrigger,
  commandTrigger,
  hashtagTrigger,
  mentionTrigger,
  type TriggerConfig,
  type TriggerSuggestion,
} from 'prompt-area'

const people: TriggerSuggestion[] = [
  { value: 'anna', label: 'Anna Petrova', description: 'Design', group: 'People', data: { id: 1 } },
  { value: 'boris', label: 'Boris Ivanov', description: 'Sales', group: 'People', data: { id: 2 } },
  { value: 'report', label: 'report.pdf', group: 'Files', data: { id: 3 } },
  { value: 'notes', label: 'notes.md', group: 'Files', data: { id: 4 } },
]

const cities = ['Paris', 'Prague', 'Porto', 'Sofia', 'Seoul', 'Vienna']

function matching(items: TriggerSuggestion[], query: string) {
  return items.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()))
}

function toSuggestions(labels: string[]): TriggerSuggestion[] {
  return labels.map((label) => ({ value: label.toLowerCase(), label }))
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * One trigger for each behavior:
 *   @  mentions, in groups; clicking a chip reopens the list
 *   /  commands, only at the start of a line
 *   #  tags, which also become chips on Space
 *   +  cities from a slow search, where a short query answers last
 *   !  opens something outside the editor
 *   ~  runs a callback after the character is typed
 */
export function createTriggers(log: (name: string, detail?: unknown) => void): TriggerConfig[] {
  return [
    mentionTrigger({ reopenOnChipClick: true, onSearch: (query) => matching(people, query) }),
    commandTrigger({
      position: 'start',
      onSearch: (query) => matching(toSuggestions(['summarize', 'translate']), query),
    }),
    hashtagTrigger({ onSearch: (query) => matching(toSuggestions(['bug', 'idea']), query) }),
    {
      char: '+',
      position: 'any',
      mode: 'dropdown',
      emptyMessage: 'No such city',
      onSearch: async (query) => {
        await wait(query.length === 1 ? 400 : 50)
        if (query === 'fail') throw new Error('Search is down')
        return matching(toSuggestions(cities), query)
      },
      onSearchError: () => log('searchError'),
    },
    {
      char: '!',
      position: 'any',
      mode: 'launch',
      onActivate: ({ text, cursorPosition, insertChip }) => {
        log('launch', { text, cursorPosition })
        insertChip({ trigger: '!', value: 'picked', displayText: 'picked' })
      },
    },
    callbackTrigger({
      char: '~',
      onActivate: ({ text }) => log('callback', text),
    }),
  ]
}
