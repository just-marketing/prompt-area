import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { attachments, animatedPlaceholder, links, markdown, suggestions } from '../../features'
import type { Segment, TriggerConfig } from '../../prompt-area/types'
import { createPromptArea } from '../create-prompt-area'

const Bare = createPromptArea()
const Everything = createPromptArea({
  animatedPlaceholder,
  attachments,
  links,
  markdown,
  suggestions,
})

const mention: TriggerConfig = {
  char: '@',
  position: 'any',
  mode: 'dropdown',
  onSearch: () => [{ value: 'anna', label: 'Anna' }],
}

const TEXT: Segment[] = [{ type: 'text', text: '- **bold** https://example.com' }]

function type(editor: HTMLElement, text: string) {
  act(() => {
    editor.textContent = text
    const range = document.createRange()
    range.selectNodeContents(editor)
    range.collapse(false)
    getSelection()?.removeAllRanges()
    getSelection()?.addRange(range)
    fireEvent.input(editor)
  })
}

// jsdom has no scrolling.
Element.prototype.scrollIntoView = () => {}

describe('createPromptArea', () => {
  it('draws the text as it is without the markdown and links features', () => {
    const onChange = vi.fn()
    render(<Bare value={TEXT} onChange={onChange} />)
    expect(screen.getByRole('textbox').innerHTML).toBe('- **bold** https://example.com')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('styles markdown and links with those features', () => {
    render(<Everything value={TEXT} onChange={() => {}} />)
    const editor = screen.getByRole('textbox')
    expect(editor.querySelector('.font-bold')?.textContent).toContain('bold')
    expect(editor.querySelector('a')?.getAttribute('href')).toContain('https://example.com')
  })

  it('keeps list markers and submits on Enter without the markdown feature', () => {
    const onSubmit = vi.fn()
    function App() {
      const [value, setValue] = useState<Segment[]>([])
      return <Bare value={value} onChange={setValue} onSubmit={onSubmit} submitOnEnter />
    }
    render(<App />)
    const editor = screen.getByRole('textbox')
    type(editor, '- milk')
    fireEvent.keyDown(editor, { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith([{ type: 'text', text: '- milk' }])
  })

  it.each([
    ['closed without', Bare, 0],
    ['open with', Everything, 1],
  ])('keeps the suggestion list %s the suggestions feature', (_, Editor, count) => {
    const onSubmit = vi.fn()
    function App() {
      const [value, setValue] = useState<Segment[]>([])
      const props = {
        value,
        onChange: setValue,
        triggers: [mention],
        onSubmit,
        submitOnEnter: true,
      }
      return <Editor {...props} />
    }
    render(<App />)
    // jsdom has no layout, and the list needs the place of the trigger.
    Range.prototype.getBoundingClientRect = () => new DOMRect(10, 10, 5, 20)
    Range.prototype.getClientRects = () => [new DOMRect(10, 10, 5, 20)] as unknown as DOMRectList
    const editor = screen.getByRole('textbox')
    type(editor, '@an')
    expect(screen.queryAllByRole('listbox')).toHaveLength(count)
    // Enter picks the suggestion when there is a list, and submits otherwise.
    fireEvent.keyDown(editor, { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledTimes(count ? 0 : 1)
  })

  it('shows files with the attachments feature only', () => {
    const file = { id: '1', name: 'report.pdf' }
    const { unmount } = render(<Everything value={[]} onChange={() => {}} files={[file]} />)
    expect(screen.getByText(/report/)).toBeTruthy()
    unmount()
    // @ts-expect-error -- `files` needs the attachments feature
    render(<Bare value={[]} onChange={() => {}} files={[file]} />)
    expect(screen.queryByText(/report/)).toBeNull()
  })
})
