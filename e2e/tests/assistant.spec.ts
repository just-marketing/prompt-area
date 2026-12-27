import type { InputRequest } from 'prompt-area'
import type { AssistantConfig } from '../harness/types'
import { chip, expect, test as base, text, type Editor } from './editor'

const test = base.extend<{ ask: (config?: AssistantConfig) => Promise<void> }>({
  ask: async ({ editor }, provide) => {
    await provide((assistant = {}) => editor.start({ component: 'assistant', assistant }))
  },
})

const png = { name: 'screen.png', mimeType: 'image/png', buffer: Buffer.from('png') }
const log = { name: 'app.log', mimeType: 'text/plain', buffer: Buffer.from('log') }

const setBusy = (editor: Editor, busy: boolean) =>
  editor.page.evaluate((b) => window.harness.assistant?.setBusy(b), busy)

test.describe('a long paste', () => {
  const long = 'Meeting notes, line by line. '.repeat(10)

  test('becomes a file', async ({ ask, editor, page }) => {
    await ask({ longPaste: 100 })
    await editor.type('Sum up ')
    await editor.paste(long)
    await expect(page.getByText('pasted-text.txt')).toBeVisible()
    await editor.expectTypingLandsAt('Sum up X')
    expect(await page.evaluate(() => window.harness.assistant?.readFile(0))).toBe(long)
  })

  test('stays text up to the limit', async ({ ask, editor, page }) => {
    await ask({ longPaste: 100 })
    await editor.paste('a'.repeat(100))
    await editor.expectText('a'.repeat(100))
    await expect(page.getByText('pasted-text.txt')).toHaveCount(0)
  })
})

test('files over a limit are refused, each with its reason', async ({ ask, editor }) => {
  await ask({ limits: { accept: 'image/*,.pdf', maxSize: 100, maxFiles: 2 } })
  await editor.dragFiles([
    { name: 'a.png', type: 'image/png' },
    { name: 'b.zip', type: 'application/zip' },
    { name: 'c.pdf', type: 'application/pdf', size: 101 },
    { name: 'd.PDF', type: '' },
    { name: 'e.png', type: 'image/png' },
  ])
  await editor.expectCalls('rejected', [
    ['b.zip', 'accept'],
    ['c.pdf', 'maxSize'],
    ['e.png', 'maxFiles'],
  ])
  await expect(editor.page.getByText('a.png')).toBeVisible()
  await expect(editor.page.getByText('d.PDF')).toBeVisible()
})

test.describe('drafts', () => {
  const setKey = (editor: Editor, key: string) =>
    editor.page.evaluate((k) => window.harness.assistant?.setDraftKey(k), key)

  test('come back after a reload, chips included', async ({ ask, editor, page }) => {
    await ask({ draftKey: 'a' })
    await editor.setValue([text('Ask '), chip('anna', { data: { id: 7 } }), text(' about **it**')])
    await editor.expectText('Ask @anna about **it**')
    // Right away, before the usual delay for saving.
    await page.reload()
    await editor.expectText('Ask @anna about **it**')
    expect((await editor.value())[1]).toMatchObject({ value: 'anna', data: { id: 7 } })
  })

  test('are kept apart by key', async ({ ask, editor }) => {
    await ask({ draftKey: 'a' })
    await editor.type('for a')
    await setKey(editor, 'b')
    await editor.expectText('')
    await editor.type('for b')
    await setKey(editor, 'a')
    await editor.expectText('for a')
    await editor.expectTypingLandsAt('for aX')
    await setKey(editor, 'b')
    await editor.expectText('for b')
  })

  test('are forgotten once sent', async ({ ask, editor, page }) => {
    await ask({ draftKey: 'a' })
    await editor.type('sent')
    await editor.press('Enter')
    await editor.expectCalls('send', ['sent'])
    await page.reload()
    await expect(editor.box).toBeVisible()
    await editor.expectText('')
  })
})

test.describe('the queue', () => {
  test('sends waiting messages in order, one for each answer', async ({ ask, editor, page }) => {
    await ask()
    for (const message of ['one', 'two', 'three']) {
      await editor.type(message)
      await editor.press('Enter')
      await editor.expectText('')
    }
    await editor.expectCalls('send', ['one'])
    const waiting = page.getByRole('list', { name: 'Queued messages' }).getByRole('listitem')
    await expect(waiting).toHaveCount(2)
    await setBusy(editor, false)
    await editor.expectCalls('send', ['one', 'two'])
    await setBusy(editor, false)
    await editor.expectCalls('send', ['one', 'two', 'three'])
    await expect(waiting).toHaveCount(0)
  })

  test('drops a removed message', async ({ ask, editor, page }) => {
    await ask({ busy: true })
    for (const message of ['one', 'two']) {
      await editor.type(message)
      await editor.press('Enter')
    }
    await page.getByRole('button', { name: 'Remove from queue: one' }).click()
    await setBusy(editor, false)
    await editor.expectCalls('send', ['two'])
  })

  test('waits after a stop until told to go on', async ({ ask, editor, page }) => {
    await ask({ busy: true })
    await editor.type('later')
    await page.getByRole('button', { name: 'Queue message' }).click()
    await page.getByRole('button', { name: 'Stop answering' }).click()
    await editor.expectCalls('stop', [undefined])
    await expect(page.getByText('Paused')).toBeVisible()
    await editor.expectCalls('send', [])
    await page.getByRole('button', { name: 'Send now' }).click()
    await editor.expectCalls('send', ['later'])
  })
})

test('a double click on the send button sends once and lets the answer go on', async ({
  ask,
  editor,
  page,
}) => {
  await ask()
  await editor.type('first')
  await page.getByRole('button', { name: 'Send message' }).dblclick()
  await editor.expectCalls('send', ['first'])
  await editor.expectCalls('stop', [])
  await page.getByRole('button', { name: 'Stop answering' }).click()
  await editor.expectCalls('stop', [undefined])
})

test.describe('blanks', () => {
  const template = 'Write to {{name}} about {{topic}}.'
  const selected = (editor: Editor) => editor.page.evaluate(() => getSelection()?.toString())

  test('are filled in with Tab between them', async ({ ask, editor, page }) => {
    await ask()
    await page.evaluate((t) => window.harness.assistant?.setTemplate(t), template)
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    await editor.type('Ana')
    await editor.press('Tab')
    await editor.type('lunch')
    await editor.expectText('Write to Ana about lunch.')
    // None is left, so Tab leaves the editor.
    await editor.press('Tab')
    await expect(editor.box).not.toBeFocused()
  })

  test('are reached backwards, from outside and by click', async ({ ask, editor, page }) => {
    await ask()
    // As a button does it that has the focus.
    await page.getByLabel('Other field').click()
    await page.evaluate((t) => window.harness.assistant?.setTemplate(t), template)
    await expect(editor.box).toBeFocused()
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    await editor.press('Tab')
    await expect.poll(() => selected(editor)).toBe('{{topic}}')
    await editor.press('Shift+Tab')
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    await editor.box.getByText('topic').click()
    await expect.poll(() => selected(editor)).toBe('{{topic}}')
  })

  test('look like empty inputs, one of them with a caret', async ({ ask, editor, page }) => {
    await ask()
    await page.evaluate((t) => window.harness.assistant?.setTemplate(t), template)
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    const active = editor.box.locator('[data-active]')
    await expect(active).toHaveText('{{name}}')
    await expect(active.getByText('{{', { exact: true })).toHaveCSS('opacity', '0')
    await editor.type('Ana')
    await expect(active).toHaveCount(0)
    await expect(editor.box.locator('.prompt-area-blank')).toHaveText(['{{topic}}'])
    await editor.press('Tab')
    await expect(active).toHaveText('{{topic}}')
  })

  test('come back when their words are erased', async ({ ask, editor, page }) => {
    await ask()
    await page.evaluate((t) => window.harness.assistant?.setTemplate(t), template)
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    await editor.type('Al')
    await editor.press('Backspace', 'Backspace')
    await editor.expectText(template)
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    await editor.type('Ana')
    await editor.expectText('Write to Ana about {{topic}}.')
    await editor.press('ControlOrMeta+z', 'ControlOrMeta+z', 'ControlOrMeta+z')
    await editor.expectText(template)
  })

  test('are deleted whole', async ({ ask, editor, page }) => {
    await ask()
    await page.evaluate((t) => window.harness.assistant?.setTemplate(t), template)
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    await editor.press('Backspace')
    await editor.expectText('Write to  about {{topic}}.')
    await page.evaluate(() => window.harness.handle?.setCursorPosition(25))
    await editor.press('Backspace')
    await editor.expectText('Write to  about .')
  })

  test('are filled in with an input method', async ({ ask, editor, page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can simulate one')
    await ask()
    await page.evaluate((t) => window.harness.assistant?.setTemplate(t), template)
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    const ime = await page.context().newCDPSession(page)
    await ime.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 })
    await ime.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 })
    // The words are not hidden like the braces they replace.
    const opacity = await editor.box.evaluate((box) => {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const parent = walker.currentNode.parentElement
        if (parent && walker.currentNode.textContent?.includes('にほ')) {
          return getComputedStyle(parent).opacity
        }
      }
    })
    expect(opacity).toBe('1')
    await ime.send('Input.insertText', { text: '日本' })
    await editor.expectText('Write to 日本 about {{topic}}.')
    await editor.press('Tab')
    await expect.poll(() => selected(editor)).toBe('{{topic}}')
  })

  test('come back when an input method erases the words', async ({
    ask,
    editor,
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can simulate one')
    await ask()
    await page.evaluate((t) => window.harness.assistant?.setTemplate(t), template)
    await expect.poll(() => selected(editor)).toBe('{{name}}')
    const ime = await page.context().newCDPSession(page)
    await ime.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 })
    await ime.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 })
    await editor.expectText(template)
    await expect.poll(() => selected(editor)).toBe('{{name}}')
  })
})

test.describe('a question', () => {
  const question = {
    text: 'Which tone?',
    options: [
      { value: 'warm', label: 'Warm' },
      { value: 'plain', label: 'Plain' },
      { value: 'bold', label: 'Bold' },
    ],
  }

  for (const [how, answer] of Object.entries<(editor: Editor) => Promise<void>>({
    'its number': (editor) => editor.press('2'),
    'the arrow keys': (editor) => editor.press('ArrowDown', 'ArrowDown', 'Enter'),
    'a click': (editor) => editor.page.getByRole('button', { name: 'Plain' }).click(),
  })) {
    test(`is answered with ${how}`, async ({ ask, editor, page }) => {
      await ask({ question })
      await answer(editor)
      await editor.expectCalls('answer', ['plain'])
      await expect(page.getByRole('group', { name: 'Which tone?' })).toHaveCount(0)
      await editor.expectTypingLandsAt('X')
    })
  }

  test('leaves the keys to the text once there is some', async ({ ask, editor }) => {
    await ask({ question: { ...question, canSkip: true } })
    await editor.type('x2')
    await editor.expectText('x2')
    await editor.expectCalls('answer', [])
    await editor.press('Enter')
    await editor.expectCalls('send', ['x2'])
  })

  test('a click on the top edge of the first answer never skips', async ({ ask, page }) => {
    await ask({ question: { ...question, canSkip: true } })
    const skip = (await page.getByRole('button', { name: 'Skip question' }).boundingBox())!
    const first = page.locator('.prompt-question button').nth(1)
    const { y } = (await first.boundingBox())!
    expect(
      await first.evaluate((el, at) => el.contains(document.elementFromPoint(at.x, at.y)), {
        x: skip.x + skip.width / 2,
        y: y + 1,
      }),
    ).toBe(true)
  })

  test('is closed with Escape only when it can be skipped', async ({ ask, editor }) => {
    await ask({ question })
    await editor.press('Escape')
    await editor.expectCalls('skip', [])
    await ask({ question: { ...question, canSkip: true } })
    await editor.press('Escape')
    await editor.expectCalls('skip', [undefined])
  })
})

test.describe('a request', () => {
  const browsers: InputRequest = {
    id: 'browsers',
    type: 'choice',
    multiple: true,
    question: 'Which browsers?',
    options: ['Chrome', 'Firefox', 'Safari'].map((label) => ({ value: label, label })),
  }
  const images: InputRequest = { id: 'images', type: 'image', question: 'Show it to me', max: 2 }

  test('for words and then a link', async ({ ask, editor, page }) => {
    await ask({
      requests: [
        { id: 'what', type: 'text', question: 'What went wrong?' },
        { id: 'where', type: 'url', question: 'On which page?' },
      ],
    })
    await expect(editor.box).toHaveAccessibleDescription('What went wrong?')
    await editor.type('It is blank')
    await editor.press('Enter')
    await expect(page.getByRole('group', { name: 'On which page?' })).toBeVisible()
    await editor.type('no idea')
    await editor.press('Enter')
    await expect(page.getByRole('alert')).toHaveText('Enter a web address, like example.com.')
    await editor.press('ControlOrMeta+a')
    await editor.type('example.com/start')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await editor.press('Enter')
    await editor.expectCalls('reply', [
      { text: 'It is blank', values: [], files: [] },
      { text: 'https://example.com/start', values: [], files: [] },
    ])
  })

  test('for several options, with words along', async ({ ask, editor, page }) => {
    await ask({ requests: [browsers] })
    await editor.press('2', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Space')
    await expect(page.locator('button[aria-pressed=true]')).toHaveCount(2)
    await editor.expectText('')
    // With text in the editor, a digit is text.
    await editor.type('and 1 more')
    await editor.press('Enter')
    await editor.expectCalls('reply', [
      { text: 'and 1 more', values: ['Firefox', 'Safari'], files: [] },
    ])
  })

  test('for images takes no other files and no more than asked for', async ({
    ask,
    editor,
    page,
  }) => {
    await ask({ requests: [images] })
    const input = page.locator('input[type=file]')
    await input.setInputFiles([log])
    await expect(page.getByRole('alert')).toHaveText('Only images can be added here.')
    await input.setInputFiles([png, png, png])
    await expect(page.getByRole('alert')).toHaveText('No more than 2 images, please.')
    await expect(page.getByRole('status')).toHaveText('2/2')
    await expect(page.getByRole('button', { name: 'Add images' })).toBeDisabled()
    await page
      .getByRole('button', { name: /^Remove/ })
      .first()
      .click()
    await expect(page.getByRole('status')).toHaveText('1/2')
    await page.getByRole('button', { name: 'Send message' }).click()
    await editor.expectCalls('reply', [{ text: '', values: [], files: ['screen.png'] }])
  })

  test('opens the file picker, then gives the focus back', async ({ ask, editor, page }) => {
    await ask({ requests: [images] })
    const picker = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Add images' }).click()
    expect((await picker).isMultiple()).toBe(true)
    await (await picker).setFiles([png])
    await expect(editor.box).toBeFocused()
    await expect(page.getByRole('status')).toHaveText('1/2')
  })

  test('is skipped with Escape, unless it is required', async ({ ask, editor, page }) => {
    await ask({
      requests: [images, { id: 'log', type: 'file', question: 'Attach the log', required: true }],
    })
    await editor.press('Escape')
    await editor.expectCalls('skip', ['images'])
    await expect(page.getByRole('group', { name: 'Attach the log' })).toBeVisible()
    await editor.press('Escape')
    await expect(page.getByRole('button', { name: 'Skip question' })).toHaveCount(0)
    await editor.type('I have none')
    await editor.press('Enter')
    await expect(page.getByRole('alert')).toHaveText('Add a file.')
    await editor.expectText('I have none')
    await editor.expectCalls('skip', ['images'])
  })
})

test('long words in a question or a request stay inside a narrow screen', async ({ ask, page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  const long = `https://example.com/${'a'.repeat(150)}`
  const options = [{ value: 'long', label: long, description: long }]
  const expectToFit = async (name: string) => {
    await expect(page.getByRole('group', { name })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  }
  await ask({ question: { text: `Open ${long}`, options } })
  await expectToFit('Open')
  await ask({
    requests: [
      { id: 'long', type: 'file', question: `Read ${long}`, description: long, options, max: 2 },
    ],
  })
  await expectToFit('Read')
})

test.describe('dictation', () => {
  const hear = (editor: Editor, final: string, interim?: string) =>
    editor.page.evaluate(([f, i]) => window.harness.assistant?.hear(f, i), [
      final,
      interim,
    ] as const)
  const button = (editor: Editor, name: string) => editor.page.getByRole('button', { name })

  test('types at the caret and goes on from there', async ({ ask, editor }) => {
    await ask()
    await editor.type('Hi you')
    await editor.press('ArrowLeft', 'ArrowLeft', 'ArrowLeft')
    await button(editor, 'Dictate').click()
    await hear(editor, '', 'deer')
    await editor.expectText('Hi deer you')
    await hear(editor, 'dear', ' all')
    await editor.expectText('Hi dear all you')
    await hear(editor, 'dear all of')
    await button(editor, 'Finish dictation').click()
    await expect(button(editor, 'Dictate')).toBeVisible()
    await editor.expectTypingLandsAt('Hi dear all ofX you')
  })

  test('cancel brings back the prompt from before', async ({ ask, editor }) => {
    await ask()
    await editor.type('Before')
    await button(editor, 'Dictate').click()
    await hear(editor, 'words', ' and more')
    await editor.expectText('Before words and more')
    await button(editor, 'Cancel dictation').click()
    await editor.expectCalls('dictationCancelled', [undefined])
    await editor.expectTypingLandsAt('BeforeX')
  })

  test('ends when the person types, and hears nothing more', async ({ ask, editor }) => {
    await ask()
    await button(editor, 'Dictate').click()
    await hear(editor, 'spoken')
    await editor.expectText('spoken')
    await editor.type('!')
    await expect(button(editor, 'Dictate')).toBeVisible()
    await hear(editor, 'spoken too late')
    await editor.expectText('spoken!')
  })
})
