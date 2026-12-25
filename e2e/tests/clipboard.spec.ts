import { chip, expect, test, text } from './editor'

test.describe('copy and paste', () => {
  test('pastes several lines at the caret', async ({ editor }) => {
    await editor.start({ value: [text('ab')] })
    await editor.press('ArrowLeft')
    await editor.paste('1\n2\n3')
    await editor.expectTypingLandsAt('a1\n2\n3Xb')
    await editor.expectCalls('paste', ['external'])
  })

  test('keeps a line break at the end', async ({ editor }) => {
    await editor.start()
    await editor.paste('one\n')
    await editor.expectTypingLandsAt('one\nX')
  })

  test('replaces the selection', async ({ editor }) => {
    await editor.start({ value: [text('one two')] })
    await editor.press('Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft')
    await editor.paste('2')
    await editor.expectTypingLandsAt('one 2X')
  })

  test('turns rich text into markdown', async ({ editor }) => {
    await editor.start()
    await editor.paste({
      'text/html':
        '<h2>Head</h2><p>Some <b>bold</b> and <a href="https://example.com">a link</a></p>' +
        '<ul><li>one<ul><li>two</li></ul></li><li>three</li></ul><ol><li>a</li><li>b</li></ol>',
      'text/plain': 'plain',
    })
    await editor.expectText(
      '## Head\n\nSome **bold** and [a link](https://example.com)\n\n' +
        '• one\n  • two\n• three\n\n1. a\n2. b',
    )
  })

  test('takes the plain text when markdown is off', async ({ editor }) => {
    await editor.start({ props: { markdown: false } })
    await editor.paste({ 'text/html': '<b>rich</b>', 'text/plain': 'plain' })
    await editor.expectText('plain')
  })

  test('leaves pasted code alone', async ({ editor }) => {
    await editor.start({ value: [text('```\nx')] })
    await editor.paste('\n- a\n5. b\n9. c')
    await editor.expectText('```\nx\n- a\n5. b\n9. c')
  })

  test('turns pasted tags into chips', async ({ editor }) => {
    await editor.start()
    await editor.paste('see #readme now')
    await editor.expectText('see #readme now')
    await editor.expectCalls('chipAdd', ['readme'])
  })

  test('copies and pastes a chip with its data', async ({ editor, browserName, headless }) => {
    test.skip(browserName === 'firefox' && headless, 'its clipboard only takes standard types')
    const anna = chip('anna', { data: { id: 1 } })
    await editor.start({ value: [text('x '), anna, text(' y')] })
    await editor.press('ControlOrMeta+a', 'ControlOrMeta+c')
    await editor.focusAtEnd()
    await editor.type('|')
    await editor.press('ControlOrMeta+v')
    await editor.expectTypingLandsAt('x @anna y|x @anna yX')
    const chips = (await editor.value()).filter((s) => s.type === 'chip')
    expect(chips).toHaveLength(2)
    expect(chips[1]).toMatchObject(anna)
    await editor.expectCalls('paste', ['internal'])
  })

  test('copies chips as text for other apps', async ({ editor, page }) => {
    await editor.start({ value: [text('ask '), chip('anna'), text('\nnow')] })
    await editor.press('ControlOrMeta+a', 'ControlOrMeta+c')
    await page.getByLabel('Other field').focus()
    await editor.press('ControlOrMeta+v')
    await expect(page.getByLabel('Other field')).toHaveValue(/^ask @anna ?now$/)
  })

  test('cuts and pastes elsewhere', async ({ editor }) => {
    await editor.start({ value: [text('one two')] })
    await editor.press('Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft', 'ControlOrMeta+x')
    await editor.expectText('one ')
    await editor.press('Home', 'ControlOrMeta+v')
    await editor.expectTypingLandsAt('twoXone ')
  })

  test('pastes a long text and shows its end', async ({ editor }) => {
    await editor.start({ props: { autoGrow: true, maxHeight: 150 } })
    const long = Array.from({ length: 300 }, (_, i) => `line ${i}`).join('\n')
    await editor.paste(long)
    await editor.expectTypingLandsAt(`${long}X`)
    await expect
      .poll(() => editor.box.evaluate((b) => b.scrollHeight - b.scrollTop - b.clientHeight))
      .toBeLessThan(30)
  })
})
