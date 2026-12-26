import { chip, expect, test, text } from './editor'

test.describe('chips', () => {
  test('one arrow key crosses a chip', async ({ editor }) => {
    await editor.start({ value: [text('ab '), chip('anna'), text(' cd')] })
    const carets = []
    for (let i = 0; i < 5; i++) {
      await editor.press('ArrowLeft')
      carets.push(await editor.caret())
    }
    expect(carets).toEqual([10, 9, 8, 3, 2])
  })

  test('types before a chip at the start', async ({ editor }) => {
    await editor.start({ value: [chip('anna')] })
    await editor.press('ArrowLeft')
    await editor.expectTypingLandsAt('X@anna')
  })

  test('types between two chips', async ({ editor }) => {
    await editor.start({ value: [chip('a'), chip('b')] })
    await editor.press('ArrowLeft')
    await editor.expectTypingLandsAt('@aX@b')
  })

  test('types behind a chip at the end', async ({ editor }) => {
    await editor.start({ value: [text('hi '), chip('anna')] })
    await editor.expectTypingLandsAt('hi @annaX')
  })

  test('Home goes to the start of a line that ends with a chip', async ({ editor }) => {
    await editor.start({ value: [text('one\nhi '), chip('anna')] })
    await editor.press('Home')
    await editor.expectTypingLandsAt('one\nXhi @anna')
  })

  test('Shift+Home selects a line that ends with chips', async ({ editor }) => {
    await editor.start({ value: [text('hi '), chip('anna'), chip('boris')] })
    await editor.press('Shift+Home')
    await editor.expectTypingLandsAt('X')
  })

  test('Backspace removes a whole chip', async ({ editor }) => {
    await editor.start({ value: [text('hi '), chip('anna')] })
    await editor.press('Backspace')
    await editor.expectTypingLandsAt('hi X')
    await editor.expectCalls('chipDelete', ['anna'])
  })

  test('Delete removes a whole chip', async ({ editor }) => {
    await editor.start({ value: [text('a'), chip('anna'), text('b')] })
    await editor.press('Home', 'ArrowRight', 'Delete')
    await editor.expectTypingLandsAt('aXb')
    await editor.expectCalls('chipDelete', ['anna'])
  })

  test('starts a new line on both sides of a chip', async ({ editor }) => {
    await editor.start({ value: [chip('anna')] })
    await editor.press('Shift+Enter')
    await editor.expectTypingLandsAt('@anna\nX')
    await editor.press('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Shift+Enter')
    await editor.expectText('\n@anna\nX')
  })

  test('ArrowUp and ArrowDown reach lines that hold only chips', async ({ editor }) => {
    await editor.start({
      value: [text('ab\n'), chip('anna'), text('\n'), chip('bob'), text('\nab')],
    })
    // On "@bob", on "@anna", on "ab", and back down.
    await editor.press('ArrowUp')
    await expect.poll(() => editor.caret()).toBe(13)
    await editor.press('ArrowUp')
    await expect.poll(() => editor.caret()).toBe(8)
    await editor.press('ArrowUp')
    await expect.poll(() => editor.caret()).toBeLessThanOrEqual(2)
    await editor.press('ArrowDown')
    await expect.poll(() => editor.caret()).toBe(8)
    await editor.press('ArrowDown')
    await expect.poll(() => editor.caret()).toBe(13)
  })

  test('selects a chip as one unit with the keyboard', async ({ editor }) => {
    await editor.start({ value: [text('a '), chip('anna'), text(' b')] })
    await editor.press('ArrowLeft', 'ArrowLeft', 'Shift+ArrowLeft', 'Backspace')
    await editor.expectText('a  b')
  })

  test('is not editable inside', async ({ editor }) => {
    await editor.start({ value: [text('a '), chip('anna'), text(' b')] })
    await editor.box.getByText('@anna').dblclick()
    await editor.type('X')
    const value = await editor.value()
    const left = value.filter((s) => s.type === 'chip')
    // Replaced as a whole, or typed next to. Never changed.
    for (const c of left) expect(c).toMatchObject({ value: 'anna', displayText: 'anna' })
  })

  test('the ref inserts a chip', async ({ editor, page }) => {
    await editor.start({ value: [text('hi ')] })
    await page.evaluate(() =>
      window.harness.handle?.insertChip({ trigger: '@', value: 'zoe', displayText: 'Zoe' }),
    )
    await editor.expectText('hi @Zoe ')
    await editor.expectCalls('chipAdd', ['zoe'])
  })
})

test.describe('the ref', () => {
  test('reads and changes the text and the caret', async ({ editor, page }) => {
    await editor.start()
    const call = (run: string) =>
      page.evaluate((code) => new Function('h', code)(window.harness.handle), run)
    await call('h.setText("one two")')
    await editor.expectText('one two')
    await call('h.appendText(" three")')
    await editor.expectText('one two three')
    expect(await call('return h.getPlainText()')).toBe('one two three')
    await call('h.setSelection(4, 7)')
    expect(await call('return h.getSelection()')).toEqual({ start: 4, end: 7 })
    await editor.expectTypingLandsAt('one X three')
    await call('h.setCursorPosition(0)')
    await editor.expectTypingLandsAt('Yone X three', 'Y')
    await call('h.blur()')
    await expect(editor.box).not.toBeFocused()
    await call('h.focus()')
    await expect(editor.box).toBeFocused()
    await call('h.clear()')
    await editor.expectText('')
  })
})

test.describe('a new value from the app', () => {
  test('replaces the content', async ({ editor }) => {
    await editor.start({ value: [text('old')] })
    await editor.setValue([text('new '), chip('anna'), text('\n- item')])
    await editor.expectText('new @anna\n• item')
  })

  test('can empty the editor while typing', async ({ editor }) => {
    await editor.start()
    await editor.type('something')
    await editor.setValue([])
    await editor.expectText('')
    await editor.expectTypingLandsAt('X')
  })
})

test.describe('two editors on a page', () => {
  test('share chips through the clipboard', async ({ editor, page, browserName, headless }) => {
    test.skip(browserName === 'firefox' && headless, 'its clipboard only takes standard types')
    await editor.start({ second: true, value: [text('ask '), chip('anna'), text(' now')] })
    await editor.press('ControlOrMeta+a', 'ControlOrMeta+c')
    const second = page.getByRole('textbox', { name: 'Second' })
    await second.click()
    await editor.press('ControlOrMeta+v')
    await expect(second).toHaveText('ask @anna now')
    await expect(second.locator('[data-chip-value=anna]')).toHaveCount(1)
    await editor.expectText('ask @anna now')
  })

  test('have their own lists and undo steps', async ({ editor, page }) => {
    await editor.start({ second: true })
    await editor.type('first')
    const second = page.getByRole('textbox', { name: 'Second' })
    await second.click()
    await editor.type('hi @')
    await expect(editor.list).toHaveCount(1)
    await editor.press('Enter')
    await expect(second).toHaveText(/^hi @Anna Petrova/)
    await editor.expectText('first')
    await editor.box.click()
    await editor.press('ControlOrMeta+z')
    await editor.expectText('')
    await expect(second).toHaveText(/^hi @Anna Petrova/)
  })
})
