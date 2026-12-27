import { expect, test } from './editor'

test.describe('CompactPromptArea', () => {
  test('has the border color of the theme', async ({ editor, page }) => {
    await editor.open({ component: 'compact' })
    const colorOf = (selector: string) =>
      page.locator(selector).evaluate((el) => getComputedStyle(el).borderTopColor)
    // The frame around it is drawn with `--border`.
    expect(await colorOf('.compact-prompt-area')).toBe(await colorOf('#frame'))
  })

  test('names its text field', async ({ editor, page }) => {
    await editor.open({ component: 'compact', props: { 'aria-label': 'Your question' } })
    await expect(page.getByRole('textbox', { name: 'Your question' })).toBeVisible()
  })

  test('opens on focus, closes when left empty', async ({ editor, page }) => {
    await editor.open({ component: 'compact' })
    const box = page.locator('.compact-prompt-area')
    const height = () => box.evaluate((el) => el.getBoundingClientRect().height)
    const closed = await height()
    await editor.box.click()
    await expect.poll(height).toBeGreaterThan(closed + 30)
    await page.getByLabel('Other field').focus()
    await expect.poll(height).toBeCloseTo(closed, 0)
  })

  test('stays open with text, and its button sends', async ({ editor, page }) => {
    await editor.open({ component: 'compact' })
    const send = page.getByRole('button', { name: 'Send message' })
    await expect(send).toBeDisabled()
    await editor.box.click()
    await editor.type('hello')
    await page.getByLabel('Other field').focus()
    await expect(page.locator('.compact-prompt-area')).toHaveAttribute('data-expanded', 'true')
    await send.click()
    await editor.expectCalls('submit', ['hello'])
    await expect(send).toBeDisabled()
  })

  test('has a plus button, and takes files anywhere on it', async ({ editor, page }) => {
    await editor.open({ component: 'compact', takesFiles: true })
    const plus = page.getByRole('button', { name: 'Add attachment' })
    await plus.click()
    await editor.expectCalls('plus', [undefined])
    await editor.dragFiles([{ name: 'a.txt', type: 'text/plain' }], 'drop', plus)
    await editor.expectCalls('files', [{ source: 'drop', names: ['a.txt'] }])
  })
})

test.describe('an editor without optional features', () => {
  test('types, breaks lines, undoes and sends', async ({ editor }) => {
    await editor.start({ component: 'core' })
    await editor.typeLines('**a** @an', '- b')
    await editor.expectText('**a** @an\n- b')
    await expect(editor.list).toBeHidden()
    await editor.press('ControlOrMeta+z')
    await editor.expectText('**a** @an\n')
    await editor.press('Enter')
    await editor.expectCalls('submit', ['**a** @an\n'])
  })

  test('pastes plain text', async ({ editor }) => {
    await editor.start({ component: 'core' })
    await editor.paste({ 'text/plain': 'a\nb', 'text/html': '<b>a</b>' })
    await editor.expectText('a\nb')
  })
})

test.describe('ChatPromptLayout', () => {
  test('its buttons scroll to both ends', async ({ editor, page }) => {
    await editor.open({ component: 'layout' })
    const down = page.getByRole('button', { name: 'Scroll to bottom' })
    const up = page.getByRole('button', { name: 'Scroll to top' })
    await expect(up).toBeHidden()
    await down.click()
    await expect(page.getByText('Message 60')).toBeInViewport()
    await expect(down).toBeHidden()
    await up.click()
    await expect(page.getByText('Message 1', { exact: true })).toBeInViewport()
  })

  test('the status bar, editor and action bar work together', async ({ editor, page }) => {
    await editor.start({ component: 'layout' })
    await expect(page.getByRole('group', { name: 'Status bar' })).toContainText('Draft')
    await editor.type('hello')
    await page.getByRole('toolbar').getByRole('button', { name: 'Send' }).click()
    await editor.expectCalls('submit', ['hello'])
  })
})

test.describe('placeholder', () => {
  test('rotates through several texts', async ({ editor, page }) => {
    await editor.open({ props: { placeholder: ['First idea', 'Second idea'] } })
    await expect(page.getByText('First idea')).toBeVisible()
    await expect(page.getByText('Second idea')).toBeVisible({ timeout: 6_000 })
  })
})

test.describe('className', () => {
  // Utilities of an app, in the same layer as the library's and before them.
  const APP_STYLES = `
    @layer theme, base, components, utilities;
    @layer utilities {
      .app-text { font-size: 20px; line-height: 40px }
      .app-static { position: static }
      .app-square { border-radius: 0; background-color: rgb(1, 2, 3) }
    }`

  for (const [component, root, className] of [
    ['full', '.prompt-area-container', 'app-text app-static'],
    ['compact', '.compact-prompt-area', 'app-square app-static'],
  ] as const) {
    test(`wins over the styles of ${root}`, async ({ editor, page }) => {
      await editor.open({ component, props: { className } })
      await page.evaluate((css) => {
        const style = document.createElement('style')
        style.textContent = css
        document.head.prepend(style)
      }, APP_STYLES)
      const box = page.locator(root)
      await expect(box).toHaveCSS('position', 'static')
      if (component === 'full') {
        await expect(box).toHaveCSS('font-size', '20px')
        await expect(box).toHaveCSS('line-height', '40px')
      } else {
        await expect(box).toHaveCSS('border-top-left-radius', '0px')
        await expect(box).toHaveCSS('background-color', 'rgb(1, 2, 3)')
      }
    })
  }
})
