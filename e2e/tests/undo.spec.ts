import { chip, expect, test, text } from './editor'

/** Longer than the pause that ends a group of typed letters. */
const PAUSE = 700

test.describe('undo and redo', () => {
  test('takes back typing in groups', async ({ editor, page }) => {
    await editor.start()
    await editor.type('first')
    await page.waitForTimeout(PAUSE)
    await editor.type(' second')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('first')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('')
    await editor.press('ControlOrMeta+Shift+z')
    await editor.expectText('first')
    await editor.press('ControlOrMeta+Shift+z')
    await editor.expectText('first second')
    await editor.expectCalls('undo', [undefined, undefined])
    await editor.expectCalls('redo', [undefined, undefined])
  })

  test('typing after an undo clears the redo steps', async ({ editor, page }) => {
    await editor.start()
    await editor.type('one')
    await page.waitForTimeout(PAUSE)
    await editor.type(' two')
    await editor.press('ControlOrMeta+z')
    await editor.type('!')
    await page.waitForTimeout(PAUSE)
    await editor.press('ControlOrMeta+Shift+z')
    await editor.expectText('one!')
  })

  test("the browser's own undo command takes back chips and lists too", async ({
    editor,
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test run the menu command')
    const session = await page.context().newCDPSession(page)
    const undo = () =>
      session.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F20', commands: ['undo'] })

    await editor.start({ value: [text('hi '), chip('anna')] })
    await editor.press('Backspace')
    await editor.type('you')
    await page.waitForTimeout(PAUSE)
    await undo()
    await editor.expectText('hi ')
    await undo()
    await editor.expectText('hi @anna')

    await editor.press('Control+Shift+z')
    await editor.expectText('hi ')
    await editor.setProps({ disabled: true })
    await expect(editor.box).toHaveAttribute('contenteditable', 'false')
    await undo()
    await editor.expectText('hi ')
  })

  test('puts the caret where the text changed', async ({ editor }) => {
    await editor.start({ value: [text('one two three')] })
    await editor.press('Home')
    await editor.press(...Array<string>(4).fill('Shift+ArrowRight'), 'Backspace')
    await editor.expectText('two three')
    await editor.press('ControlOrMeta+z')
    await editor.expectTypingLandsAt('one Xtwo three')
  })

  test('brings back a deleted chip with its data', async ({ editor }) => {
    const anna = chip('anna', { data: { id: 1 } })
    await editor.start({ value: [text('hi '), anna] })
    await editor.press('Backspace')
    await editor.expectText('hi ')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('hi @anna')
    expect((await editor.value()).find((s) => s.type === 'chip')).toMatchObject(anna)
  })

  test('takes back a paste in one step', async ({ editor }) => {
    await editor.start({ value: [text('a')] })
    await editor.paste('b\nc\nd')
    await editor.expectText('ab\nc\nd')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('a')
  })

  test('takes back a list change', async ({ editor }) => {
    await editor.start({ value: [text('- one\n- two')] })
    await editor.press('Tab')
    await editor.expectText('• one\n  • two')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('• one\n• two')
  })

  test('has nothing to undo after sending', async ({ editor }) => {
    await editor.start()
    await editor.type('sent')
    await editor.press('Enter')
    await editor.expectText('')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('')
  })
})

test.describe('earlier prompts', () => {
  test('ArrowUp and ArrowDown walk through them', async ({ editor }) => {
    await editor.start({ history: true })
    for (const prompt of ['first', 'second', 'third']) {
      await editor.type(prompt)
      await editor.press('Enter')
      await editor.expectText('')
    }
    for (const [key, shown] of [
      ['ArrowUp', 'third'],
      ['ArrowUp', 'second'],
      ['ArrowUp', 'first'],
      ['ArrowUp', 'first'],
      ['ArrowDown', 'second'],
      ['ArrowDown', 'third'],
      ['ArrowDown', ''],
    ]) {
      await editor.press(key)
      await editor.expectText(shown)
    }
  })

  test('brings chips back and continues at the end', async ({ editor }) => {
    await editor.start({ history: true, value: [text('ask '), chip('anna')] })
    await editor.press('Enter')
    await editor.expectText('')
    await editor.press('ArrowUp')
    await editor.expectText('ask @anna')
    await editor.expectTypingLandsAt('ask @annaX')
    expect((await editor.value()).some((s) => s.type === 'chip')).toBe(true)
  })

  test('the arrows move the caret while there is text', async ({ editor }) => {
    await editor.start({ history: true })
    await editor.type('sent')
    await editor.press('Enter')
    await editor.typeLines('a', 'b')
    await editor.press('ArrowUp')
    await editor.expectTypingLandsAt('aX\nb')
  })
})

test("the browser's own undo command works on the text", async ({ editor, page }) => {
  await editor.start({ value: [text('one')] })
  await editor.type(' two')
  await page.evaluate(() => document.execCommand('undo'))
  await editor.expectText('one')
  await editor.expectTypingLandsAt('oneX')
})
