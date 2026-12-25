import { expect, test, text } from './editor'

test.describe('markdown', () => {
  test('styles bold, italic and both while typing', async ({ editor }) => {
    await editor.start()
    await editor.type('a **bold** b *it* c ***both*** d')
    await editor.expectText('a **bold** b *it* c ***both*** d')
    const weights = await editor.box.evaluate((box) =>
      Array.from(box.querySelectorAll('*'))
        .filter((el) => el.textContent?.includes('bold'))
        .map((el) => Number(getComputedStyle(el).fontWeight)),
    )
    expect(Math.max(...weights)).toBeGreaterThanOrEqual(600)
  })

  test('editing inside bold text keeps the caret', async ({ editor }) => {
    await editor.start({ value: [text('a **bold** b')] })
    await editor.press(...Array<string>(5).fill('ArrowLeft'))
    await editor.expectTypingLandsAt('a **bolXd** b')
    await editor.press('Backspace')
    await editor.expectText('a **bold** b')
  })

  test('deleting a marker removes the style', async ({ editor }) => {
    await editor.start({ value: [text('**bold**')] })
    const styled = () => editor.box.evaluate((box) => box.querySelectorAll('span, strong').length)
    expect(await styled()).toBeGreaterThan(0)
    await editor.press('Backspace', 'Backspace')
    await editor.expectText('**bold')
    await expect.poll(styled).toBe(0)
  })

  test('Ctrl+B and Ctrl+I wrap the selection and take it back', async ({ editor }) => {
    await editor.start({ value: [text('make me')] })
    await editor.press('Shift+ArrowLeft', 'Shift+ArrowLeft', 'ControlOrMeta+b')
    await editor.expectText('make **me**')
    await editor.press('ControlOrMeta+b')
    await editor.expectText('make me')
    await editor.press('ControlOrMeta+i')
    await editor.expectText('make *me*')
  })

  test('shows source text when markdown is off', async ({ editor }) => {
    await editor.start({ props: { markdown: false } })
    await editor.typeLines('**a** `b`', '- c')
    await editor.expectText('**a** `b`\n- c')
    expect(await editor.box.locator('span').count()).toBe(0)
  })

  test('switching markdown off and on keeps the text', async ({ editor }) => {
    await editor.start({ value: [text('- one\n**two**')] })
    await editor.expectText('• one\n**two**')
    await editor.setProps({ markdown: false })
    await editor.expectText('- one\n**two**')
    await editor.setProps({ markdown: true })
    await editor.expectText('• one\n**two**')
  })

  test('headings grow when they are on', async ({ editor }) => {
    await editor.start({ props: { markdownHeadings: true } })
    await editor.typeLines('# Title', 'body')
    await editor.expectText('# Title\nbody')
    const sizes = await editor.box.evaluate((box) => {
      const size = (word: string) => {
        const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) {
          const node = walker.currentNode as Text
          if (node.data.includes(word))
            return parseFloat(getComputedStyle(node.parentElement!).fontSize)
        }
        return 0
      }
      return [size('Title'), size('body')]
    })
    expect(sizes[0]).toBeGreaterThan(sizes[1])
  })
})

test.describe('code', () => {
  const monospace = (editor: { box: import('@playwright/test').Locator }, word: string) =>
    editor.box.evaluate((box, w) => {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode as Text
        if (node.data.includes(w)) {
          return /mono/i.test(getComputedStyle(node.parentElement!).fontFamily)
        }
      }
      return null
    }, word)

  test('styles inline code', async ({ editor }) => {
    await editor.start()
    await editor.type('use `npm run` now')
    await editor.expectText('use `npm run` now')
    expect(await monospace(editor, 'npm run')).toBe(true)
    expect(await monospace(editor, 'now')).toBe(false)
  })

  test('lists and bold stay plain in a code block, and work below it', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('```js', '- **x**', '```', '- item')
    await editor.expectText('```js\n- **x**\n```\n• item')
    expect(await monospace(editor, '- **x**')).toBe(true)
    expect(await monospace(editor, 'item')).toBe(false)
  })

  test('removing the closing fence turns the rest into code', async ({ editor }) => {
    await editor.start({ value: [text('```\na\n```\nb')] })
    expect(await monospace(editor, 'b')).toBe(false)
    await editor.press('ArrowUp', 'End', 'Backspace')
    await editor.expectText('```\na\n``\nb')
    await expect.poll(() => monospace(editor, 'b')).toBe(true)
  })

  test('triggers are plain text in code', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('```c', '#include @an')
    await editor.type(' x')
    await editor.expectText('```c\n#include @an x')
    await expect(editor.list).toBeHidden()
    expect((await editor.value()).filter((s) => s.type === 'chip')).toEqual([])
  })
})

test.describe('links', () => {
  test('marks a typed address and keeps the caret behind it', async ({ editor }) => {
    await editor.start()
    await editor.type('see https://example.com/a?b=1 ok')
    await editor.expectText('see https://example.com/a?b=1 ok')
    await expect(editor.box.getByRole('link')).toHaveAttribute('href', 'https://example.com/a?b=1')
  })

  test('starts a new line right behind an address', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('https://example.com', 'next')
    await editor.expectText('https://example.com\nnext')
    await expect(editor.box.getByRole('link')).toHaveText('https://example.com')
  })

  test('opens only with Ctrl or Cmd held', async ({ editor, page }) => {
    await page.context().route('https://example.com/**', (route) => route.fulfill({ body: 'ok' }))
    await editor.start({ value: [text('see https://example.com/a now')] })
    const link = editor.box.getByRole('link')
    await link.click()
    await editor.expectCalls('link', [])
    const [opened] = await Promise.all([
      page.waitForEvent('popup'),
      link.click({ modifiers: ['ControlOrMeta'] }),
    ])
    await editor.expectCalls('link', ['https://example.com/a'])
    await opened.close()
  })
})

test("the browser's own bold command adds no tags", async ({ editor, page }) => {
  await editor.start({ value: [text('one two')] })
  await editor.press('Shift+Home')
  await page.evaluate(() => document.execCommand('bold'))
  await editor.expectText('one two')
  await expect(editor.box.locator('b, strong')).toHaveCount(0)
})
