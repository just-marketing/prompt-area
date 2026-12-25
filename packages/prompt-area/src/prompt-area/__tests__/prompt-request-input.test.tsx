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
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(onSkip).toHaveBeenCalledExactlyOnceWith(request)
    rerender(show({ ...request, required: true }, { onSkip }))
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()
  })
})
