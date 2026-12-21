import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { useState } from 'react'
import { PromptArea } from '../prompt-area'
import { segmentsToPlainText } from '../prompt-area-engine'
import type { Segment } from '../types'
import { undoKey, redoKey, type, press, pause } from './test-helpers'
import { setCursorAtOffset } from '../cursor-helpers'

function setup() {
  let latest: Segment[] = []
  function Host() {
    const [value, setValue] = useState<Segment[]>([])
    return (
      <PromptArea
        value={value}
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
    text: () => segmentsToPlainText(latest),
  }
}

type Setup = ReturnType<typeof setup>

type ListEdit = {
  name: string
  draft: string
  caret?: number
  key: string
  keyInit?: KeyboardEventInit
  after: string
}

const listEdits: ListEdit[] = [
  {
    name: 'bullet continuation on Enter',
    draft: '• one',
    key: 'Enter',
    after: '• one\n• ',
  },
  {
    name: 'numbered continuation on Enter',
    draft: '1. one',
    key: 'Enter',
    after: '1. one\n2. ',
  },
  {
    name: 'exiting a list on Enter at an empty item',
    draft: '• one\n• ',
    key: 'Enter',
    after: '• one\n',
  },
  {
    name: 'removing the prefix on Backspace',
    draft: '• one',
    caret: 2,
    key: 'Backspace',
    after: 'one',
  },
  {
    name: 'indenting on Tab',
    draft: '• a\n• b',
    key: 'Tab',
    after: '• a\n  • b',
  },
  {
    name: 'outdenting on Shift+Tab',
    draft: '• a\n  • b',
    key: 'Tab',
    keyInit: { shiftKey: true },
    after: '• a\n• b',
  },
  {
    name: 'indenting a numbered item (renumbers the list)',
    draft: '1. a\n2. b\n3. c',
    caret: 9,
    key: 'Tab',
    after: '1. a\n  1. b\n2. c',
  },
  {
    name: 'outdenting a numbered item (renumbers the list)',
    draft: '1. a\n  1. b\n2. c',
    caret: 11,
    key: 'Tab',
    keyInit: { shiftKey: true },
    after: '1. a\n2. b\n3. c',
  },
]

const noOps: ListEdit[] = [
  {
    name: 'Tab on the first item (max depth)',
    draft: '• one',
    key: 'Tab',
    after: '• one',
  },
  {
    name: 'Shift+Tab at the top level',
    draft: '• one',
    key: 'Tab',
    keyInit: { shiftKey: true },
    after: '• one',
  },
  {
    name: 'Backspace away from the item start',
    draft: '• one',
    key: 'Backspace',
    after: '• one',
  },
]

const draftIn = (s: Setup, { draft, caret }: ListEdit) => {
  type(s.editor, draft.slice(0, 2))
  type(s.editor, draft)
  if (caret !== undefined) act(() => setCursorAtOffset(s.editor, caret))
}

describe('undo boundaries for list edits', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  for (const edit of listEdits) {
    for (const paused of [false, true]) {
      it(`${edit.name} is one undo step (${paused ? 'after' : 'within'} the typing pause)`, () => {
        const s = setup()
        draftIn(s, edit)
        if (paused) pause()

        press(s.editor, edit.key, edit.keyInit)
        expect(s.text()).toBe(edit.after)

        press(s.editor, 'z', undoKey)
        expect(s.text()).toBe(edit.draft)

        press(s.editor, 'z', redoKey)
        expect(s.text()).toBe(edit.after)

        // The typing group is still its own step beneath the edit.
        press(s.editor, 'z', undoKey)
        press(s.editor, 'z', undoKey)
        expect(s.text()).toBe('')
      })
    }
  }

  for (const edit of noOps) {
    it(`${edit.name} does not push an undo step`, () => {
      const s = setup()
      draftIn(s, edit)

      press(s.editor, edit.key, edit.keyInit)
      expect(s.text()).toBe(edit.after)

      // The first undo goes straight to the typing, not to a phantom step.
      press(s.editor, 'z', undoKey)
      expect(s.text()).toBe('')
    })
  }
})
