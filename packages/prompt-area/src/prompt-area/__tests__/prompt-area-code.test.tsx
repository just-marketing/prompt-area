import { describe, it, expect } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { PromptArea } from '../prompt-area'
import { decorateEditor } from '../dom-helpers'
import { isInsideCodeBlock, parseInlineMarkdown } from '../prompt-area-engine'
import {
  getListContext,
  hasOrderedListRun,
  isPlainLineEdit,
  renumberOrderedListLines,
} from '../prompt-area-list-ops'
import { chip, segmentsToPlainText, text } from '../segment-helpers'
import type { PromptAreaProps, Segment } from '../types'
import { placeCursor, press } from './test-helpers'

function setup(initial: Segment[], props: Partial<PromptAreaProps> = {}) {
  let latest = initial
  function Host() {
    const [value, setValue] = useState(initial)
    latest = value
    return <PromptArea value={value} onChange={setValue} {...props} />
  }
  render(<Host />)
  const editor = screen.getByRole('textbox') as HTMLDivElement
  return {
    editor,
    plain: () => segmentsToPlainText(latest),
    blocks: () =>
      Array.from(editor.querySelectorAll<HTMLElement>('[data-md-code]'), (el) => el.textContent),
    inline: () =>
      Array.from(editor.querySelectorAll('.prompt-area-md-code'), (el) => el.textContent),
  }
}

/** Edits the text node holding `find` the way native typing would. */
function editText(editor: HTMLElement, find: string, replacement: string) {
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (node.data !== find) continue
    act(() => {
      node.data = replacement
      window.getSelection()!.collapse(node, replacement.length)
      fireEvent.input(editor)
    })
    return
  }
  throw new Error(`no text node "${find}"`)
}

describe('inline code', () => {
  it('styles code without changing the value', () => {
    const { inline, plain } = setup([text('run `pnpm test` or ``a``')])
    expect(inline()).toEqual(['pnpm test', 'a'])
    expect(plain()).toBe('run `pnpm test` or ``a``')
  })

  it('keeps emphasis markers and URLs in code literal', () => {
    const { editor, inline } = setup([text('`a **b** c` and `https://x.com` https://y.com')])
    expect(inline()).toEqual(['a **b** c', 'https://x.com'])
    expect(editor.querySelector('.font-bold')).toBeNull()
    expect(Array.from(editor.querySelectorAll('a'), (a) => a.textContent)).toEqual([
      'https://y.com',
    ])
  })

  it.each([
    ['2 * 3 and `a*b`', ['a*b'], []],
    ['a ** `b**c` d', ['b**c'], []],
    ['*see `a*b` here*', ['a*b'], ['see `a*b` here']],
  ])('does not let an emphasis marker pair with one inside code: %j', (value, code, italic) => {
    const { editor, inline } = setup([text(value)])
    expect(inline()).toEqual(code)
    expect(Array.from(editor.querySelectorAll('.italic'), (el) => el.textContent)).toEqual(italic)
    expect(editor.querySelector('.font-bold')).toBeNull()
    const tokens = parseInlineMarkdown(value)
    const [type, content] = italic.length ? ['italic', italic[0]] : ['code', code[0]]
    expect(tokens.filter((token) => token.type !== 'plain')).toEqual([{ type, text: content }])
  })

  it('styles code inside bold text', () => {
    const { editor, inline } = setup([text('**use `x` here**')])
    expect(editor.querySelector('.font-bold')?.textContent).toBe('use `x` here')
    expect(inline()).toEqual(['x'])
  })

  it.each(['a ` b', '`` ` b', '``', '` `` `', '*a* ``x`'])(
    'leaves %j unstyled as code',
    (value) => {
      expect(
        setup([text(value)])
          .inline()
          .filter((s) => s?.trim() !== '``'),
      ).toEqual([])
    },
  )

  it('renders as typed when markdown is off', () => {
    const { inline, blocks } = setup([text('`a`\n```\nb\n```')], { markdown: false })
    expect(inline()).toEqual([])
    expect(blocks()).toEqual([])
  })

  it('is parsed by parseInlineMarkdown', () => {
    expect(parseInlineMarkdown('a `*b*` **c** `')).toEqual([
      { type: 'plain', text: 'a ' },
      { type: 'code', text: '*b*' },
      { type: 'plain', text: ' ' },
      { type: 'bold', text: 'c' },
      { type: 'plain', text: ' ' },
      { type: 'plain', text: '`' },
    ])
  })
})

describe('code blocks', () => {
  it('styles the fences and everything between them', () => {
    const { editor, blocks } = setup([text('a\n```js\n# x **y**\n\nhttps://z.com\n```\nb')], {
      markdownHeadings: true,
    })
    expect(blocks()).toEqual(['```js', '# x **y**', 'https://z.com', '```'])
    expect(editor.querySelector('a, .font-bold, .prompt-area-md-heading')).toBeNull()
  })

  it('runs an unclosed block to the end', () => {
    expect(setup([text('```\na\nb')]).blocks()).toEqual(['```', 'a', 'b'])
  })

  it('does not take a one-line ```x``` for a fence', () => {
    const { blocks, inline } = setup([text('```x```\na')])
    expect(blocks()).toEqual([])
    expect(inline()).toEqual(['x'])
  })

  it('keeps chips in a block', () => {
    const { editor, blocks } = setup([
      text('```\nask '),
      chip({ trigger: '@', value: '1', displayText: 'Ada' }),
      text(' now\n```'),
    ])
    expect(blocks()).toEqual(['```', 'ask ', ' now', '```'])
    expect(editor.querySelectorAll('[data-chip-trigger]')).toHaveLength(1)
  })

  it('restyles the lines below when a fence is completed or broken', () => {
    const { editor, blocks, plain } = setup([text('``\n\none\ntwo')])
    editText(editor, '``', '```')
    expect(blocks()).toEqual(['```', 'one', 'two'])
    editText(editor, 'one', '```')
    expect(blocks()).toEqual(['```', '```'])
    editText(editor, 'two', 'two!')
    expect(blocks()).toEqual(['```', '```'])
    editText(editor, '```', '``')
    expect(blocks()).toEqual(['```', 'two!'])
    expect(plain()).toBe('``\n\n```\ntwo!')
  })

  it('restyles the text after a chip that starts a line below', () => {
    const ada = chip({ trigger: '@', value: '1', displayText: 'Ada' })
    const { editor, blocks } = setup([text('``\n'), ada, text(' **x**')])
    editText(editor, '``', '```')
    expect(blocks()).toEqual(['```', ' **x**'])
    editText(editor, '```', '``')
    expect(blocks()).toEqual([])
    expect(editor.querySelector('.font-bold')?.textContent).toBe('x')
  })

  it('styles a block with a longer fence', () => {
    expect(setup([text('````md\na\n````\nb')]).blocks()).toEqual(['````md', 'a', '````'])
  })

  it('leaves other lines alone while typing inside a block', () => {
    const { editor, blocks } = setup([text('```\none\ntwo\n```\nafter')])
    const before = Array.from(editor.childNodes)
    editText(editor, 'one', 'one *x* 1')
    expect(blocks()).toEqual(['```', 'one *x* 1', 'two', '```'])
    const after = Array.from(editor.childNodes)
    expect(after.filter((node, i) => node !== before[i])).toHaveLength(0)
  })

  it('restyles when Enter splits a line into a new fence', () => {
    const { editor, blocks, plain } = setup([text('a```\nb')], { submitOnEnter: false })
    act(() => editor.focus())
    act(() => placeCursor(editor, 1))
    press(editor, 'Enter')
    expect(plain()).toBe('a\n```\nb')
    expect(blocks()).toEqual(['```', 'b'])
  })

  it.each([
    'a\n```\n- b\n1. c\n```\n**d** `e`',
    '```\n```\nx\n```\ny',
    '  ```ts\n# z\n\n\n```',
    '```\nx\n``` y`\nz',
  ])('gives the same nodes line by line as in one pass: %j', (value) => {
    const { editor } = setup([text(value)])
    const whole = document.createElement('div')
    value.split('\n').forEach((line, i) => {
      if (i > 0) whole.appendChild(document.createElement('br'))
      if (line) whole.appendChild(document.createTextNode(line))
    })
    decorateEditor(whole, true)
    // Touch every line without changing it: the scoped pass must agree.
    for (const child of Array.from(editor.childNodes)) {
      if (child.nodeName === 'BR' || !child.isConnected) continue
      const node = document.createTreeWalker(child, NodeFilter.SHOW_TEXT).nextNode() ?? child
      act(() => {
        window.getSelection()!.collapse(node, 0)
        fireEvent.input(editor)
      })
    }
    expect(editor.innerHTML).toBe(whole.innerHTML)
  })
})

describe('lists inside code blocks', () => {
  const doc = 'x\n```\n- a\n1. b\n1. c\n```\n- d'

  it('knows which lines are inside', () => {
    const inside = doc.split('\n').map((_, i, lines) => {
      const start = lines.slice(0, i).join('\n').length + (i > 0 ? 1 : 0)
      return isInsideCodeBlock(doc, start)
    })
    expect(inside).toEqual([false, false, true, true, true, true, false])
  })

  it('leaves markers and numbers as typed', () => {
    expect(getListContext(doc, doc.indexOf('- a') + 3)).toBeNull()
    expect(getListContext(doc, doc.length)).not.toBeNull()
    expect(hasOrderedListRun(doc)).toBe(false)
    expect(renumberOrderedListLines(doc).edits).toEqual([])
    expect(renumberOrderedListLines(`1. a\n1. b\n${doc}`).text).toBe(`1. a\n2. b\n${doc}`)
  })

  it('leaves the numbers of a closed block alone while a new one is opened above it', () => {
    const block = '```\n1. b\n1. c\n```'
    const { editor, plain } = setup([text('1. a\n1. a\n``\n' + block)])
    editText(editor, '``', '```')
    expect(plain()).toBe(`1. a\n2. a\n\`\`\`\n${block}`)
    press(editor, 'Enter', { shiftKey: true })
    expect(plain()).toBe(`1. a\n2. a\n\`\`\`\n\n${block}`)
  })

  it('numbers lists after a block again once every block is closed', () => {
    const list = '1. a\n1. b'
    expect(renumberOrderedListLines(`\`\`\`\n\`\`\`\n${list}\n\`\`\``).edits).toEqual([])
    expect(renumberOrderedListLines(`\`\`\`\n\`\`\`\n${list}`).edits).toHaveLength(1)
  })

  it('does not turn "- " into a bullet', () => {
    const { editor, plain } = setup([text('```\n-')])
    editText(editor, '-', '- ')
    expect(plain()).toBe('```\n- ')
  })

  it('keeps pasted markers and numbers, inside a block only', () => {
    const { editor, plain } = setup([text('```\nx\n```\ny')])
    const pasteAfter = (find: string) => {
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()?.nodeValue !== find);
      act(() => {
        window.getSelection()!.collapse(walker.currentNode, find.length)
        const lines = '\n- a\n1. b\n1. c'
        const getData = (type: string) => (type === 'text/plain' ? lines : '')
        fireEvent.paste(editor, { clipboardData: { getData, items: [], files: [], types: [] } })
      })
    }
    pasteAfter('x')
    expect(plain()).toBe('```\nx\n- a\n1. b\n1. c\n```\ny')
    pasteAfter('y')
    expect(plain()).toBe('```\nx\n- a\n1. b\n1. c\n```\ny\n• a\n1. b\n2. c')
  })

  it.each(['**bold**', '`code`', '# title', 'https://x.com', '```\ncode'])(
    'keeps the lines of text pasted into %j',
    (value) => {
      const { editor, plain } = setup([text(value)], { markdownHeadings: true })
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
      while (!/bold|code|title|x\.com/.test(walker.nextNode()?.nodeValue ?? ''));
      act(() => {
        window.getSelection()!.collapse(walker.currentNode, 2)
        const getData = (type: string) => (type === 'text/plain' ? '1\n\n2' : '')
        fireEvent.paste(editor, { clipboardData: { getData, items: [], files: [], types: [] } })
      })
      expect(plain().replace('1\n\n2', '')).toBe(value)
      expect(plain()).toContain('1\n\n2')
    },
  )

  it('treats an edited fence as a structural change', () => {
    expect(isPlainLineEdit('``\n1. a', '```\n1. a', 3)).toBe(false)
    expect(isPlainLineEdit('ab\n1. a', 'abc\n1. a', 3)).toBe(true)
  })
})

it('handles long runs of unpaired backticks quickly', () => {
  const value = `${'`'.repeat(50_000)} ${'` '.repeat(20_001)}${'``a`'.repeat(10_000)}`
  const start = performance.now()
  parseInlineMarkdown(value)
  const editor = document.createElement('div')
  editor.appendChild(document.createTextNode(`${value} http://x.com`))
  decorateEditor(editor, true)
  // About 1 s of node creation here; a pattern that backtracks takes over 20 s.
  expect(performance.now() - start).toBeLessThan(10_000)
}, 60_000)
