import type { Page } from '@playwright/test'
import type { InputRequest } from 'prompt-area'
import { expect, test, text } from './editor'

const words: InputRequest = { id: 'words', type: 'text', question: 'What went wrong?' }
const choice: InputRequest = {
  id: 'choice',
  type: 'choice',
  question: 'Which one?',
  options: [
    { value: 'a', label: 'First' },
    { value: 'b', label: 'Second' },
  ],
}
const images: InputRequest = { id: 'images', type: 'image', question: 'Show me', max: 2 }

const png = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('x') }
const pdf = { name: 'b.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }

const editorField = (page: Page) => page.getByLabel('Message', { exact: true })

const editorAnswer = (page: Page) => page.getByRole('textbox', { description: 'Show me' })

/** Longer than the time in which a new request ignores the keyboard. */
const HOLD_MS = 600

test.describe('a request in place of the input', () => {
  test('brings back the text, the caret and undo', async ({ editor, page }) => {
    await editor.start({ takesRequests: true, value: [text('hello ')] })
    await editor.type('world')
    await editor.press('ArrowLeft', 'ArrowLeft')
    await editor.ask(words)
    const answer = page.getByRole('textbox', { description: 'What went wrong?' })
    await expect(answer).toBeFocused()
    await expect(editorField(page)).toBeHidden()
    await page.waitForTimeout(HOLD_MS)
    await editor.type('It broke')
    await editor.press('Enter')
    await editor.expectCalls('answer', [{ id: 'words', text: 'It broke', values: [], files: [] }])
    await expect(editorField(page)).toBeFocused()
    await editor.expectTypingLandsAt('hello worXld')
    await editor.press('ControlOrMeta+z')
    await editor.expectText('hello world')
    await editor.expectCalls('submit', [])
  })

  test('is not answered by keys meant for the input', async ({ editor, page }) => {
    await page.clock.install({ time: 0 })
    await editor.start({ takesRequests: true })
    await editor.type('version ')
    await page.clock.pauseAt(60_000)
    await editor.ask(choice)
    const group = page.getByRole('group', { name: 'Which one?' })
    await expect(group).toBeVisible()
    await editor.press('1', 'Escape')
    await expect(group).toBeVisible()
    await editor.expectCalls('answer', [])
    await editor.expectCalls('skip', [])
    await page.clock.runFor(HOLD_MS)
    await editor.press('2')
    await editor.expectCalls('answer', [{ id: 'choice', text: '', values: ['b'], files: [] }])
    await editor.expectText('version ')
  })

  test('keeps the focus from one request to the next', async ({ editor, page }) => {
    await editor.start({ takesRequests: true })
    await editor.ask(words, choice, images)
    await page.waitForTimeout(HOLD_MS)
    await editor.type('one')
    await editor.press('Enter')
    await expect(page.getByRole('group', { name: 'Which one?' })).toBeVisible()
    await editor.press('1')
    await expect(page.getByRole('group', { name: 'Show me' })).toBeVisible()
    await editor.press('Escape')
    await editor.expectCalls('skip', ['images'])
    await expect(editorField(page)).toBeFocused()
  })

  test('takes picked files that fit, and a comment', async ({ editor, page }) => {
    await editor.start({ takesRequests: true })
    await editor.ask(images)
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Add images' }).click()
    await (await chooser).setFiles([png, pdf])
    await expect(page.getByRole('alert')).toHaveText('Only images can be added here.')
    await expect(page.getByRole('status')).toHaveText('1/2')
    await page.getByRole('button', { name: 'Open a.png' }).click()
    await editor.expectCalls('fileClick', ['a.png'])
    await editorAnswer(page).click()
    await editor.type('the first page')
    await page.getByRole('button', { name: 'Send message' }).click()
    await editor.expectCalls('answer', [
      { id: 'images', text: 'the first page', values: [], files: ['a.png'] },
    ])
    await expect(editorField(page)).toBeFocused()
  })

  test('takes files dropped anywhere on it', async ({ editor, page }) => {
    await editor.start({ takesRequests: true })
    await editor.ask(images)
    const dropped = [{ name: 'a.png', type: 'image/png' }]
    await editor.dragFiles(dropped, 'drop', page.getByText('Show me'))
    await expect(page.getByRole('status')).toHaveText('1/2')
  })

  test('leaves the focus alone when it is elsewhere', async ({ editor, page }) => {
    await editor.start({ takesRequests: true })
    await page.getByLabel('Other field').click()
    await editor.ask(words)
    await expect(page.getByRole('group', { name: 'What went wrong?' })).toBeVisible()
    await expect(page.getByLabel('Other field')).toBeFocused()
    await page.getByRole('button', { name: 'Skip question' }).click()
    await editor.expectCalls('skip', ['words'])
  })

  test('leaves the focus alone after a click on the text of the page', async ({ editor, page }) => {
    await editor.start({ takesRequests: true })
    await editor.box.click()
    await page.getByText('Text below').dblclick({ position: { x: 8, y: 8 } })
    const selected = () => page.evaluate(() => getSelection()?.toString().trim())
    const before = await selected()
    expect(before).not.toBe('')
    await editor.ask(words)
    await expect(page.getByRole('group', { name: 'What went wrong?' })).toBeVisible()
    expect(await selected()).toBe(before)
    await expect(page.getByRole('textbox', { description: 'What went wrong?' })).not.toBeFocused()
  })

  test('moves the focus back after a click on Send', async ({ editor, page }) => {
    await editor.start({ takesRequests: true })
    await editor.ask(words)
    await page.waitForTimeout(HOLD_MS)
    await editor.type('It broke')
    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(editorField(page)).toBeFocused()
  })

  test('a number key held down answers one request and types nothing', async ({ editor, page }) => {
    await editor.start({ takesRequests: true, value: [text('draft')] })
    await editor.press('End')
    await editor.ask(choice, { ...choice, id: 'next', question: 'And then?' })
    await page.waitForTimeout(HOLD_MS)
    const hold = async () => {
      for (let i = 0; i < 5; i++) await page.keyboard.down('1')
      await page.keyboard.up('1')
    }
    await hold()
    await expect(page.getByRole('group', { name: 'And then?' })).toBeVisible()
    await page.waitForTimeout(HOLD_MS)
    await hold()
    await expect(editorField(page)).toBeFocused()
    await editor.expectText('draft')
  })

  test('does not send the draft when Enter is pressed twice', async ({ editor, page }) => {
    await editor.start({ takesRequests: true, value: [text('not ready')] })
    await editor.press('End')
    await editor.ask(words)
    await page.waitForTimeout(HOLD_MS)
    await editor.type('It broke')
    await editor.press('Enter', 'Enter')
    await expect(editorField(page)).toBeFocused()
    await editor.expectCalls('submit', [])
    await page.waitForTimeout(HOLD_MS)
    await editor.press('Enter')
    await editor.expectCalls('submit', ['not ready'])
  })

  test('wraps long words', async ({ editor, page }) => {
    await editor.start({ takesRequests: true })
    const long = 'x'.repeat(400)
    await editor.ask({
      ...images,
      question: long,
      description: long,
      options: [{ value: 'a', label: long, description: long }],
    })
    await expect(page.getByRole('group')).toBeVisible()
    const overflow = await page
      .locator('.prompt-request-input')
      .evaluate((box) => box.scrollWidth - box.clientWidth)
    expect(overflow).toBe(0)
  })
})
