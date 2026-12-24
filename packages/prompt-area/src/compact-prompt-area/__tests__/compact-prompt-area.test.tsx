import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, act, cleanup, createEvent, fireEvent } from '@testing-library/react'
import { createRef } from 'react'
import { CompactPromptArea } from '../compact-prompt-area'
import type { PromptAreaHandle, Segment } from '@/registry/new-york/blocks/prompt-area/types'

describe('CompactPromptArea', () => {
  afterEach(cleanup)

  const empty: Segment[] = []

  it('renders the inner PromptArea textbox', () => {
    render(<CompactPromptArea value={empty} onChange={vi.fn()} />)
    expect(screen.getByRole('textbox')).toBeInTheDocument()
  })

  it('exposes the full imperative handle via the forwarded ref', () => {
    const ref = createRef<PromptAreaHandle>()
    render(<CompactPromptArea ref={ref} value={empty} onChange={vi.fn()} />)

    expect(ref.current).not.toBeNull()
    expect(typeof ref.current?.focus).toBe('function')
    expect(typeof ref.current?.blur).toBe('function')
    expect(typeof ref.current?.insertChip).toBe('function')
    expect(typeof ref.current?.getPlainText).toBe('function')
    expect(typeof ref.current?.clear).toBe('function')
  })

  it('forwards getPlainText() to the inner area', () => {
    const ref = createRef<PromptAreaHandle>()
    const value: Segment[] = [
      { type: 'text', text: 'Hello ' },
      { type: 'chip', trigger: '@', value: 'u1', displayText: 'Alice' },
    ]
    render(<CompactPromptArea ref={ref} value={value} onChange={vi.fn()} />)

    expect(ref.current?.getPlainText()).toBe('Hello @Alice')
  })

  it('forwards focus() to the inner editor', () => {
    const ref = createRef<PromptAreaHandle>()
    render(<CompactPromptArea ref={ref} value={empty} onChange={vi.fn()} />)

    act(() => ref.current?.focus())
    expect(document.activeElement).toBe(screen.getByRole('textbox'))
  })

  describe('onFilesAdd', () => {
    const pdf = new File(['a'], 'report.pdf', { type: 'application/pdf' })
    const data = () => ({ files: [pdf], items: [], types: ['Files'], getData: () => '' })

    it.each([
      ['the editor', () => screen.getByRole('textbox')],
      ['a button', () => screen.getByRole('button', { name: 'Add attachment' })],
    ])('receives files dropped on %s once', (_, target) => {
      const onFilesAdd = vi.fn()
      const { container } = render(
        <CompactPromptArea value={empty} onChange={vi.fn()} onFilesAdd={onFilesAdd} />,
      )
      const over = createEvent.dragOver(target(), { dataTransfer: data() })
      fireEvent(target(), over)
      expect(over.defaultPrevented).toBe(true)
      expect(container.querySelectorAll('[data-dragging]')).toHaveLength(1)
      expect(container.firstElementChild).toHaveAttribute('data-dragging')

      fireEvent.drop(target(), { dataTransfer: data() })
      expect(onFilesAdd).toHaveBeenCalledExactlyOnceWith([pdf], 'drop')
      expect(container.querySelector('[data-dragging]')).toBeNull()
      expect(screen.getByRole('textbox')).toHaveFocus()
    })

    it('receives pasted files', () => {
      const onFilesAdd = vi.fn()
      render(<CompactPromptArea value={empty} onChange={vi.fn()} onFilesAdd={onFilesAdd} />)
      fireEvent.paste(screen.getByRole('textbox'), { clipboardData: data() })
      expect(onFilesAdd).toHaveBeenCalledExactlyOnceWith([pdf], 'paste')
    })
  })

  it('forwards clear() to the inner area', () => {
    const ref = createRef<PromptAreaHandle>()
    const onChange = vi.fn()
    render(
      <CompactPromptArea ref={ref} value={[{ type: 'text', text: 'draft' }]} onChange={onChange} />,
    )

    act(() => ref.current?.clear())
    expect(onChange).toHaveBeenCalledWith([])
  })

  it('forwards insertChip() to the inner area and fires onChipAdd', () => {
    const ref = createRef<PromptAreaHandle>()
    const onChange = vi.fn()
    const onChipAdd = vi.fn()
    render(<CompactPromptArea ref={ref} value={empty} onChange={onChange} onChipAdd={onChipAdd} />)

    act(() => ref.current?.insertChip({ trigger: '@', value: 'u1', displayText: 'Alice' }))

    expect(onChipAdd).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'chip', trigger: '@', value: 'u1', displayText: 'Alice' }),
    )
    expect(onChange).toHaveBeenCalled()
  })

  it('returns an empty string from getPlainText() when empty', () => {
    const ref = createRef<PromptAreaHandle>()
    render(<CompactPromptArea ref={ref} value={empty} onChange={vi.fn()} />)
    expect(ref.current?.getPlainText()).toBe('')
  })
})
