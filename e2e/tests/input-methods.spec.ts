import { expect, test } from './editor'

/** Chromium is the only browser that lets a test drive an input method. */
test.describe('input methods', () => {
  test.skip(({ browserName }) => browserName !== 'chromium')

  test('composes Japanese and undoes it in one step', async ({ editor, page }) => {
    await editor.start()
    await editor.type('a ')
    await page.waitForTimeout(700)
    const ime = await page.context().newCDPSession(page)
    for (const part of ['n', 'に', 'にh', 'にほ', 'にほん']) {
      await ime.send('Input.imeSetComposition', {
        text: part,
        selectionStart: part.length,
        selectionEnd: part.length,
      })
      await editor.expectText(`a ${part}`)
    }
    await ime.send('Input.insertText', { text: '日本' })
    await editor.expectText('a 日本')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('a ')
    await editor.press('ControlOrMeta+Shift+z')
    await editor.expectText('a 日本')
  })

  test('searches with a composed word', async ({ editor, page }) => {
    await editor.start()
    await editor.type('@')
    await expect(editor.options).toHaveCount(4)
    const ime = await page.context().newCDPSession(page)
    await ime.send('Input.imeSetComposition', { text: 'an', selectionStart: 2, selectionEnd: 2 })
    await ime.send('Input.insertText', { text: 'ann' })
    await expect(editor.options).toHaveCount(1)
    await editor.press('Enter')
    await editor.expectText('@Anna Petrova ')
  })
})
