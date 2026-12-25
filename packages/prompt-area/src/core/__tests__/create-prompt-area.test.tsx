import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  attachments,
  animatedPlaceholder,
  links,
  markdown,
  richPaste,
  suggestions,
} from '../../features'
import { hashtagTrigger } from '../../prompt-area/trigger-presets'
import type { PromptAreaProps, Segment, TriggerConfig } from '../../prompt-area/types'
import { createPromptArea } from '../create-prompt-area'

const Bare = createPromptArea()
const Markdown = createPromptArea({ markdown })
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

type Editor = React.ComponentType<PromptAreaProps>

/** Renders an editor that keeps its own value. */
function setup(Editor: unknown, initial: Segment[], props: Partial<PromptAreaProps> = {}) {
  const Area = Editor as Editor
  function App(extra: Partial<PromptAreaProps>) {
    const [value, setValue] = useState(initial)
    return <Area value={value} onChange={setValue} {...props} {...extra} />
  }
  const { rerender } = render(<App />)
  return {
    editor: screen.getByRole('textbox'),
    update: (extra: Partial<PromptAreaProps>) => rerender(<App {...extra} />),
  }
}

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

  it.each([
    ['as plain text without', Markdown, 'plain'],
    ['as markdown with', createPromptArea({ markdown, richPaste }), '**rich**'],
  ])('pastes web content %s the richPaste feature', (_, Editor, expected) => {
    const { editor } = setup(Editor, [])
    editor.focus()
    getSelection()?.collapse(editor, 0)
    fireEvent.paste(editor, {
      clipboardData: {
        files: [],
        items: [],
        getData: (format: string) =>
          ({ 'text/html': '<b>rich</b>', 'text/plain': 'plain' })[format] ?? '',
      },
    })
    expect(editor.textContent).toBe(expected)
  })

  it('submits on Enter while an empty suggestion list is missing', () => {
    const onSubmit = vi.fn()
    const triggers = [{ ...mention, onSearch: () => [], emptyMessage: 'No one' }]
    const { editor } = setup(Bare, [], { triggers, onSubmit, submitOnEnter: true })
    type(editor, '@x')
    fireEvent.keyDown(editor, { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it('does not search on a chip click without the suggestions feature', () => {
    const onSearch = vi.fn(() => [])
    const onChipClick = vi.fn()
    const triggers = [{ ...mention, reopenOnChipClick: true, onSearch }]
    const chip: Segment = { type: 'chip', trigger: '@', value: 'anna', displayText: 'Anna' }
    setup(Bare, [chip], { triggers, onChipClick })
    fireEvent.click(screen.getByText('@Anna'))
    expect(onChipClick).toHaveBeenCalledOnce()
    expect(onSearch).not.toHaveBeenCalled()
  })

  it('leaves Space alone after a click away from a typed tag', () => {
    const { editor } = setup(Bare, [], { triggers: [hashtagTrigger({ onSearch: () => [] })] })
    type(editor, 'hello #fo')
    fireEvent.mouseDown(editor)
    expect(fireEvent.keyDown(editor, { key: ' ' })).toBe(true)
    expect(editor.querySelector('[data-chip-trigger]')).toBeNull()
  })

  it('indents a list item with Tab while a trigger has no list to show', () => {
    const { editor } = setup(Markdown, [], { triggers: [mention] })
    type(editor, '1. a\n2. @an')
    expect(fireEvent.keyDown(editor, { key: 'Tab' })).toBe(false)
    expect(editor.textContent).toContain('  1. @an')
  })

  it('lets Tab leave the editor outside a list', () => {
    const { editor } = setup(Markdown, [])
    type(editor, 'plain')
    expect(fireEvent.keyDown(editor, { key: 'Tab' })).toBe(true)
  })

  it('ignores the markdown prop without the markdown feature', () => {
    const { editor, update } = setup(Bare, TEXT, { className: 'mine' })
    update({ markdown: false })
    update({ markdown: true })
    expect(editor.innerHTML).toBe('- **bold** https://example.com')
    expect(editor.closest('.prompt-area-container')?.className).toContain('mine')
  })

  it('shows the first placeholder without the animatedPlaceholder feature', () => {
    setup(Bare, [], { placeholder: ['Ask', 'Search'] })
    expect(screen.getByText('Ask')).toBeTruthy()
  })

  it('still reports pasted images when onFilesAdd has no attachments feature', () => {
    const onImagePaste = vi.fn()
    const { editor } = setup(Bare, [], { onImagePaste, onFilesAdd: vi.fn() })
    const image = new File(['x'], 'a.png', { type: 'image/png' })
    fireEvent.paste(editor, { clipboardData: { files: [image], items: [], getData: () => '' } })
    expect(onImagePaste).toHaveBeenCalledWith(image)
  })
})
