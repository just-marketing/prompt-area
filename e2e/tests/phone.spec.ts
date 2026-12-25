import { chip, expect, test, text } from './editor'

/** Runs on an emulated Android phone and an emulated iPhone. */
test.describe('on a phone', () => {
  test('a tap focuses the editor', async ({ editor }) => {
    await editor.open({ value: [text('ab')] })
    await editor.box.tap()
    await expect(editor.box).toBeFocused()
    await editor.focusAtEnd()
    await editor.expectTypingLandsAt('abX')
  })

  test('Enter adds a line instead of sending', async ({ editor }) => {
    await editor.start()
    await editor.type('one')
    await editor.press('Enter')
    await editor.expectTypingLandsAt('one\nX')
    await editor.expectCalls('submit', [])
  })

  test('a tap picks a suggestion, inside the screen', async ({ editor, page }) => {
    await editor.start()
    await editor.type('a longer first line @')
    await expect(editor.options).toHaveCount(4)
    const list = (await editor.list.boundingBox())!
    expect(list.x).toBeGreaterThanOrEqual(0)
    expect(list.x + list.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await editor.options.filter({ hasText: 'notes.md' }).tap()
    await editor.expectText('a longer first line @notes.md ')
  })

  test('a tap on a chip offers another one', async ({ editor }) => {
    await editor.open({ value: [chip('boris', { displayText: 'Boris Ivanov' }), text(' ok')] })
    await editor.box.getByText('@Boris Ivanov').tap()
    await editor.options.filter({ hasText: 'Anna' }).tap()
    await editor.expectText('@Anna Petrova ok')
  })

  test('the compact editor sends with its button', async ({ editor, page }) => {
    await editor.open({ component: 'compact' })
    await editor.box.tap()
    await editor.type('hello')
    await page.getByRole('button', { name: 'Send message' }).tap()
    await editor.expectCalls('submit', ['hello'])
  })

  test('nothing is wider than the screen', async ({ editor, page }) => {
    const files = [1, 2, 3, 4, 5].map((i) => ({ id: `${i}`, name: `a-long-file-name-${i}.pdf` }))
    await editor.open({ value: [text('x'.repeat(300))], props: { files } })
    const [content, screen] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ])
    expect(content).toBeLessThanOrEqual(screen)
  })

  test('a tap in the middle of an image opens it, and does not remove it', async ({
    editor,
    page,
  }) => {
    const url = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
    await editor.open({ props: { images: [{ id: '1', url, alt: 'A cat' }] } })
    await page.getByRole('button', { name: 'Open A cat' }).tap()
    await editor.expectCalls('imageClick', ['A cat'])
    await expect(page.getByRole('img', { name: 'A cat' })).toBeVisible()
  })
})
