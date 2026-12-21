import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { PromptArea } from '../prompt-area'
import type { Segment } from '../types'
import { TYPING_PAUSE_MS } from './test-helpers'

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
    vi.advanceTimersByTime(TYPING_PAUSE_MS)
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

  it.each([
    ['Cmd+Z', { key: 'Z', metaKey: true }],
    ['Ctrl+Z', { key: 'Z', ctrlKey: true }],
  ])('undoes on %s with an uppercase key', (_name, init) => {
    render(<Controlled />)
    const editor = screen.getByRole('textbox') as HTMLDivElement
    act(() => {
      editor.textContent = 'hello'
      fireEvent.input(editor)
    })
    act(() => {
      vi.advanceTimersByTime(TYPING_PAUSE_MS)
    })
    fireEvent.keyDown(editor, init)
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
  })
})

describe('PromptArea history shortcuts across keyboard layouts', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const isHandled = (editor: HTMLElement, init: KeyboardEventInit) =>
    !fireEvent.keyDown(editor, init)

  const typeAndSettle = () => {
    const editor = screen.getByRole('textbox') as HTMLDivElement
    act(() => {
      editor.textContent = 'hello'
      fireEvent.input(editor)
    })
    act(() => {
      vi.advanceTimersByTime(TYPING_PAUSE_MS)
    })
    return editor
  }

  it.each([
    ['Cyrillic Ctrl+Z', { key: 'я', code: 'KeyZ', ctrlKey: true }],
    ['Greek Cmd+Z', { key: 'ζ', code: 'KeyZ', metaKey: true }],
    ['AZERTY Ctrl+Z (physical KeyW)', { key: 'z', code: 'KeyW', ctrlKey: true }],
  ])('undoes and prevents the native undo on %s', (_name, init) => {
    render(<Controlled />)
    const editor = typeAndSettle()
    expect(isHandled(editor, init)).toBe(true)
    expect(editor.textContent).toBe('')
  })

  it.each([
    ['Cyrillic Ctrl+Shift+Z', { key: 'Я', code: 'KeyZ', ctrlKey: true, shiftKey: true }],
    ['Cyrillic Ctrl+Y', { key: 'н', code: 'KeyY', ctrlKey: true }],
    ['Greek Ctrl+Shift+Z', { key: 'ζ', code: 'KeyZ', ctrlKey: true, shiftKey: true }],
  ])('redoes and prevents the native redo on %s', (_name, init) => {
    render(<Controlled />)
    const editor = typeThenUndo()
    expect(isHandled(editor, init)).toBe(true)
    expect(editor.textContent).toBe('hello')
  })

  it.each([
    ['a Latin key on the physical Z position', { key: 'w', code: 'KeyZ', ctrlKey: true }],
    ['Dvorak punctuation on the physical Z position', { key: ';', code: 'KeyZ', ctrlKey: true }],
    ['Ctrl+Alt+Z (AltGr on Windows)', { key: 'z', code: 'KeyZ', ctrlKey: true, altKey: true }],
    ['Ctrl+Alt+Z on a Cyrillic layout', { key: 'я', code: 'KeyZ', ctrlKey: true, altKey: true }],
    ['Cmd+Alt+Z', { key: 'z', code: 'KeyZ', metaKey: true, altKey: true }],
  ])('does not undo on %s', (_name, init) => {
    render(<Controlled />)
    const editor = typeAndSettle()
    expect(isHandled(editor, init)).toBe(false)
    expect(editor.textContent).toBe('hello')
  })
})
