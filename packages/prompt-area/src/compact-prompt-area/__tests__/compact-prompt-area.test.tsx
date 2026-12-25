import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, act, cleanup, createEvent, fireEvent } from '@testing-library/react'
import { createRef, type DragEvent } from 'react'
import { createPortal } from 'react-dom'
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
      expect(screen.getAllByText('Drop files to attach')).toHaveLength(1)

      fireEvent.drop(target(), { dataTransfer: data() })
      expect(onFilesAdd).toHaveBeenCalledExactlyOnceWith([pdf], 'drop')
      expect(container.querySelector('[data-dragging]')).toBeNull()
      expect(screen.getByRole('textbox')).toHaveFocus()
    })

    it('leaves files to a drop target in the slot that stops propagation', () => {
      const onFilesAdd = vi.fn()
      const onSlotDrop = vi.fn((e: DragEvent) => e.stopPropagation())
      const { container } = render(
        <CompactPromptArea
          value={empty}
          onChange={vi.fn()}
          onFilesAdd={onFilesAdd}
          beforeSubmitSlot={
            <div onDragLeave={(e) => e.stopPropagation()} onDrop={onSlotDrop}>
              zone
            </div>
          }
        />,
      )
      const root = container.firstElementChild
      const zone = screen.getByText('zone')

      fireEvent.dragOver(zone, { dataTransfer: data() })
      expect(root).toHaveAttribute('data-dragging')
      const leave = createEvent.dragLeave(zone)
      Object.defineProperty(leave, 'relatedTarget', { value: document.body })
      fireEvent(zone, leave)
      expect(root).not.toHaveAttribute('data-dragging')

      fireEvent.dragOver(zone, { dataTransfer: data() })
      fireEvent.drop(zone, { dataTransfer: data() })
      expect(onSlotDrop).toHaveBeenCalledTimes(1)
      expect(onFilesAdd).not.toHaveBeenCalled()
      expect(root).not.toHaveAttribute('data-dragging')
    })

    it('ignores files dropped on a portal opened from the slot', () => {
      const onFilesAdd = vi.fn()
      const { container } = render(
        <CompactPromptArea
          value={empty}
          onChange={vi.fn()}
          onFilesAdd={onFilesAdd}
          beforeSubmitSlot={createPortal(<div>dialog</div>, document.body)}
        />,
      )
      fireEvent.dragOver(screen.getByText('dialog'), { dataTransfer: data() })
      expect(container.querySelector('[data-dragging]')).toBeNull()
      fireEvent.drop(screen.getByText('dialog'), { dataTransfer: data() })
      expect(onFilesAdd).not.toHaveBeenCalled()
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

describe('CompactPromptArea with canSubmitEmpty', () => {
  it('submits an empty input', () => {
    const onSubmit = vi.fn()
    render(<CompactPromptArea value={[]} onChange={() => {}} onSubmit={onSubmit} canSubmitEmpty />)
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith([])
  })
})

describe('CompactPromptArea while busy', () => {
  const setup = (value: Segment[]) => {
    const onStop = vi.fn()
    const onSubmit = vi.fn()
    render(
      <CompactPromptArea
        value={value}
        onChange={() => {}}
        busy
        onStop={onStop}
        onSubmit={onSubmit}
      />,
    )
    return { onStop, onSubmit }
  }

  it('shows the stop button in place of the submit button when empty', () => {
    const { onStop } = setup([])
    fireEvent.click(screen.getByRole('button', { name: 'Stop answering' }))
    expect(onStop).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Queue message' })).toBeNull()
  })

  it('shows both when there is a message to queue', () => {
    const { onSubmit } = setup([{ type: 'text', text: 'next' }])
    expect(screen.getByRole('button', { name: 'Stop answering' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Queue message' }))
    expect(onSubmit).toHaveBeenCalledOnce()
  })
})
