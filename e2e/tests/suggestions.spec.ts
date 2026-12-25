import { chip, expect, test, text } from './editor'

test.describe('suggestions', () => {
  test('lists people and files in groups', async ({ editor }) => {
    await editor.start()
    await editor.type('Hi @')
    await expect(
      editor.list.getByRole('group', { name: 'People' }).getByRole('option'),
    ).toHaveCount(2)
    await expect(editor.list.getByRole('group', { name: 'Files' }).getByRole('option')).toHaveCount(
      2,
    )
  })

  test('picks with the keyboard', async ({ editor }) => {
    await editor.start()
    await editor.type('Hi @')
    await expect(editor.options).toHaveCount(4)
    await editor.press('ArrowDown', 'ArrowDown', 'ArrowUp')
    await expect(editor.list.getByRole('option', { selected: true })).toContainText('Boris')
    await editor.press('Enter')
    await expect(editor.list).toBeHidden()
    await editor.type('please')
    await editor.expectText('Hi @Boris Ivanov please')
    expect((await editor.value()).find((s) => s.type === 'chip')).toMatchObject({
      value: 'boris',
      data: { id: 2 },
    })
    await editor.expectCalls('chipAdd', ['boris'])
    await editor.expectCalls('submit', [])
  })

  test('stops at both ends of the list', async ({ editor }) => {
    await editor.start()
    await editor.type('@')
    await expect(editor.options).toHaveCount(4)
    await editor.press('ArrowUp')
    await expect(editor.options.first()).toHaveAttribute('aria-selected', 'true')
    await editor.press(...Array<string>(6).fill('ArrowDown'))
    await expect(editor.options.last()).toHaveAttribute('aria-selected', 'true')
  })

  test('Tab picks too', async ({ editor }) => {
    await editor.start()
    await editor.type('@not')
    await expect(editor.options).toHaveCount(1)
    await editor.press('Tab')
    await editor.expectText('@notes.md ')
  })

  test('picks with the mouse', async ({ editor }) => {
    await editor.start()
    await editor.type('ask @bor')
    await editor.options.filter({ hasText: 'Boris' }).click()
    await editor.type('now')
    await editor.expectText('ask @Boris Ivanov now')
  })

  test('narrows and widens while typing', async ({ editor }) => {
    await editor.start()
    await editor.type('@an')
    await expect(editor.options).toHaveCount(2)
    await editor.type('n')
    await expect(editor.options).toHaveCount(1)
    await editor.press('Backspace', 'Backspace', 'Backspace')
    await expect(editor.options).toHaveCount(4)
    await editor.press('Backspace')
    await expect(editor.list).toBeHidden()
  })

  test('Escape closes the list and keeps the text', async ({ editor }) => {
    await editor.start()
    await editor.type('mail @an')
    await expect(editor.list).toBeVisible()
    await editor.press('Escape')
    await expect(editor.list).toBeHidden()
    await editor.expectText('mail @an')
    await editor.expectCalls('escape', [])
  })

  test('a click elsewhere closes the list', async ({ editor, page }) => {
    await editor.start()
    await editor.type('@')
    await expect(editor.list).toBeVisible()
    await page.getByText('Text below').click({ force: true })
    await expect(editor.list).toBeHidden()
  })

  test('does not open inside a word or an email address', async ({ editor }) => {
    await editor.start()
    await editor.type('me@an')
    await editor.expectText('me@an')
    await expect(editor.list).toBeHidden()
  })

  test('commands open only at the start of a line', async ({ editor }) => {
    await editor.start()
    await editor.type('a /')
    await editor.expectText('a /')
    await expect(editor.list).toBeHidden()
    await editor.press('Shift+Enter')
    await editor.type('/tr')
    await expect(editor.options).toHaveText(['translate'])
    await editor.press('Enter')
    await editor.expectText('a /\n/translate ')
  })

  test('Space turns a new tag into a chip, Backspace turns it back', async ({ editor }) => {
    await editor.start()
    await editor.type('fix #wild ')
    await editor.expectText('fix #wild ')
    expect((await editor.value()).filter((s) => s.type === 'chip')).toHaveLength(1)
    await editor.press('Backspace', 'Backspace')
    await editor.expectText('fix #wild')
    expect((await editor.value()).filter((s) => s.type === 'chip')).toHaveLength(0)
  })

  test('undo closes the list', async ({ editor }) => {
    await editor.start()
    await editor.type('@')
    await expect(editor.list).toBeVisible()
    await editor.press('ControlOrMeta+z')
    await expect(editor.list).toBeHidden()
    await editor.expectText('')
  })

  test('disabling the editor closes the list', async ({ editor }) => {
    await editor.start()
    await editor.type('@')
    await expect(editor.list).toBeVisible()
    await editor.setProps({ disabled: true })
    await expect(editor.list).toBeHidden()
  })

  test('a click on a chip offers another one in its place', async ({ editor }) => {
    await editor.start({
      value: [text('a '), chip('boris', { displayText: 'Boris Ivanov' }), text(' b')],
    })
    await editor.box.getByText('@Boris Ivanov').click()
    await expect(editor.list.getByRole('option', { selected: true })).toContainText('Boris')
    await editor.options.filter({ hasText: 'report.pdf' }).click()
    await editor.expectText('a @report.pdf b')
    await editor.expectCalls('chipClick', ['boris'])
    await editor.expectCalls('chipDelete', ['boris'])
  })

  test('a launch trigger never reaches the text', async ({ editor }) => {
    await editor.start()
    await editor.type('go !')
    await editor.expectText('go !picked ')
    await editor.expectCalls('launch', [{ text: 'go ', cursorPosition: 3 }])
  })

  test('a callback trigger runs after its character', async ({ editor }) => {
    await editor.start()
    await editor.type('~')
    await editor.expectText('~')
    await editor.expectCalls('callback', ['~'])
  })
})

test.describe('a slow search', () => {
  test('ignores an older answer that arrives late', async ({ editor, page }) => {
    await editor.start()
    await editor.type('+p')
    await expect(editor.list).toContainText('Loading')
    await editor.type('r')
    await expect(editor.options).toHaveText(['Prague'])
    // The answer for "p" would come now.
    await page.waitForTimeout(500)
    await expect(editor.options).toHaveText(['Prague'])
  })

  test('says when nothing was found', async ({ editor }) => {
    await editor.start()
    await editor.type('+zzz')
    await expect(editor.list).toContainText('No such city')
  })

  test('shows an error and recovers', async ({ editor }) => {
    await editor.start()
    await editor.type('+fail')
    await editor.expectCalls('searchError', [undefined])
    await expect(editor.list).not.toContainText('Loading')
    await editor.press(...Array<string>(4).fill('Backspace'))
    await editor.type('sof')
    await expect(editor.options).toHaveText(['Sofia'])
    await editor.press('Enter')
    await editor.expectText('+Sofia ')
  })

  test('does not reopen after Escape', async ({ editor, page }) => {
    await editor.start()
    await editor.type('+p')
    await editor.press('Escape')
    await page.waitForTimeout(500)
    await expect(editor.list).toBeHidden()
  })
})

test.describe('where the list opens', () => {
  const place = (editor: { page: import('@playwright/test').Page }) =>
    editor.page.evaluate(() => {
      const box = document.querySelector('[role=textbox]')!.getBoundingClientRect()
      const popover = document.querySelector('[role=listbox]')
      const list = popover!.getBoundingClientRect()
      const onTop = document.elementFromPoint(list.left + 20, list.top + 20)
      return {
        left: list.left - box.left,
        below: list.top - box.top,
        above: box.bottom - list.bottom,
        inside:
          list.left >= 0 && list.right <= innerWidth && list.top >= 0 && list.bottom <= innerHeight,
        reachable: !!popover!.contains(onTop),
      }
    })

  for (const zoom of ['0.8', '1.5']) {
    test(`at the trigger on a page with a CSS zoom of ${zoom}`, async ({ editor, page }) => {
      await editor.start()
      await page.evaluate((value) => (document.documentElement.style.zoom = value), zoom)
      const trigger = () =>
        editor.box.evaluate((box) => {
          const range = document.createRange()
          range.selectNodeContents(box)
          const { right, bottom } = range.getBoundingClientRect()
          return { right, bottom }
        })
      await editor.type('hello ')
      const before = await trigger()
      await editor.type('@')
      await expect(editor.options).toHaveCount(4)
      const list = (await editor.list.boundingBox())!
      expect(Math.abs(list.x - before.right)).toBeLessThan(8)
      expect(Math.abs(list.y - before.bottom)).toBeLessThan(16)
    })
  }

  for (const around of ['dialog', 'clipping-dialog', 'scaled'] as const) {
    test(`next to the text, ${around}`, async ({ editor }) => {
      await editor.start({ around })
      await editor.type('hi @')
      await expect(editor.options).toHaveCount(4)
      const { left, below, reachable } = await place(editor)
      expect(left).toBeGreaterThan(0)
      expect(left).toBeLessThan(60)
      expect(below).toBeGreaterThan(10)
      expect(below).toBeLessThan(50)
      expect(reachable).toBe(true)
      await editor.options.filter({ hasText: 'notes.md' }).click()
      await editor.expectText('hi @notes.md ')
    })
  }

  test('above the text at the bottom of the page', async ({ editor }) => {
    await editor.start({ around: 'page-bottom' })
    await editor.type('@')
    await expect(editor.options).toHaveCount(4)
    // Wait for the opening animation, which moves the list.
    await expect.poll(async () => (await place(editor)).above).toBeGreaterThan(0)
    await expect.poll(async () => (await place(editor)).inside).toBe(true)
  })

  test('follows the text when something scrolls', async ({ editor, page }) => {
    await editor.start({ around: 'scroller' })
    await editor.type('@')
    await expect(editor.options).toHaveCount(4)
    await page.waitForTimeout(300)
    const before = await place(editor)
    await page.getByTestId('scroller').evaluate((el) => void (el.scrollTop = 60))
    await expect
      .poll(async () => Math.abs((await place(editor)).below - before.below))
      .toBeLessThan(2)
  })
})
