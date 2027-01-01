import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PromptRequestInput } from '../prompt-request-input'
import type { InputRequest } from '../prompt-request'

const show = (request: InputRequest | null, props = {}) => (
  <PromptRequestInput request={request} onAnswer={vi.fn()} {...props}>
    <textarea aria-label="Standard input" defaultValue="draft" />
  </PromptRequestInput>
)
const request: InputRequest = { id: '1', type: 'text', question: 'What now?' }

describe('PromptRequestInput', () => {
  it('hides the input during a request, and does not remove it', () => {
    const { rerender } = render(show(null))
    const input = screen.getByLabelText('Standard input')
    fireEvent.change(input, { target: { value: 'draft 2' } })
    rerender(show(request))
    expect(input).not.toBeVisible()
    expect(screen.getByRole('group', { name: 'What now?' })).toBeVisible()
    rerender(show(null))
    expect(input).toBeVisible()
    expect(input).toHaveValue('draft 2')
    expect(screen.queryByRole('group')).toBeNull()
  })

  it('moves the focus to the request and back', () => {
    const { rerender } = render(show(null))
    const input = screen.getByLabelText('Standard input')
    input.focus()
    rerender(show(request))
    expect(screen.getByRole('textbox', { description: 'What now?' })).toHaveFocus()
    rerender(show(null))
    expect(input).toHaveFocus()
  })

  it.each([
    [request, 'Type your answer...'],
    [{ ...request, type: 'image' }, 'Or type your answer...'],
    [{ ...request, type: 'image', required: true }, 'Add a comment...'],
  ] as [InputRequest, string][])('says what the text field is for', (asked, placeholder) => {
    render(show(asked, { onFilesAdd: vi.fn() }))
    expect(screen.getByText(placeholder)).toBeInTheDocument()
  })

  it('has a skip button only for what can be skipped', () => {
    const onSkip = vi.fn()
    const { rerender } = render(show(request, { onSkip }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip question' }))
    expect(onSkip).toHaveBeenCalledExactlyOnceWith(request)
    rerender(show({ ...request, required: true }, { onSkip }))
    expect(screen.queryByRole('button', { name: 'Skip question' })).toBeNull()
  })

  it('does not send the draft with a second click or Enter after the answer', () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    const onSend = vi.fn()
    const both = (asked: InputRequest | null) => (
      <PromptRequestInput request={asked} onAnswer={vi.fn()}>
        <button onClick={onSend} onKeyDown={onSend}>
          Send draft
        </button>
      </PromptRequestInput>
    )
    const { rerender } = render(both(request))
    rerender(both(null))
    const button = screen.getByRole('button', { name: 'Send draft' })
    fireEvent.click(button, { detail: 2 })
    fireEvent.keyDown(button, { key: 'Enter' })
    // Held down, for longer than a second press takes.
    vi.advanceTimersByTime(900)
    fireEvent.keyDown(button, { key: 'Enter', repeat: true })
    vi.advanceTimersByTime(900)
    fireEvent.keyDown(button, { key: 'Enter', repeat: true })
    expect(onSend).not.toHaveBeenCalled()

    fireEvent.click(button, { detail: 1 })
    vi.advanceTimersByTime(501)
    fireEvent.keyDown(button, { key: 'Enter' })
    expect(onSend).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })
})
