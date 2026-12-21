import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { createRef, useState } from 'react'
import { PromptArea } from '../prompt-area'
import type { PromptAreaHandle, Segment, TriggerConfig } from '../types'
import { placeCursor, placeCursorAtEnd } from './test-helpers'

// Longer than the typing-group debounce so the group has closed.
const TYPING_PAUSE_MS = 500
const undoKey = { ctrlKey: true }
const redoKey = { ctrlKey: true, shiftKey: true }

type InsertChip = (chip: { trigger: string; value: string; displayText: string }) => void

type Setup = {
  editor: HTMLDivElement
  handle: PromptAreaHandle
  /** Latest value the host received through onChange. */
  value: () => Segment[]
  /** insertChip handed to the most recent callback/launch activation. */
  activated: () => InsertChip
}

function setup(): Setup {
  const ref = createRef<PromptAreaHandle>()
  let latest: Segment[] = []
  let insertChip: InsertChip | undefined
  const triggers: TriggerConfig[] = [
    {
      char: '@',
      position: 'any',
      mode: 'dropdown',
      onSearch: () => [{ value: 'alice', label: 'Alice' }],
    },
    { char: '#', position: 'any', mode: 'dropdown', resolveOnSpace: true },
    {
      char: '!',
      position: 'any',
      mode: 'callback',
      onActivate: (ctx) => void (insertChip = ctx.insertChip),
    },
    {
      char: '/',
      position: 'start',
      mode: 'launch',
      onActivate: (ctx) => void (insertChip = ctx.insertChip),
    },
  ]
  function Host() {
    const [value, setValue] = useState<Segment[]>([])
    return (
      <PromptArea
        ref={ref}
        value={value}
        markdown={false}
        triggers={triggers}
        onChange={(s) => {
          latest = s
          setValue(s)
        }}
      />
    )
  }
  render(<Host />)
  return {
    editor: screen.getByRole('textbox') as HTMLDivElement,
    handle: ref.current!,
    value: () => latest,
    activated: () => insertChip!,
  }
}

const type = (editor: HTMLElement, text: string) =>
  act(() => {
    editor.textContent = text
    placeCursorAtEnd(editor)
    fireEvent.input(editor)
  })

const press = (editor: HTMLElement, key: string, init: KeyboardEventInit = {}) =>
  act(() => {
    fireEvent.keyDown(editor, { key, ...init })
  })

const hasChip = (editor: HTMLElement) => editor.querySelector('[data-chip-trigger]') !== null
const pause = () => act(() => void vi.advanceTimersByTime(TYPING_PAUSE_MS))

type Insertion = {
  name: string
  /** Types the draft and leaves the editor ready for the insertion. */
  draft: (s: Setup) => void
  insert: (s: Setup) => void
  before: string
  after: string
}

const chip = { trigger: '@', value: 'bob', displayText: 'Bob' }

const insertions: Insertion[] = [
  {
    name: 'picking a trigger suggestion',
    draft: ({ editor }) => {
      type(editor, 'hi ')
      type(editor, 'hi @al')
    },
    insert: ({ editor }) => press(editor, 'Enter'),
    before: 'hi @al',
    after: 'hi @Alice ',
  },
  {
    name: 'auto-resolving a trigger on space',
    draft: ({ editor }) => {
      type(editor, 'hi ')
      type(editor, 'hi #tag')
    },
    insert: ({ editor }) => press(editor, ' '),
    before: 'hi #tag',
    after: 'hi #tag ',
  },
  {
    name: 'a callback trigger insertChip',
    draft: ({ editor }) => {
      type(editor, 'hi ')
      type(editor, 'hi !')
    },
    insert: (s) => act(() => s.activated()(chip)),
    before: 'hi !',
    after: 'hi !Bob ',
  },
  {
    name: 'a launch trigger insertChip',
    draft: ({ editor }) => {
      type(editor, 'hel')
      type(editor, 'hello')
      placeCursor(editor, 0)
      press(editor, '/')
    },
    insert: (s) => act(() => s.activated()(chip)),
    before: 'hello',
    after: '/Bob hello',
  },
  {
    name: 'handle.insertChip',
    draft: ({ editor }) => {
      type(editor, 'hel')
      type(editor, 'hello')
    },
    insert: ({ handle }) => act(() => handle.insertChip(chip)),
    before: 'hello',
    after: 'hello@Bob ',
  },
  {
    name: 'handle.setText',
    draft: ({ editor }) => {
      type(editor, 'hel')
      type(editor, 'hello')
    },
    insert: ({ handle }) => act(() => handle.setText('template')),
    before: 'hello',
    after: 'template',
  },
  {
    name: 'handle.appendText',
    draft: ({ editor }) => {
      type(editor, 'hel')
      type(editor, 'hello')
    },
    insert: ({ handle }) => act(() => handle.appendText(' world')),
    before: 'hello',
    after: 'hello world',
  },
]

describe('undo boundaries for user-intent insertions', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  for (const { name, draft, insert, before, after } of insertions) {
    for (const paused of [false, true]) {
      it(`${name} is one undo step (${paused ? 'after' : 'within'} the typing pause)`, () => {
        const s = setup()
        draft(s)
        if (paused) pause()

        insert(s)
        expect(s.editor.textContent).toBe(after)

        // Undo restores exactly the state before the insertion, typing intact.
        press(s.editor, 'z', undoKey)
        expect(s.editor.textContent).toBe(before)
        expect(hasChip(s.editor)).toBe(false)

        press(s.editor, 'z', redoKey)
        expect(s.editor.textContent).toBe(after)

        // The typing group is still its own step beneath the insertion.
        press(s.editor, 'z', undoKey)
        press(s.editor, 'z', undoKey)
        expect(s.editor.textContent).toBe('')
      })
    }
  }
})

describe('a typing group with no net change adds no undo entry', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  for (const paused of [false, true]) {
    it(`type, delete, then a structural edit is one undo step (${paused ? 'after' : 'within'} the typing pause)`, () => {
      const s = setup()
      type(s.editor, 'hello')
      pause()
      // Net change nothing: the group base is content-equal to the snapshot
      // the structural edit takes next.
      type(s.editor, 'hellox')
      type(s.editor, 'hello')
      if (paused) pause()

      act(() => s.handle.appendText(' world'))
      expect(s.editor.textContent).toBe('hello world')

      press(s.editor, 'z', undoKey)
      expect(s.editor.textContent).toBe('hello')
      // One more press reaches the previous real state, not a no-op copy.
      press(s.editor, 'z', undoKey)
      expect(s.editor.textContent).toBe('')
    })
  }
})

describe('handle.clear is a history reset, like assigning a textarea value', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  for (const paused of [false, true]) {
    it(`Ctrl+Z after clear never resurrects the sent text (${paused ? 'after' : 'within'} the typing pause)`, () => {
      const s = setup()
      type(s.editor, 'hel')
      pause()
      type(s.editor, 'hello')
      if (paused) pause()

      act(() => s.handle.clear())
      expect(s.editor.textContent).toBe('')

      // A late typing-group timer must not push a stale entry either.
      pause()
      press(s.editor, 'z', undoKey)
      expect(s.editor.textContent).toBe('')
      press(s.editor, 'z', redoKey)
      expect(s.editor.textContent).toBe('')
      expect(s.value()).toEqual([])
    })
  }

  it('starts a fresh history for what is typed after clear', () => {
    const s = setup()
    type(s.editor, 'sent')
    act(() => s.handle.clear())

    type(s.editor, 'next')
    press(s.editor, 'z', undoKey)
    expect(s.editor.textContent).toBe('')
    press(s.editor, 'z', undoKey)
    expect(s.editor.textContent).toBe('')
  })
})
