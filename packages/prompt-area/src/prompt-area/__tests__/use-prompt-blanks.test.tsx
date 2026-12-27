import { describe, it, expect, afterEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { PromptArea } from '../prompt-area'
import { chip, text } from '../segment-helpers'
import { mentionTrigger } from '../trigger-presets'
import type { Segment } from '../types'
import { usePromptAreaState, type PromptAreaState } from '../use-prompt-area-state'
import { mockEditorGeometry, restoreRangeRect, type } from './test-helpers'
import { usePromptBlanks, type PromptBlanks } from '../use-prompt-blanks'

let state: PromptAreaState
let blanks: PromptBlanks

function Host({ initialValue, markdown }: { initialValue?: Segment[]; markdown?: boolean }) {
  const current = usePromptAreaState({ initialValue })
  const currentBlanks = usePromptBlanks(current.bind)
  useEffect(() => {
    state = current
    blanks = currentBlanks
  })
  return <PromptArea {...current.bind} markdown={markdown} onKeyDown={currentBlanks.onKeyDown} />
}

/** Presses Tab and says whether the editor kept the focus. */
const tab = (shiftKey = false) =>
  !fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab', shiftKey })
const selected = () => {
  const { start, end } = state.bind.ref.current?.getSelection() ?? { start: 0, end: 0 }
  return state.plainText.slice(start, end)
}

describe('usePromptBlanks', () => {
  afterEach(restoreRangeRect)

  it('selects the first blank of a template, then goes on with Tab', () => {
    render(<Host />)
    act(() => blanks.setTemplate('A {{tone}} email to {{ full name }}.'))
    expect(blanks.names).toEqual(['tone', 'full name'])
    expect(selected()).toBe('{{tone}}')
    expect(tab()).toBe(true)
    expect(selected()).toBe('{{ full name }}')
    // Tab leaves the editor after the last blank.
    expect(tab()).toBe(false)
    expect(tab(true)).toBe(true)
    expect(selected()).toBe('{{tone}}')
    expect(tab(true)).toBe(false)
  })

  it('selects the first blank again when the same template is set twice', () => {
    render(<Host />)
    act(() => blanks.setTemplate('{{a}} {{b}}'))
    tab()
    act(() => blanks.setTemplate('{{a}} {{b}}'))
    expect(selected()).toBe('{{a}}')
  })

  it('goes back to a skipped blank before sending', () => {
    render(<Host initialValue={[text('{{a}} and more')]} />)
    act(() => state.bind.ref.current?.setCursorToEnd())
    expect(blanks.selectNext()).toBe(true)
    expect(selected()).toBe('{{a}}')
    act(() => state.bind.onChange([text('done')]))
    expect(blanks.names).toEqual([])
    expect(blanks.selectNext()).toBe(false)
  })

  it('leaves braces alone that are not from the template', () => {
    render(<Host />)
    act(() => state.bind.onChange([text('Fix <p>{{ user.name }}</p>')]))
    expect(blanks.names).toEqual([])
    expect(blanks.selectNext()).toBe(false)
    act(() => blanks.setTemplate('Explain {{code}}'))
    act(() => state.bind.onChange([text('Explain {{ user.name }}')]))
    expect(blanks.selectNext()).toBe(false)
  })

  it('counts chips when it looks for blanks', () => {
    const ada = chip({ trigger: '@', value: 'u', displayText: 'Ada' })
    render(<Host initialValue={[ada, text(' {{'), text('a}} {b} {{}}')]} />)
    expect(blanks.names).toEqual(['a'])
    act(() => void blanks.selectNext())
    expect(selected()).toBe('{{a}}')
  })

  it('selects a blank that is clicked', async () => {
    render(<Host initialValue={[text('to {{name}}')]} />)
    act(() => state.bind.ref.current?.setCursorPosition(6))
    fireEvent.click(screen.getByRole('textbox'))
    await waitFor(() => expect(selected()).toBe('{{name}}'))
  })

  it('leaves Tab to an open suggestion list', async () => {
    function WithTrigger() {
      const current = usePromptAreaState({ initialValue: [text('{{a}} ')] })
      const { onKeyDown } = usePromptBlanks(current.bind)
      const trigger = mentionTrigger({ onSearch: () => [{ value: 'u', label: 'Ada' }] })
      return <PromptArea {...current.bind} triggers={[trigger]} onKeyDown={onKeyDown} />
    }
    Element.prototype.scrollIntoView ??= () => {}
    const { container } = render(<WithTrigger />)
    const editor = screen.getByRole('textbox')
    mockEditorGeometry(editor, { caretTop: 0 })
    type(editor, '{{a}} @')
    await screen.findByRole('option', { name: /Ada/ })
    // Without the list, Shift+Tab would go back to the blank.
    tab(true)
    expect(container.querySelector('[data-chip-value="u"]')).toBeInTheDocument()
  })

  it('says which blank is active, and shows only that one with a caret', async () => {
    const { container } = render(<Host />)
    const active = () => container.querySelector('[data-active]')?.textContent
    act(() => blanks.setTemplate('A {{tone}} email to {{name}}.'))
    expect(blanks.active).toBe('tone')
    expect(active()).toBe('{{tone}}')
    act(() => void tab())
    await waitFor(() => expect(blanks.active).toBe('name'))
    expect(active()).toBe('{{name}}')
    act(() => state.bind.ref.current?.blur())
    expect(blanks.active).toBeNull()
    expect(active()).toBeUndefined()
  })

  it('brings a blank back when its words are erased', () => {
    render(<Host />)
    const editor = screen.getByRole('textbox')
    act(() => blanks.setTemplate('A {{tone}} email'))
    const erase = () => {
      editor.textContent = 'A  email'
      state.bind.ref.current?.setCursorPosition(2)
      fireEvent.input(editor, { inputType: 'deleteContentBackward' })
    }
    type(editor, 'A c email')
    expect(blanks.active).toBeNull()
    act(erase)
    expect(state.plainText).toBe('A {{tone}} email')
    expect(blanks.active).toBe('tone')
    // Never filled in this time, so the person doesn't want it.
    act(erase)
    expect(state.plainText).toBe('A  email')
  })

  it('works in an editor that is mounted later', async () => {
    function LateHost({ show }: { show: boolean }) {
      const current = usePromptAreaState({ initialValue: [text('A {{tone}} email')] })
      const currentBlanks = usePromptBlanks(current.bind)
      useEffect(() => {
        state = current
        blanks = currentBlanks
      })
      return show ? <PromptArea {...current.bind} /> : null
    }
    const { rerender } = render(<LateHost show={false} />)
    rerender(<LateHost show />)
    const editor = screen.getByRole('textbox')
    expect(editor.querySelector('.prompt-area-blank')).toHaveTextContent('{{tone}}')
    act(() => void blanks.selectNext())
    await waitFor(() => expect(blanks.active).toBe('tone'))
    type(editor, 'A c email')
    act(() => {
      editor.textContent = 'A  email'
      state.bind.ref.current?.setCursorPosition(2)
      fireEvent.input(editor, { inputType: 'deleteContentBackward' })
    })
    expect(state.plainText).toBe('A {{tone}} email')
  })

  it('shows blanks as fields, also after a redraw', async () => {
    const { container, rerender } = render(
      <Host initialValue={[text('**x** {{a}} {{b*c*d}}')]} markdown={false} />,
    )
    const shown = () =>
      Array.from(container.querySelectorAll('.prompt-area-blank'), (field) => field.textContent)
    expect(shown()).toEqual(['{{a}}', '{{b*c*d}}'])
    // Other styling splits the second one.
    rerender(<Host markdown />)
    await waitFor(() => expect(shown()).toEqual(['{{a}}']))
    expect(state.plainText).toBe('**x** {{a}} {{b*c*d}}')
  })
})
