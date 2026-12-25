import { describe, it, expect, vi } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { setCursorAtOffset } from '../cursor-helpers'
import { PromptArea } from '../prompt-area'
import { findCodeRanges } from '../prompt-area-engine'
import { segmentsToPlainText, text } from '../segment-helpers'
import { hashtagTrigger, mentionTrigger } from '../trigger-presets'
import type { Segment, TriggerConfig } from '../types'

const onSearch = vi.fn(() => [{ value: 'anna', label: 'Anna' }])

function setup(initial: string, markdown = true, extra: TriggerConfig[] = []) {
  const triggers = [mentionTrigger({ onSearch }), hashtagTrigger(), ...extra]
  let latest: Segment[] = [text(initial)]
  function Host() {
    const [value, setValue] = useState(latest)
    latest = value
    return <PromptArea value={value} onChange={setValue} triggers={triggers} markdown={markdown} />
  }
  render(<Host />)
  const editor = screen.getByRole('textbox') as HTMLDivElement
  act(() => {
    editor.focus()
    setCursorAtOffset(editor, initial.length)
  })
  return {
    editor,
    paste: (data: string) =>
      act(() => {
        fireEvent.paste(editor, {
          clipboardData: {
            getData: (type: string) => (type === 'text/plain' ? data : ''),
            items: [],
            files: [],
            types: ['text/plain'],
          },
        })
      }),
    chips: () => latest.flatMap((seg) => (seg.type === 'chip' ? [seg.trigger + seg.value] : [])),
    plain: () => segmentsToPlainText(latest),
  }
}

describe('triggers in code', () => {
  it('keeps pasted code as text and resolves tags around it', () => {
    const { paste, chips, plain } = setup('')
    const pasted = '#one `x #two`\n```c\n#include <x>\n```\n#three'
    paste(pasted)
    expect(chips()).toEqual(['#one', '#three'])
    expect(plain()).toBe(pasted)
  })

  it('keeps text pasted into an open code block', () => {
    const { paste, chips } = setup('```c\n')
    paste('#include x')
    expect(chips()).toEqual([])
  })

  it('still resolves pasted tags with markdown off, where ``` is only text', () => {
    const { paste, chips } = setup('', false)
    paste('```\n#one\n```')
    expect(chips()).toEqual(['#one'])
  })

  it.each([
    ['```c\n@', false],
    ['```c\nx\n```\n@', true],
  ])('searches suggestions outside of code only: %j', (value, open) => {
    onSearch.mockClear()
    const { editor } = setup(value)
    act(() => {
      fireEvent.input(editor)
    })
    expect(onSearch).toHaveBeenCalledTimes(open ? 1 : 0)
  })

  it('types the character of a launch trigger in a code block', () => {
    const onActivate = vi.fn()
    const { editor } = setup('```c\nif ', true, [
      { char: '!', position: 'any', mode: 'launch', onActivate },
    ])
    expect(fireEvent.keyDown(editor, { key: '!' })).toBe(true)
    expect(onActivate).not.toHaveBeenCalled()
  })
})

describe('findCodeRanges', () => {
  const code = (value: string) => findCodeRanges(value).map((r) => value.slice(r.start, r.end))

  it.each([
    ['no code', []],
    ['a `b` and ``c``', ['`b`', '``c``']],
    ['an unpaired ` here', []],
    ['a\n```js\nx `y`\n```\n`z`', ['```js', 'x `y`', '```', '`z`']],
    ['```\nnever closed', ['```', 'never closed']],
  ])('finds the code in %j', (value, expected) => {
    expect(code(value)).toEqual(expected)
  })
})
