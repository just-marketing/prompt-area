import { expect, test, text } from './editor'

const pdf = { name: 'plan.pdf', type: 'application/pdf', size: 2048 }
const png = { name: 'photo.png', type: 'image/png' }

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

test.describe('files', () => {
  test('drops files and goes on typing', async ({ editor, page }) => {
    await editor.open({ takesFiles: true, value: [text('see ')] })
    await editor.dragFiles([pdf, png])
    const strip = page.getByRole('list', { name: 'Attached files' })
    await expect(strip.getByRole('listitem')).toHaveCount(2)
    await expect(strip).toContainText('plan.pdf')
    await expect(strip).toContainText('PDF · 2.0 KB')
    await editor.expectCalls('files', [{ source: 'drop', names: ['plan.pdf', 'photo.png'] }])
    await expect(editor.box).toBeFocused()
  })

  test('says what went wrong with a file, also on small cards', async ({ editor, page }) => {
    const files = Array.from({ length: 4 }, (_, i) => ({ id: `${i}`, name: `${i}.pdf` }))
    await editor.open({
      props: { files: [{ ...files[0], error: 'Too large' }, ...files.slice(1)] },
    })
    const card = await page.getByRole('listitem').first().boundingBox()
    const error = await page.getByText('Too large').boundingBox()
    expect(error!.width).toBeGreaterThan(40)
    expect(error!.y + error!.height).toBeLessThanOrEqual(card!.y + card!.height)
  })

  test('shows where to drop only while files are over it', async ({ editor, page }) => {
    await editor.open({ takesFiles: true, props: { dropLabel: 'Drop it here' } })
    await editor.dragFiles([pdf], 'stay')
    await expect(page.getByText('Drop it here')).toBeVisible()
    await editor.dragFiles([pdf], 'leave')
    await expect(page.getByText('Drop it here')).toBeHidden()
    await editor.expectCalls('files', [])
  })

  test('takes no files while disabled', async ({ editor, page }) => {
    await editor.open({ takesFiles: true, props: { disabled: true } })
    await editor.dragFiles([pdf], 'stay')
    await expect(page.getByText('Drop files to attach')).toBeHidden()
    await editor.dragFiles([pdf])
    await editor.expectCalls('files', [])
  })

  test('takes a pasted file', async ({ editor }) => {
    await editor.start({ takesFiles: true, value: [text('see ')] })
    await editor.pasteFiles(png)
    await editor.expectCalls('files', [{ source: 'paste', names: ['photo.png'] }])
    await editor.expectText('see ')
  })

  test('folds more than three files and removes them', async ({ editor, page }) => {
    const files = Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, name: `file${i}.txt` }))
    await editor.open({ props: { files } })
    const strip = page.getByRole('list', { name: 'Attached files' })
    await expect(strip.getByRole('listitem')).toHaveCount(4)
    await page.getByRole('button', { name: '+2 more' }).click()
    const rest = page.getByRole('list', { name: 'More attached files' })
    await expect(rest.getByRole('listitem')).toHaveCount(2)
    await page.getByRole('button', { name: 'Remove file4.txt' }).click()
    await expect(rest.getByRole('listitem')).toHaveCount(1)
    await page.getByRole('button', { name: 'Show less' }).click()
    await expect(rest).toBeHidden()
    await page.getByRole('button', { name: 'Remove file0.txt' }).click()
    await expect(strip.getByRole('listitem')).toHaveCount(3)
    await expect(page.getByRole('button', { name: /more/ })).toBeHidden()
  })

  test('removing a file does not count as opening it', async ({ editor, page }) => {
    await editor.open({
      props: {
        files: [
          { id: '1', name: 'a.txt' },
          { id: '2', name: 'b.txt' },
        ],
      },
    })
    await page.getByRole('button', { name: 'Remove a.txt' }).click()
    await editor.expectCalls('fileClick', [])
    await page.getByRole('button', { name: 'Open b.txt' }).click()
    await editor.expectCalls('fileClick', ['b.txt'])
  })

  test('keeps the name of a loading file readable', async ({ editor, page }) => {
    const files = [{ id: '1', name: 'report.pdf', loading: true }]
    await editor.open({ props: { files } })
    const name = page.getByText('report.pdf')
    // Nothing covers the name, apart from the invisible button that opens the file.
    expect(
      await name.evaluate((el) => {
        const { left, top, height } = el.getBoundingClientRect()
        const onTop = document.elementsFromPoint(left + 5, top + height / 2)
        return onTop.find((other) => !other.matches('button')) === el
      }),
    ).toBe(true)
  })

  test('the spinner of a file is as dark as its icon in an app that sets a border color', async ({
    editor,
    page,
  }) => {
    await editor.open({ props: { files: [{ id: '1', name: 'report.pdf', loading: true }] } })
    // As shadcn's global styles do.
    await page.addStyleTag({ content: '@layer base { * { border-color: rgb(255, 0, 0) } }' })
    const { border, color } = await page
      .getByRole('listitem')
      .locator('.animate-spin')
      .evaluate((el) => {
        const style = getComputedStyle(el)
        return { border: style.borderBottomColor, color: style.color }
      })
    expect(border).toBe(color)
  })

  test('shows and removes images', async ({ editor, page }) => {
    await editor.open({ props: { images: [{ id: '1', url: PIXEL, alt: 'A cat' }] } })
    await expect(page.getByRole('img', { name: 'A cat' })).toBeVisible()
    await page.getByRole('button', { name: 'Remove A cat' }).click()
    await expect(page.getByRole('img', { name: 'A cat' })).toBeHidden()
  })

  test('opens files from the keyboard', async ({ editor, page }) => {
    await editor.open({ props: { files: [{ id: '1', name: 'a.txt' }] } })
    await page.getByRole('button', { name: 'Open a.txt' }).focus()
    await editor.press('Enter', 'Space')
    await editor.expectCalls('fileClick', ['a.txt', 'a.txt'])
    await editor.expectCalls('submit', [])
  })
})
