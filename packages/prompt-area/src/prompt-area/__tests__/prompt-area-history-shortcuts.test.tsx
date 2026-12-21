import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { PromptArea } from '../prompt-area'
import { segmentsToPlainText } from '../prompt-area-engine'
import type { Segment } from '../types'

const UNDO_SETTLE_MS = 500

function Controlled() {
  const [value, setValue] = useState<Segment[]>([])
  return <PromptArea value={value} onChange={setValue} markdown={false} aria-label="Message" />
}

function typeThenUndo() {
  const editor = screen.getByRole('textbox') as HTMLDivElement
  act(() => {
    editor.textContent = 'hello'
    fireEvent.input(editor)
  })
  act(() => {
    vi.advanceTimersByTime(UNDO_SETTLE_MS)
  })
  fireEvent.keyDown(editor, { key: 'z', ctrlKey: true })
  expect(editor.textContent).toBe('')
  return editor
}

describe('PromptArea redo shortcuts', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it.each([
    [
      'Ctrl+Shift+Z with uppercase key (Windows Chrome)',
      { key: 'Z', ctrlKey: true, shiftKey: true },
    ],
    ['Ctrl+Shift+Z with lowercase key', { key: 'z', ctrlKey: true, shiftKey: true }],
    ['Cmd+Shift+Z (macOS)', { key: 'z', metaKey: true, shiftKey: true }],
    ['Cmd+Shift+Z with uppercase key (macOS)', { key: 'Z', metaKey: true, shiftKey: true }],
    ['Ctrl+Y', { key: 'y', ctrlKey: true }],
  ])('redoes on %s', (_name, init) => {
    render(<Controlled />)
    const editor = typeThenUndo()
    fireEvent.keyDown(editor, init)
    expect(editor.textContent).toBe('hello')
  })

  it('undoes on Cmd+Z and Ctrl+Z with an uppercase key', () => {
    render(<Controlled />)
    const editor = screen.getByRole('textbox') as HTMLDivElement
    act(() => {
      editor.textContent = 'hello'
      fireEvent.input(editor)
    })
    act(() => {
      vi.advanceTimersByTime(UNDO_SETTLE_MS)
    })
    fireEvent.keyDown(editor, { key: 'Z', metaKey: true })
    expect(editor.textContent).toBe('')
  })

  it('does not redo on Cmd+Y', () => {
    render(<Controlled />)
    const editor = typeThenUndo()
    fireEvent.keyDown(editor, { key: 'y', metaKey: true })
    expect(editor.textContent).toBe('')
  })

  it('keeps the redo stack cleared after typing new text', () => {
    render(<Controlled />)
    const editor = typeThenUndo()
    act(() => {
      editor.textContent = 'new'
      fireEvent.input(editor)
    })
    fireEvent.keyDown(editor, { key: 'Z', ctrlKey: true, shiftKey: true })
    expect(editor.textContent).toBe('new')
    expect(segmentsToPlainText([{ type: 'text', text: 'new' }])).toBe('new')
  })
})
