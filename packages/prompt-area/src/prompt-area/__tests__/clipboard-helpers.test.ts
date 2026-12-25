import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  serializeFragmentToPlainText,
  serializeFragmentToSegments,
  rememberCopiedSegments,
  recallCopiedSegments,
  forgetCopiedSegments,
  insertSegmentsAtCursor,
} from '../clipboard-helpers'
import type { Segment } from '../types'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeFragment(): DocumentFragment {
  return document.createDocumentFragment()
}

type ChipExtras = {
  value?: string
  chipAutoResolved?: 'true'
  chipData?: string
}

function makeChipEl(trigger: string, display: string, extras: ChipExtras = {}): HTMLSpanElement {
  const chip = document.createElement('span')
  chip.dataset.chipTrigger = trigger
  chip.dataset.chipDisplay = display
  chip.dataset.chipValue = extras.value ?? display
  if (extras.chipAutoResolved !== undefined) chip.dataset.chipAutoResolved = extras.chipAutoResolved
  if (extras.chipData !== undefined) chip.dataset.chipData = extras.chipData
  chip.contentEditable = 'false'
  chip.textContent = trigger + display
  return chip
}

function makeEditor(): HTMLDivElement {
  const editor = document.createElement('div')
  editor.contentEditable = 'true'
  document.body.appendChild(editor)
  return editor
}

function placeCursor(node: Node, offset: number): void {
  const sel = window.getSelection()
  if (!sel) throw new Error('no selection')
  const range = document.createRange()
  range.setStart(node, offset)
  range.collapse(true)
  sel.removeAllRanges()
  sel.addRange(range)
}

beforeEach(() => {
  document.body.innerHTML = ''
})

// ---------------------------------------------------------------------------
// serializeFragmentToPlainText
// ---------------------------------------------------------------------------

describe('serializeFragmentToPlainText', () => {
  it('returns empty string for an empty fragment', () => {
    expect(serializeFragmentToPlainText(makeFragment())).toBe('')
  })

  it('serializes plain text', () => {
    const fragment = makeFragment()
    fragment.appendChild(document.createTextNode('hello'))
    expect(serializeFragmentToPlainText(fragment)).toBe('hello')
  })

  it('serializes a chip as trigger + display', () => {
    const fragment = makeFragment()
    fragment.appendChild(makeChipEl('@', 'Alice'))
    expect(serializeFragmentToPlainText(fragment)).toBe('@Alice')
  })

  it('converts BR elements to newlines', () => {
    const fragment = makeFragment()
    fragment.appendChild(document.createTextNode('a'))
    fragment.appendChild(document.createElement('br'))
    fragment.appendChild(document.createTextNode('b'))
    expect(serializeFragmentToPlainText(fragment)).toBe('a\nb')
  })

  it('mixes text, chips, and newlines', () => {
    const fragment = makeFragment()
    fragment.appendChild(document.createTextNode('hi '))
    fragment.appendChild(makeChipEl('@', 'Bob'))
    fragment.appendChild(document.createTextNode(' and '))
    fragment.appendChild(makeChipEl('#', 'readme'))
    expect(serializeFragmentToPlainText(fragment)).toBe('hi @Bob and #readme')
  })

  it('falls back to textContent when chip lacks a chipDisplay attribute', () => {
    const fragment = makeFragment()
    const chip = document.createElement('span')
    chip.dataset.chipTrigger = '@'
    chip.textContent = '@Ghost'
    fragment.appendChild(chip)
    expect(serializeFragmentToPlainText(fragment)).toBe('@@Ghost')
  })

  it('recurses into nested wrapper elements', () => {
    const fragment = makeFragment()
    const wrapper = document.createElement('span')
    wrapper.appendChild(document.createTextNode('bold'))
    fragment.appendChild(wrapper)
    expect(serializeFragmentToPlainText(fragment)).toBe('bold')
  })
})

// ---------------------------------------------------------------------------
// serializeFragmentToSegments
// ---------------------------------------------------------------------------

describe('serializeFragmentToSegments', () => {
  it('returns empty array for an empty fragment', () => {
    expect(serializeFragmentToSegments(makeFragment())).toEqual([])
  })

  it('produces a text segment for plain text', () => {
    const fragment = makeFragment()
    fragment.appendChild(document.createTextNode('hello'))
    expect(serializeFragmentToSegments(fragment)).toEqual([{ type: 'text', text: 'hello' }])
  })

  it('skips empty text nodes', () => {
    const fragment = makeFragment()
    fragment.appendChild(document.createTextNode(''))
    fragment.appendChild(document.createTextNode('hi'))
    expect(serializeFragmentToSegments(fragment)).toEqual([{ type: 'text', text: 'hi' }])
  })

  it('produces a chip segment preserving trigger, value, displayText', () => {
    const fragment = makeFragment()
    const chip = makeChipEl('@', 'Alice', { value: 'alice-id-1' })
    fragment.appendChild(chip)
    expect(serializeFragmentToSegments(fragment)).toEqual([
      {
        type: 'chip',
        trigger: '@',
        value: 'alice-id-1',
        displayText: 'Alice',
      },
    ])
  })

  it('preserves autoResolved flag when set', () => {
    const fragment = makeFragment()
    const chip = makeChipEl('#', 'readme', { value: 'readme', chipAutoResolved: 'true' })
    fragment.appendChild(chip)
    expect(serializeFragmentToSegments(fragment)).toEqual([
      {
        type: 'chip',
        trigger: '#',
        value: 'readme',
        displayText: 'readme',
        autoResolved: true,
      },
    ])
  })

  it('parses chipData from JSON when present', () => {
    const fragment = makeFragment()
    const chip = makeChipEl('@', 'Alice', { value: 'a1', chipData: '{"role":"admin"}' })
    fragment.appendChild(chip)
    const segments = serializeFragmentToSegments(fragment)
    expect(segments).toHaveLength(1)
    expect(segments[0]).toMatchObject({
      type: 'chip',
      trigger: '@',
      value: 'a1',
      displayText: 'Alice',
      data: { role: 'admin' },
    })
  })

  it('converts BR to newline text segment', () => {
    const fragment = makeFragment()
    fragment.appendChild(document.createElement('br'))
    expect(serializeFragmentToSegments(fragment)).toEqual([{ type: 'text', text: '\n' }])
  })

  it('skips chips missing the trigger attribute', () => {
    const fragment = makeFragment()
    const broken = document.createElement('span')
    // No dataset.chipTrigger, so isChipElement returns false — recurses
    broken.textContent = 'fallback'
    fragment.appendChild(broken)
    expect(serializeFragmentToSegments(fragment)).toEqual([{ type: 'text', text: 'fallback' }])
  })

  it('silently drops a chip element with trigger but missing chipValue', () => {
    // isChipElement returns true (dataset.chipTrigger is set), but the
    // `trigger && chipValue !== undefined && display` guard fails. The chip
    // is dropped without falling back to text — exercises the guard's else path.
    const fragment = makeFragment()
    const incomplete = document.createElement('span')
    incomplete.dataset.chipTrigger = '@'
    incomplete.dataset.chipDisplay = 'Alice'
    // intentionally no chipValue
    incomplete.textContent = '@Alice'
    fragment.appendChild(incomplete)
    expect(serializeFragmentToSegments(fragment)).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// rememberCopiedSegments / recallCopiedSegments
// ---------------------------------------------------------------------------

describe('remembering the latest copy', () => {
  const chips: Segment[] = [
    { type: 'text', text: 'Hi ' },
    { type: 'chip', trigger: '@', value: 'v1', displayText: 'Alice', data: { role: 'admin' } },
    { type: 'chip', trigger: '#', value: 'readme', displayText: 'readme', autoResolved: true },
  ]
  const plain = 'Hi @Alice#readme'

  it('returns the copied segments for the matching reference, more than once', () => {
    const reference = rememberCopiedSegments(chips, plain)
    expect(recallCopiedSegments(reference, plain)).toEqual(chips)
    expect(recallCopiedSegments(reference, plain)).toEqual(chips)
  })

  it('creates an opaque reference that differs for every copy', () => {
    const first = rememberCopiedSegments(chips, plain)
    const second = rememberCopiedSegments(chips, plain)
    expect(first).toMatch(/^[0-9a-f]{32}$/)
    expect(second).not.toBe(first)
  })

  it('works without crypto.randomUUID', () => {
    const { crypto } = globalThis
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array<ArrayBuffer>) => crypto.getRandomValues(bytes),
    })
    expect(rememberCopiedSegments(chips, plain)).toMatch(/^[0-9a-f]{32}$/)
    vi.unstubAllGlobals()
  })

  it('keeps only the latest copy', () => {
    const first = rememberCopiedSegments(chips, plain)
    rememberCopiedSegments(chips, plain)
    expect(recallCopiedSegments(first, plain)).toBeNull()
  })

  it('returns null once the copy is forgotten', () => {
    const reference = rememberCopiedSegments(chips, plain)
    forgetCopiedSegments()
    expect(recallCopiedSegments(reference, plain)).toBeNull()
  })

  it('returns null for anything other than the reference', () => {
    rememberCopiedSegments(chips, plain)
    expect(recallCopiedSegments('', plain)).toBeNull()
    expect(recallCopiedSegments(JSON.stringify(chips), plain)).toBeNull()
  })

  it('returns null when the plain text is not the one that was copied', () => {
    const reference = rememberCopiedSegments(chips, plain)
    expect(recallCopiedSegments(reference, 'something else')).toBeNull()
  })

  it('accepts whitespace that the system clipboard rewrote', () => {
    const reference = rememberCopiedSegments(chips, 'a\u00a0b\nc')
    expect(recallCopiedSegments(reference, 'a b\r\nc')).toEqual(chips)
  })

  it('is unaffected by later changes to the source or to a recalled copy', () => {
    const data = { role: 'admin' }
    const source: Segment[] = [
      { type: 'chip', trigger: '@', value: 'v1', displayText: 'Alice', data },
    ]
    const reference = rememberCopiedSegments(source, '@Alice')
    data.role = 'changed'

    const first = recallCopiedSegments(reference, '@Alice')
    expect(first).toEqual([
      { type: 'chip', trigger: '@', value: 'v1', displayText: 'Alice', data: { role: 'admin' } },
    ])
    first!.length = 0
    expect(recallCopiedSegments(reference, '@Alice')).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// insertSegmentsAtCursor
// ---------------------------------------------------------------------------

describe('insertSegmentsAtCursor', () => {
  it('appends pasted segments when there is no selection', () => {
    const editor = makeEditor()
    window.getSelection()?.removeAllRanges()
    const current: Segment[] = [{ type: 'text', text: 'hello' }]
    const pasted: Segment[] = [{ type: 'text', text: ' world' }]
    expect(insertSegmentsAtCursor(current, pasted, editor)).toEqual([
      { type: 'text', text: 'hello' },
      { type: 'text', text: ' world' },
    ])
  })

  it('inserts pasted segments at the cursor offset within a single text segment', () => {
    const editor = makeEditor()
    const text = document.createTextNode('hello world')
    editor.appendChild(text)
    placeCursor(text, 5)

    const current: Segment[] = [{ type: 'text', text: 'hello world' }]
    const pasted: Segment[] = [{ type: 'text', text: ' NEW' }]
    const result = insertSegmentsAtCursor(current, pasted, editor)
    expect(result).toEqual([{ type: 'text', text: 'hello NEW world' }])
  })

  it('inserts pasted segments at a boundary between two text segments', () => {
    const editor = makeEditor()
    const first = document.createTextNode('hello')
    const second = document.createTextNode(' world')
    editor.appendChild(first)
    editor.appendChild(second)
    placeCursor(second, 0)

    const current: Segment[] = [
      { type: 'text', text: 'hello' },
      { type: 'text', text: ' world' },
    ]
    const pasted: Segment[] = [{ type: 'text', text: ' NEW' }]
    const result = insertSegmentsAtCursor(current, pasted, editor)
    expect(result).toEqual([{ type: 'text', text: 'hello NEW world' }])
  })

  it('inserts at the beginning when cursor is at offset 0', () => {
    const editor = makeEditor()
    const text = document.createTextNode('abc')
    editor.appendChild(text)
    placeCursor(text, 0)

    const result = insertSegmentsAtCursor(
      [{ type: 'text', text: 'abc' }],
      [{ type: 'text', text: 'X' }],
      editor,
    )
    expect(result).toEqual([{ type: 'text', text: 'Xabc' }])
  })

  it('inserts at the end when cursor is at the final offset', () => {
    const editor = makeEditor()
    const text = document.createTextNode('abc')
    editor.appendChild(text)
    placeCursor(text, 3)

    const result = insertSegmentsAtCursor(
      [{ type: 'text', text: 'abc' }],
      [{ type: 'text', text: 'Z' }],
      editor,
    )
    expect(result).toEqual([{ type: 'text', text: 'abcZ' }])
  })

  it('preserves chip segments that flank the insertion point', () => {
    const editor = makeEditor()
    const before = document.createTextNode('a ')
    const chip = makeChipEl('@', 'Bob') // 4 chars
    const after = document.createTextNode(' c')
    editor.appendChild(before)
    editor.appendChild(chip)
    editor.appendChild(after)
    placeCursor(after, 0) // right after the chip, offset 6 in plain text

    const current: Segment[] = [
      { type: 'text', text: 'a ' },
      { type: 'chip', trigger: '@', value: 'bob', displayText: 'Bob' },
      { type: 'text', text: ' c' },
    ]
    const pasted: Segment[] = [{ type: 'text', text: '!' }]
    const result = insertSegmentsAtCursor(current, pasted, editor)

    // Exact shape: text, chip, pasted-text-merged-with-trailing-text.
    expect(result).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'chip', trigger: '@', value: 'bob', displayText: 'Bob' },
      { type: 'text', text: '! c' },
    ])
  })
})
