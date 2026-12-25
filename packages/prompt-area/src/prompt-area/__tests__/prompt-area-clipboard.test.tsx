import { useEffect, useState } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { PromptArea } from '../prompt-area'
import type { PromptAreaProps, Segment, TriggerConfig } from '../types'

const CHIP_COPY: Segment[] = [
  { type: 'text', text: 'Hi ' },
  { type: 'chip', trigger: '@', value: 'user_1', displayText: 'Alice', data: { team: 'core' } },
  { type: 'text', text: ' bye' },
]
const PLAIN_COPY = 'Hi @Alice bye'
const SEGMENTS_TYPE = 'text/prompt-area-segments'

/** Stand-in for DataTransfer, which jsdom does not implement. */
function makeTransfer(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial))
  return {
    files: [] as File[],
    items: [] as DataTransferItem[],
    getData: (type: string) => store.get(type) ?? '',
    setData: (type: string, value: string) => void store.set(type, value),
    clearData: () => store.clear(),
    entries: () => Object.fromEntries(store),
  }
}
type Transfer = ReturnType<typeof makeTransfer>

const values: Record<string, Segment[]> = {}

function Editor({
  name,
  initial = [],
  ...props
}: { name: string; initial?: Segment[] } & Partial<PromptAreaProps>) {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    values[name] = value
  }, [name, value])
  return (
    <PromptArea
      {...props}
      aria-label={name}
      value={value}
      onChange={(segments) => {
        props.onChange?.(segments)
        setValue(segments)
      }}
    />
  )
}

const editor = (name: string) => screen.getByRole('textbox', { name })
const chipIn = (name: string) => editor(name).querySelector('.prompt-area-chip')!

function selectAll(node: Node) {
  window.getSelection()!.selectAllChildren(node)
}

function clipboardEvent(type: 'copy' | 'cut' | 'paste', target: Element, clipboardData: Transfer) {
  act(() => {
    fireEvent[type](target, { clipboardData })
  })
  return clipboardData
}

function copyAll(name: string) {
  selectAll(editor(name))
  return clipboardEvent('copy', editor(name), makeTransfer())
}

function pasteOver(name: string, clipboard: Transfer) {
  selectAll(editor(name))
  clipboardEvent('paste', editor(name), clipboard)
}

function dragStart(target: Node, dataTransfer: Transfer) {
  const event = createEvent.dragStart(target)
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  act(() => {
    fireEvent(target, event)
  })
}

beforeEach(() => {
  window.getSelection()!.removeAllRanges()
})

describe('copying chips', () => {
  it('writes the plain text and an opaque reference, and no chip fields', () => {
    render(<Editor name="a" initial={CHIP_COPY} />)
    expect(copyAll('a').entries()).toEqual({
      'text/plain': PLAIN_COPY,
      [SEGMENTS_TYPE]: expect.stringMatching(/^[0-9a-f]{32}$/),
    })
  })

  it('restores chips with their data in another PromptArea on the page', () => {
    const onPaste = vi.fn()
    const onChipAdd = vi.fn()
    render(
      <>
        <Editor name="a" initial={CHIP_COPY} />
        <Editor name="b" onPaste={onPaste} onChipAdd={onChipAdd} />
      </>,
    )
    pasteOver('b', copyAll('a'))

    expect(values.b).toEqual(CHIP_COPY)
    expect(onPaste).toHaveBeenCalledWith({ segments: CHIP_COPY, source: 'internal' })
    expect(onChipAdd).toHaveBeenCalledWith(CHIP_COPY[1])
  })

  it('gives every paste its own data object', () => {
    const received: { team: string }[] = []
    render(
      <>
        <Editor name="a" initial={CHIP_COPY} />
        <Editor
          name="b"
          onChipAdd={(chip) => {
            const data = chip.data as { team: string }
            received.push({ ...data })
            data.team = 'changed'
          }}
        />
      </>,
    )
    const clipboard = copyAll('a')
    pasteOver('b', clipboard)
    pasteOver('b', clipboard)
    expect(received).toEqual([{ team: 'core' }, { team: 'core' }])
  })

  it('restores a cut chip', () => {
    render(<Editor name="a" initial={CHIP_COPY} />)
    selectAll(editor('a'))
    const clipboard = clipboardEvent('cut', editor('a'), makeTransfer())
    expect(values.a).toEqual([])
    pasteOver('a', clipboard)
    expect(values.a).toEqual(CHIP_COPY)
  })

  it.each([
    ['segment JSON', JSON.stringify(CHIP_COPY)],
    ['an unknown reference', '0123456789abcdef0123456789abcdef'],
  ])('pastes plain text when the segments type holds %s', (_, content) => {
    const onPaste = vi.fn()
    const onChipAdd = vi.fn()
    render(<Editor name="b" onPaste={onPaste} onChipAdd={onChipAdd} />)
    pasteOver('b', makeTransfer({ 'text/plain': PLAIN_COPY, [SEGMENTS_TYPE]: content }))

    expect(values.b).toEqual([{ type: 'text', text: PLAIN_COPY }])
    expect(onPaste).toHaveBeenCalledWith(expect.objectContaining({ source: 'external' }))
    expect(onChipAdd).not.toHaveBeenCalled()
  })

  it('pastes the visible text when it differs from the copy behind the reference', () => {
    render(<Editor name="a" initial={CHIP_COPY} />)
    const clipboard = copyAll('a')
    clipboard.setData('text/plain', 'other text')
    pasteOver('a', clipboard)
    expect(values.a).toEqual([{ type: 'text', text: 'other text' }])
  })
})

describe('selections the browser serializes itself', () => {
  function renderPage() {
    render(
      <div data-testid="page">
        <p data-testid="outside">before</p>
        <input aria-label="field" />
        <Editor name="a" initial={CHIP_COPY} />
      </div>,
    )
  }

  it('leaves only plain text when a copy starts outside the editor and covers a chip', () => {
    renderPage()
    selectAll(screen.getByTestId('page'))
    const event = createEvent.copy(screen.getByTestId('outside'))
    const clipboard = makeTransfer()
    Object.defineProperty(event, 'clipboardData', { value: clipboard })
    fireEvent(screen.getByTestId('outside'), event)

    expect(event.defaultPrevented).toBe(true)
    expect(Object.keys(clipboard.entries())).toEqual(['text/plain'])
    expect(clipboard.getData('text/plain')).toContain(PLAIN_COPY)
  })

  it('does not touch copies without a chip or from a form field', () => {
    renderPage()
    selectAll(screen.getByTestId('outside'))
    expect(fireEvent.copy(screen.getByTestId('outside'), { clipboardData: makeTransfer() })).toBe(
      true,
    )
    selectAll(screen.getByTestId('page'))
    expect(fireEvent.copy(screen.getByLabelText('field'), { clipboardData: makeTransfer() })).toBe(
      true,
    )
  })

  it.each([false, true])('drags chips out as plain text (disabled: %s)', (disabled) => {
    render(<Editor name="a" initial={CHIP_COPY} disabled={disabled} />)
    selectAll(editor('a'))
    const transfer = makeTransfer({ 'text/html': chipIn('a').outerHTML, 'text/plain': 'x' })
    dragStart(chipIn('a').firstChild!, transfer)
    expect(transfer.entries()).toEqual({ 'text/plain': PLAIN_COPY })
  })

  it('leaves a drag that is not the selection alone', () => {
    renderPage()
    selectAll(editor('a'))
    const transfer = makeTransfer({ 'text/uri-list': 'https://example.com' })
    dragStart(screen.getByTestId('outside'), transfer)
    expect(transfer.entries()).toEqual({ 'text/uri-list': 'https://example.com' })
  })
})

describe('a disabled editor', () => {
  it('ignores paste and its callbacks', () => {
    const handlers = {
      onChange: vi.fn(),
      onPaste: vi.fn(),
      onRawPaste: vi.fn(),
      onImagePaste: vi.fn(),
    }
    render(<Editor name="a" initial={CHIP_COPY} disabled {...handlers} />)

    pasteOver('a', makeTransfer({ 'text/plain': 'new' }))
    const withImage = makeTransfer()
    withImage.files.push(new File(['x'], 'x.png', { type: 'image/png' }))
    pasteOver('a', withImage)

    expect(values.a).toEqual(CHIP_COPY)
    for (const handler of Object.values(handlers)) expect(handler).not.toHaveBeenCalled()
  })

  it.each(['copy', 'cut'] as const)('treats %s as a copy', (type) => {
    render(
      <>
        <Editor name="a" initial={CHIP_COPY} disabled />
        <Editor name="b" />
      </>,
    )
    selectAll(editor('a'))
    const clipboard = clipboardEvent(type, editor('a'), makeTransfer())
    expect(values.a).toEqual(CHIP_COPY)
    expect(editor('a')).toHaveTextContent(PLAIN_COPY)
    pasteOver('b', clipboard)
    expect(values.b).toEqual(CHIP_COPY)
  })

  it('ignores editing keys that bubble from a focused chip, and still reports Escape', () => {
    const onChange = vi.fn()
    const onSubmit = vi.fn()
    const onEscape = vi.fn()
    render(<Editor name="a" initial={CHIP_COPY} disabled {...{ onChange, onSubmit, onEscape }} />)
    selectAll(editor('a'))
    for (const init of [
      { key: 'Backspace' },
      { key: 'Delete' },
      { key: 'b', ctrlKey: true },
      { key: 'Enter' },
      { key: 'Enter', shiftKey: true },
      { key: 'Escape' },
    ]) {
      fireEvent.keyDown(chipIn('a'), init)
    }
    expect(onChange).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onEscape).toHaveBeenCalledTimes(1)
  })

  it('closes a suggestion list that was open when it became disabled', () => {
    Element.prototype.scrollIntoView = vi.fn()
    const triggers: TriggerConfig[] = [
      {
        char: '@',
        position: 'any',
        mode: 'dropdown',
        reopenOnChipClick: true,
        onSearch: () => [{ value: 'bob', label: 'Bob' }],
      },
    ]
    const { rerender } = render(<Editor name="a" initial={CHIP_COPY} triggers={triggers} />)
    fireEvent.click(chipIn('a'))
    expect(screen.getByText('Bob')).toBeInTheDocument()
    rerender(<Editor name="a" initial={CHIP_COPY} triggers={triggers} disabled />)
    expect(screen.queryByText('Bob')).not.toBeInTheDocument()
  })
})
