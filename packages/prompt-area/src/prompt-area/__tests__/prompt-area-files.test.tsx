import { describe, it, expect, vi } from 'vitest'
import { render, screen, createEvent, fireEvent } from '@testing-library/react'
import { PromptArea } from '../prompt-area'
import type { PromptAreaProps } from '../types'
import { placeCursorAtEnd } from './test-helpers'

const pdf = new File(['a'], 'report.pdf', { type: 'application/pdf' })
const png = new File(['b'], 'photo.png', { type: 'image/png' })
const WORD_HTML = '<html xmlns:o="urn:schemas-microsoft-com:office:office"><p>Hello</p></html>'

const fileItem = (file: File, isDirectory = false) => ({
  kind: 'file',
  type: file.type,
  getAsFile: () => file,
  webkitGetAsEntry: () => ({ isDirectory }),
})

type Transfer = {
  files?: File[]
  items?: unknown[]
  types?: string[]
  text?: string
  html?: string
}

const transfer = ({
  files = [],
  items = [],
  types = ['Files'],
  text = '',
  html = '',
}: Transfer) => ({
  files,
  items,
  types,
  dropEffect: 'none',
  getData: (type: string) => ({ 'text/plain': text, 'text/html': html })[type] ?? '',
})

function setup(props: Partial<PromptAreaProps> = {}) {
  const onFilesAdd = vi.fn()
  const onChange = vi.fn()
  const { container } = render(
    <PromptArea value={[]} onChange={onChange} onFilesAdd={onFilesAdd} {...props} />,
  )
  const editor = screen.getByRole('textbox')
  const root = container.firstElementChild as HTMLElement
  const drag = (type: 'dragOver' | 'drop', data: Transfer = {}) => {
    const event = createEvent[type](editor, { dataTransfer: transfer(data) })
    fireEvent(editor, event)
    return event
  }
  // jsdom has no DragEvent, so `relatedTarget` has to be added by hand.
  const dragLeave = (relatedTarget: Element) => {
    const event = createEvent.dragLeave(root)
    Object.defineProperty(event, 'relatedTarget', { value: relatedTarget })
    fireEvent(root, event)
  }
  const paste = (data: Transfer) => fireEvent.paste(editor, { clipboardData: transfer(data) })
  return { editor, root, drag, dragLeave, paste, onFilesAdd, onChange }
}

describe('onFilesAdd', () => {
  it('receives every dropped file and focuses the editor', () => {
    const { editor, drag, onFilesAdd } = setup()
    drag('drop', { files: [pdf, png] })
    expect(onFilesAdd).toHaveBeenCalledExactlyOnceWith([pdf, png], 'drop')
    expect(editor).toHaveFocus()
  })

  it('receives every pasted file instead of onImagePaste', () => {
    const onImagePaste = vi.fn()
    const { paste, onFilesAdd, onChange } = setup({ onImagePaste })
    paste({ items: [fileItem(png), fileItem(pdf)], text: 'photo.png' })
    expect(onFilesAdd).toHaveBeenCalledExactlyOnceWith([png, pdf], 'paste')
    expect(onImagePaste).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('pastes the text, not the picture of it, from Office apps', () => {
    const { editor, paste, onFilesAdd, onChange } = setup()
    placeCursorAtEnd(editor)
    paste({ files: [png], text: 'Hello', html: WORD_HTML })
    expect(onFilesAdd).not.toHaveBeenCalled()
    expect(onChange).toHaveBeenCalledWith([{ type: 'text', text: 'Hello' }])
  })

  it('still attaches an Office copy that has no text', () => {
    const { paste, onFilesAdd } = setup()
    paste({ files: [png], html: '<html xmlns:o="urn:schemas-microsoft-com:office:office"></html>' })
    expect(onFilesAdd).toHaveBeenCalledExactlyOnceWith([png], 'paste')
  })

  it('skips folders', () => {
    const { drag, onFilesAdd } = setup()
    const folder = new File([], 'folder')
    drag('drop', { files: [folder, pdf], items: [fileItem(folder, true), fileItem(pdf)] })
    expect(onFilesAdd).toHaveBeenCalledExactlyOnceWith([pdf], 'drop')
    drag('drop', { files: [folder], items: [fileItem(folder, true)] })
    expect(onFilesAdd).toHaveBeenCalledTimes(1)
  })

  it('highlights while files are over it, and not when moving between children', () => {
    const { editor, root, drag, dragLeave } = setup()
    drag('dragOver')
    expect(root).toHaveAttribute('data-dragging')
    dragLeave(editor)
    expect(root).toHaveAttribute('data-dragging')
    dragLeave(document.body)
    expect(root).not.toHaveAttribute('data-dragging')
    drag('dragOver')
    drag('drop', { files: [pdf] })
    expect(root).not.toHaveAttribute('data-dragging')
  })

  it('shows the drop label only while files are over it', () => {
    const { root, drag } = setup({ dropLabel: 'Dateien ablegen' })
    expect(root).not.toHaveTextContent('Dateien ablegen')
    drag('dragOver')
    expect(root).toHaveTextContent('Dateien ablegen')
    drag('drop', { files: [pdf] })
    expect(root).not.toHaveTextContent('Dateien ablegen')
  })

  it('recovers from a drag that ended without telling the page', () => {
    const { root, editor, drag } = setup()
    drag('dragOver')
    fireEvent.pointerMove(editor)
    expect(root).not.toHaveAttribute('data-dragging')
  })

  it('ignores drags without files', () => {
    const { root, drag, onFilesAdd } = setup()
    drag('dragOver', { types: ['text/plain'] })
    expect(root).not.toHaveAttribute('data-dragging')
    drag('drop', { types: ['text/plain'], text: 'hi' })
    expect(onFilesAdd).not.toHaveBeenCalled()
  })

  it('takes nothing while disabled, without letting the browser open the file', () => {
    const onImagePaste = vi.fn()
    const { root, drag, paste, onFilesAdd } = setup({ disabled: true, onImagePaste })
    expect(drag('dragOver').defaultPrevented).toBe(true)
    expect(root).not.toHaveAttribute('data-dragging')
    expect(drag('drop', { files: [pdf] }).defaultPrevented).toBe(true)
    paste({ files: [pdf] })
    paste({ items: [fileItem(png)] })
    expect(onFilesAdd).not.toHaveBeenCalled()
    expect(onImagePaste).not.toHaveBeenCalled()
  })

  it('is no drop target when the prop is not set', () => {
    const { root, drag } = setup({ onFilesAdd: undefined })
    drag('dragOver')
    expect(root).not.toHaveAttribute('data-dragging')
  })
})
