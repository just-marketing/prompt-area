import type { Page } from '@playwright/test'
import { chip, expect, test, text, type Editor } from './editor'

test.describe('typing', () => {
  test('types on one line', async ({ editor }) => {
    await editor.start()
    await editor.type('The quick brown fox')
    await editor.expectText('The quick brown fox')
  })

  test('types several lines, one of them empty', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('one', 'two', '', 'three')
    await editor.expectText('one\ntwo\n\nthree')
  })

  for (const [language, sample] of [
    ['Bulgarian', 'Здравей, свят'],
    ['Japanese', 'こんにちは世界'],
    ['Arabic', 'مرحبا بالعالم'],
    ['emoji', 'ok 👍🏽 👨‍👩‍👧 🇧🇬 done'],
    ['accents', 'Ça va? Größe, naïve, żółć'],
  ]) {
    test(`takes ${language}`, async ({ editor, page }) => {
      await editor.start()
      await page.keyboard.insertText(sample)
      await editor.expectText(sample)
      await editor.expectTypingLandsAt(`${sample}X`)
    })
  }

  test('keeps several spaces, also at the end', async ({ editor }) => {
    await editor.start()
    await editor.type('a   b  ')
    await editor.expectText('a   b  ')
  })

  test('shows HTML as text', async ({ editor }) => {
    await editor.start({ props: { markdown: false } })
    await editor.type('<b>bold</b> & <br>')
    await editor.expectText('<b>bold</b> & <br>')
  })

  test('inserts in the middle', async ({ editor }) => {
    await editor.start()
    await editor.type('helo')
    await editor.press('ArrowLeft')
    await editor.expectTypingLandsAt('hello', 'l')
    expect(await editor.caret()).toBe(4)
  })

  test('starts a new line in the middle of a line', async ({ editor }) => {
    await editor.start()
    await editor.type('onetwo')
    await editor.press('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Shift+Enter')
    await editor.expectText('one\ntwo')
    await editor.expectTypingLandsAt('one\nXtwo')
  })
})

test.describe('deleting', () => {
  test('Backspace joins two lines', async ({ editor }) => {
    await editor.start({ value: [text('one\ntwo')] })
    await editor.press('Home', 'Backspace')
    await editor.expectText('onetwo')
    await editor.expectTypingLandsAt('oneXtwo')
  })

  test('Delete joins two lines', async ({ editor }) => {
    await editor.start({ value: [text('one\ntwo')] })
    await editor.press('ArrowUp', 'End', 'Delete')
    await editor.expectText('onetwo')
    await editor.expectTypingLandsAt('oneXtwo')
  })

  test('Backspace removes an empty line', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('one', '', '')
    await editor.press('Backspace')
    await editor.expectText('one\n')
    await editor.expectTypingLandsAt('one\nX')
  })

  for (const [name, keys] of [
    ['Backspace', ['Backspace']],
    ['Delete', ['ArrowLeft', 'Delete']],
  ] as const) {
    test(`${name} empties the last line and keeps it`, async ({ editor }) => {
      await editor.start({ value: [text('one\n2')] })
      await editor.press(...keys)
      await editor.expectText('one\n')
      await editor.press('Enter')
      await editor.expectCalls('submit', ['one\n'])
    })
  }

  test('deletes a whole word', async ({ editor }) => {
    await editor.start()
    await editor.type('alpha beta gamma')
    await editor.press('Control+Backspace')
    await editor.expectText('alpha beta ')
  })

  for (const [name, keys] of [
    ['Control+Backspace', ['Control+Backspace']],
    ['Control+Delete', ['Home', 'Control+Delete']],
  ] as const) {
    test(`${name} deletes the last word below an empty line`, async ({ editor }) => {
      await editor.start({ value: [text('one\n\ntwo')] })
      await editor.press(...keys)
      await editor.expectText('one\n\n')
      await editor.expectTypingLandsAt('one\n\nX')
    })
  }

  test('Control+Delete deletes the word behind a new line break', async ({ editor }) => {
    await editor.start({ value: [text('one\ntwo\nsix')] })
    await editor.press('ArrowUp', 'Home', 'Shift+Enter', 'Control+Delete')
    await editor.expectText('one\n\n\nsix')
  })

  test('selecting all and deleting brings the placeholder back', async ({ editor, page }) => {
    await editor.start({ value: [text('one\n**two** '), chip('anna')] })
    await expect(page.getByText('Ask anything')).toBeHidden()
    await editor.press('ControlOrMeta+a', 'Backspace')
    await editor.expectText('')
    await expect(page.getByText('Ask anything')).toBeVisible()
    await editor.expectTypingLandsAt('X')
  })

  test('typing replaces a selection over several lines', async ({ editor }) => {
    await editor.start({ value: [text('aaa\nbbb\nccc')] })
    await editor.press('ArrowLeft', 'Shift+ArrowUp', 'Shift+ArrowUp')
    await editor.expectTypingLandsAt('aaXc')
  })

  for (const [name, value, keys, expected] of [
    ['the last line', 'one\ntwo', ['Shift+Home'], 'one\nX'],
    ['the last line below an empty line', 'one\n\ntwo', ['Shift+Home'], 'one\n\nX'],
    ['a bold last line', 'one\n**two**', ['Shift+Home'], 'one\nX'],
    ['the last two lines', 'one\ntwo\nsix', ['Shift+ArrowUp', 'Shift+Home'], 'one\nX'],
    ['the last line and its line break', 'one\ntwo', ['Shift+Home', 'Shift+ArrowLeft'], 'oneX'],
  ] as const) {
    test(`typing replaces ${name}`, async ({ editor }) => {
      await editor.start({ value: [text(value)] })
      await editor.press(...keys)
      await editor.expectTypingLandsAt(expected)
    })
  }
})

test.describe('moving the caret', () => {
  test('Home and End stay on the line', async ({ editor }) => {
    await editor.start({ value: [text('one\ntwo\nthree')] })
    await editor.press('ArrowUp', 'Home')
    await editor.expectTypingLandsAt('one\nXtwo\nthree')
    await editor.press('End')
    await editor.expectTypingLandsAt('one\nXtwoY\nthree', 'Y')
  })

  test('up and down cross short and empty lines', async ({ editor }) => {
    await editor.start({ value: [text('abcdef\nab\n\nabcdef')] })
    const carets = []
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown']) {
      await editor.press(key)
      carets.push(await editor.caret())
    }
    expect(carets).toEqual([10, 9, 6, 9, 10, 17])
  })

  test('a click behind a line puts the caret at its end', async ({ editor }) => {
    await editor.start({ value: [text('short\na longer line')] })
    const box = (await editor.box.boundingBox())!
    await editor.page.mouse.click(box.x + box.width - 10, box.y + 8)
    await editor.expectTypingLandsAt('shortX\na longer line')
  })

  test('a double click selects a word', async ({ editor }) => {
    await editor.start({ value: [text('some word here')] })
    const word = await editor.box.evaluate((box) => {
      const range = document.createRange()
      range.setStart(box.firstChild!, 5)
      range.setEnd(box.firstChild!, 9)
      const { x, y, width, height } = range.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2 }
    })
    await editor.page.mouse.dblclick(word.x, word.y)
    await editor.expectTypingLandsAt('some X here')
  })

  for (const [how, leave] of Object.entries({
    'after blur()': (page: Page) => page.evaluate(() => window.harness.handle?.blur()),
    'after a click elsewhere': (page: Page) => page.getByLabel('Other field').click(),
  })) {
    test(`focus() brings the caret back to where it was ${how}`, async ({ editor, page }) => {
      await editor.start({ value: [text('abc def')] })
      await editor.press('ArrowLeft', 'ArrowLeft')
      await leave(page)
      await expect(editor.box).not.toBeFocused()
      await page.evaluate(() => window.harness.handle?.focus())
      await editor.expectTypingLandsAt('abc dXef')
    })
  }

  test('Tab leaves the editor', async ({ editor, page }) => {
    await editor.start({ value: [text('plain')] })
    await editor.press('Tab')
    await expect(page.getByLabel('Other field')).toBeFocused()
    await editor.expectText('plain')
  })
})

test.describe('sending', () => {
  test('Enter sends and empties the editor', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('one', 'two')
    await editor.press('Enter')
    await editor.expectText('')
    await editor.expectCalls('submit', ['one\ntwo'])
    await editor.expectTypingLandsAt('X')
  })

  test('Enter adds a line when submitOnEnter is off', async ({ editor }) => {
    await editor.start({ props: { submitOnEnter: false } })
    await editor.type('one')
    await editor.press('Enter')
    await editor.expectTypingLandsAt('one\nX')
    await editor.expectCalls('submit', [])
  })

  test('Escape calls onEscape', async ({ editor }) => {
    await editor.start({ value: [text('keep')] })
    await editor.press('Escape')
    await editor.expectCalls('escape', [undefined])
    await editor.expectText('keep')
  })
})

test.describe('limits and states', () => {
  test('maxLength stops typing and keeps the caret', async ({ editor }) => {
    await editor.start({ props: { maxLength: 5 } })
    await editor.type('1234567')
    await editor.expectText('12345')
    await editor.press('ArrowLeft', 'ArrowLeft', 'Backspace')
    await editor.expectTypingLandsAt('12X45')
  })

  test('maxLength keeps a chip that is past it', async ({ editor }) => {
    const value = [text('1234 '), chip('anna'), text(' ')]
    await editor.start({ value, props: { maxLength: 6 } })
    await editor.type('z')
    await editor.expectText('1234 @anna ')
    await editor.press('Backspace')
    await editor.expectText('1234 @anna')
    await editor.press('Backspace', 'Backspace')
    await editor.expectText('1234')
    await editor.type('5678')
    await editor.expectText('123456')
  })

  test('maxLength does not cut an emoji in half', async ({ editor, page }) => {
    await editor.start({ props: { maxLength: 5 } })
    await editor.type('1234')
    await page.keyboard.insertText('👍')
    await editor.expectText('1234')
  })

  test('a disabled editor takes no input', async ({ editor }) => {
    await editor.open({ value: [text('keep '), chip('anna')], props: { disabled: true } })
    await editor.box.click({ force: true })
    await editor.type('abc')
    await editor.press('Backspace', 'Enter')
    await editor.expectText('keep @anna')
    await editor.expectCalls('submit', [])
    await expect(editor.box).toHaveAttribute('aria-disabled', 'true')
  })

  test('works again after it was disabled', async ({ editor }) => {
    await editor.start({ value: [text('ab')] })
    await editor.setProps({ disabled: true })
    await expect(editor.box).toHaveAttribute('contenteditable', 'false')
    await editor.setProps({ disabled: false })
    await editor.focusAtEnd()
    await editor.expectTypingLandsAt('abX')
  })

  test('autoFocus puts the caret in the editor', async ({ editor }) => {
    await editor.open({ props: { autoFocus: true } })
    await expect(editor.box).toBeFocused()
    await editor.expectTypingLandsAt('X')
  })

  test('works in strict mode', async ({ editor }) => {
    await editor.start({ strict: true, props: { autoGrow: true } })
    await editor.typeLines('- one', 'two **bold**')
    await editor.expectText('• one\n• two **bold**')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('• one\n• ')
  })
})

test.describe('growing', () => {
  const height = (editor: { box: import('@playwright/test').Locator }) =>
    editor.box.evaluate((box) => box.getBoundingClientRect().height)

  test('grows with the text, scrolls at the limit, shrinks on blur', async ({ editor, page }) => {
    await editor.start({ props: { autoGrow: true, minHeight: 40, maxHeight: 150 } })
    expect(await height(editor)).toBeCloseTo(40, 0)
    await editor.typeLines('1', '2', '3', '4')
    await expect.poll(() => height(editor)).toBeGreaterThan(80)
    await editor.press('Shift+Enter')
    await editor.typeLines('5', '6', '7', '8', '9', '10')
    await expect.poll(() => height(editor)).toBeCloseTo(150, 0)
    // The line being typed stays in view.
    await expect.poll(() => editor.box.evaluate((box) => box.scrollTop)).toBeGreaterThan(20)
    await page.getByLabel('Other field').focus()
    await expect.poll(() => height(editor)).toBeCloseTo(40, 0)
  })

  test('shrinks when lines are deleted', async ({ editor }) => {
    await editor.start({ props: { autoGrow: true, minHeight: 40 } })
    await editor.typeLines('1', '2', '3', '4', '5', '6')
    await expect.poll(() => height(editor)).toBeGreaterThan(120)
    await editor.press('ControlOrMeta+a', 'Backspace')
    await expect.poll(() => height(editor)).toBeCloseTo(40, 0)
  })

  test('refits the text when the width changes', async ({ editor, page }) => {
    await page.setViewportSize({ width: 360, height: 700 })
    await editor.start({ props: { autoGrow: true, minHeight: 24 } })
    await editor.type('This sentence needs two lines in a narrow window, one in a wide one')
    const height = () => editor.box.evaluate((el) => el.clientHeight)
    await expect.poll(height).toBeGreaterThan(40)
    await page.setViewportSize({ width: 900, height: 700 })
    await page.locator('#frame').evaluate((el) => (el.style.maxWidth = 'none'))
    await expect.poll(height).toBeLessThan(30)
  })

  test('wraps long words instead of widening', async ({ editor }) => {
    await editor.start()
    const before = await editor.box.evaluate((box) => box.clientWidth)
    await editor.type('x'.repeat(200))
    expect(await editor.box.evaluate((box) => [box.clientWidth, box.scrollWidth])).toEqual([
      before,
      before,
    ])
  })
})

test.describe('selecting with the mouse', () => {
  /** The middle of some text on the page, or its left edge. */
  const find = (editor: Editor, words: string, edge = false) =>
    editor.box.evaluate(
      (box, [value, left]) => {
        const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) {
          const node = walker.currentNode as Text
          const start = node.data.indexOf(value)
          if (start < 0) continue
          const range = document.createRange()
          range.setStart(node, start)
          range.setEnd(node, start + value.length)
          const { x, y, width, height } = range.getBoundingClientRect()
          return [left ? x + 1 : x + width / 2, y + height / 2] as const
        }
        throw new Error(`"${value}" is not on the page`)
      },
      [words, edge] as const,
    )

  test('Shift and a click select up to there', async ({ editor, page }) => {
    await editor.start({ value: [text('one two\nthree four')] })
    await page.mouse.click(...(await find(editor, 'two', true)))
    await page.keyboard.down('Shift')
    await page.mouse.click(...(await find(editor, 'four', true)))
    await page.keyboard.up('Shift')
    await editor.type('X')
    await editor.expectText('one Xfour')
  })

  test('dragging selected text changes nothing', async ({ editor, page }) => {
    await editor.start({ value: [text('one two three')] })
    const from = await find(editor, 'one')
    const to = await find(editor, 'three')
    await page.mouse.dblclick(...from)
    await page.mouse.move(...from)
    await page.mouse.down()
    await page.mouse.move(...to, { steps: 8 })
    await page.mouse.up()
    await editor.expectText('one two three')
  })
})

test.describe('while the app works too', () => {
  test('typing survives many renders', async ({ editor, page }) => {
    await editor.start()
    await page.evaluate(() => {
      let count = 0
      const timer = setInterval(() => {
        window.harness.setProps({ placeholder: `Tip ${count++}` })
        if (count > 150) clearInterval(timer)
      }, 5)
    })
    await editor.type('the quick brown fox jumps over **it** again')
    await editor.expectText('the quick brown fox jumps over **it** again')
  })

  test('text that arrives in pieces keeps its shape', async ({ editor, page }) => {
    await editor.start()
    for (const piece of ['Hel', 'lo **w', 'orld**\n- a', 'b\n']) {
      await page.evaluate((p) => window.harness.handle?.appendText(p), piece)
    }
    await editor.expectText('Hello **world**\n- ab\n')
  })

  test('a text set by the app can be undone', async ({ editor, page }) => {
    await editor.start({ value: [text('one')] })
    await page.evaluate(() => window.harness.handle?.setText('a\nb'))
    await editor.expectText('a\nb')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('one')
  })
})

test('the caret stays in view while a long text scrolls', async ({ editor, page }) => {
  const lines = Array.from({ length: 60 }, (_, i) => `line ${i}`).join('\n')
  await editor.start({ value: [text(lines)], props: { maxHeight: 120 } })
  const isInView = () =>
    editor.box.evaluate((box) => {
      const caret = getSelection()!.getRangeAt(0).getBoundingClientRect()
      const { top, bottom } = box.getBoundingClientRect()
      return caret.height > 0 && caret.top >= top - 2 && caret.bottom <= bottom + 2
    })
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowUp')
  await editor.type('X')
  await expect.poll(isInView).toBe(true)
  await editor.press('Shift+Enter')
  await editor.type('new')
  await expect.poll(isInView).toBe(true)
})

test('the arrow keys and End follow wrapped lines', async ({ editor, page }) => {
  await page.setViewportSize({ width: 320, height: 600 })
  const words = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron'
  await editor.start({ value: [text(words)] })
  await editor.press('ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'End')
  await editor.expectTypingLandsAt(`${words}X`)
})
