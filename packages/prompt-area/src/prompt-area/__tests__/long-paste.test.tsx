import { describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { rememberCopiedSegments } from '../clipboard-helpers'
import { PromptArea } from '../prompt-area'
import { pasteLongTextAsFile, type LongPasteOptions } from '../long-paste'
import { chip, text } from '../segment-helpers'
import { usePromptAreaState } from '../use-prompt-area-state'

function setup(options: Partial<LongPasteOptions> = {}) {
  const onFilesAdd = vi.fn()
  let plain = ''
  function Host() {
    const { bind, plainText } = usePromptAreaState()
    plain = plainText
    return (
      <PromptArea
        {...bind}
        onFilesAdd={onFilesAdd}
        onRawPaste={pasteLongTextAsFile({ onFilesAdd, maxLength: 5, ...options })}
      />
    )
  }
  render(<Host />)
  const editor = screen.getByRole('textbox')
  act(() => editor.focus())
  const paste = (data: Record<string, string>, files: File[] = []) =>
    act(() => {
      fireEvent.paste(editor, {
        clipboardData: {
          getData: (type: string) => data[type] ?? '',
          types: [...Object.keys(data), ...(files.length > 0 ? ['Files'] : [])],
          items: [],
          files,
        },
      })
    })
  return { onFilesAdd, paste, plain: () => plain }
}

describe('pasteLongTextAsFile', () => {
  it('hands a long text over as a file and leaves the input alone', async () => {
    const { onFilesAdd, paste, plain } = setup()
    paste({ 'text/plain': '123456', 'text/html': '<b>123456</b>' })
    expect(plain()).toBe('')
    expect(onFilesAdd).toHaveBeenCalledTimes(1)
    const [[file], source] = onFilesAdd.mock.calls[0]
    expect(source).toBe('paste')
    expect([file.name, file.type, file.size]).toEqual(['pasted-text.txt', 'text/plain', 6])
  })

  it('pastes text up to the limit as text', () => {
    const { onFilesAdd, paste, plain } = setup()
    paste({ 'text/plain': '12345' })
    expect(plain()).toBe('12345')
    expect(onFilesAdd).not.toHaveBeenCalled()
  })

  it('attaches a pasted file itself, not the text that comes with it', () => {
    const { onFilesAdd, paste } = setup()
    const image = new File(['x'], 'chart.png', { type: 'image/png' })
    paste({ 'text/plain': 'a long caption' }, [image])
    expect(onFilesAdd.mock.calls).toEqual([[[image], 'paste']])
  })

  it('takes the text of an Office copy, not its picture', () => {
    const { onFilesAdd, paste } = setup({ fileName: 'notes.txt' })
    paste(
      {
        'text/plain': 'from Word',
        'text/html': '<html xmlns:w="urn:schemas-microsoft-com:office:word"><p>from Word</p>',
      },
      [new File(['x'], 'image.png', { type: 'image/png' })],
    )
    expect(onFilesAdd.mock.calls[0][0][0].name).toBe('notes.txt')
  })

  it('keeps text with chips copied on this page in the input', () => {
    const { onFilesAdd, paste } = setup()
    const anna = chip({ trigger: '@', value: 'anna', displayText: 'Anna' })
    const reference = rememberCopiedSegments([text('hi '), anna], 'hi @Anna')
    paste({ 'text/plain': 'hi @Anna', 'text/prompt-area-segments': reference })
    expect(onFilesAdd).not.toHaveBeenCalled()
  })

  it('takes a copy from another page, whose chips cannot be restored', () => {
    const { onFilesAdd, paste } = setup()
    paste({ 'text/plain': 'hi @Anna', 'text/prompt-area-segments': 'elsewhere' })
    expect(onFilesAdd).toHaveBeenCalledTimes(1)
  })
})
