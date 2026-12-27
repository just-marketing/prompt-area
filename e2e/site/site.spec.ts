import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'
import sitemap from '../../app/sitemap'

/** Rules that some pages still break. Remove one from the list once it is fixed. */
const NOT_YET = ['label-content-name-mismatch', 'scrollable-region-focusable']

const paths = [...new Set(sitemap().map(({ url }) => new URL(url).pathname))]

/** Fails a test when the page reports an error, and keeps test visits out of the statistics. */
const test = base.extend<{ errors: void }>({
  errors: [
    async ({ context, page, baseURL }, provide) => {
      await context.route(
        (url) => url.origin !== baseURL || /^\/(ingest|_vercel)\//.test(url.pathname),
        (route) => route.fulfill({ status: 204 }),
      )
      // The collaborative example connects to a room.
      await context.routeWebSocket(/.*/, () => {})
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      await provide()
      expect(errors, 'errors reported by the page').toEqual([])
    },
    { auto: true },
  ],
})

test.describe('every page', () => {
  for (const path of paths) {
    test(path, async ({ page }) => {
      const response = await page.goto(path)
      expect(response?.status()).toBe(200)
      await expect(page).toHaveTitle(/Prompt Area/)
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /.{50}/)

      const { content, screen } = await page.evaluate(() => ({
        content: document.documentElement.scrollWidth,
        screen: document.documentElement.clientWidth,
      }))
      expect(content, 'the page scrolls sideways').toBeLessThanOrEqual(screen)

      // A logo that shares its gradient's id with a hidden one is blank.
      const repeated = await page
        .locator('linearGradient[id]')
        .evaluateAll((all) => all.map(({ id }) => id).filter((id, i, ids) => ids.indexOf(id) !== i))
      expect(repeated, 'ids that several gradients share').toEqual([])

      const { violations } = await new AxeBuilder({ page })
        // The colors have their own test below, for both themes.
        .disableRules([...NOT_YET, 'color-contrast'])
        // Sandpack, the code editor on one page, is not ours.
        .exclude('.sp-wrapper')
        .analyze()
      expect(
        violations.map(({ id, nodes }) => ({ id, where: nodes.map((n) => n.target.join(' ')) })),
      ).toEqual([])
    })
  }
})

/** Some examples keep changing their placeholder. Don't catch one while it fades in. */
const stopMotion = (page: Page) =>
  page.addStyleTag({ content: '* { animation: none !important; transition: none !important }' })

/** Text with too little contrast, on the whole page or inside `within`. */
async function findFaintText(page: Page, within?: string) {
  const axe = new AxeBuilder({ page }).withRules(['color-contrast']).exclude('.sp-wrapper')
  const { violations } = await (within ? axe.include(within) : axe).analyze()
  return violations.flatMap(({ nodes }) =>
    nodes.map(({ target, any }) => `${target.join(' ')}: ${any[0]?.message}`),
  )
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`text is easy to read in ${colorScheme} mode`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })
    test.skip(({ isMobile }) => isMobile, 'The colors are the same on a phone')

    for (const path of paths) {
      test(path, async ({ page }) => {
        await page.goto(path)
        await stopMotion(page)
        await expect(page.locator('html')).toHaveClass(
          colorScheme === 'dark' ? /dark/ : /^(?!.*dark)/,
        )
        expect(await findFaintText(page)).toEqual([])

        // Not every button named "Code" is one: some examples have their own.
        const codeTabs = page
          .getByRole('button', { name: 'Preview', exact: true })
          .locator('xpath=following-sibling::button')
        const count = await codeTabs.count()
        if (count === 0) return
        for (let i = 0; i < count; i++) await codeTabs.nth(i).click()
        await expect(page.locator('.bg-muted > .shiki')).toHaveCount(count)
        expect(await findFaintText(page)).toEqual([])
      })
    }

    test('in the menus of the skins, also under the mouse', async ({ page }) => {
      test.setTimeout(120_000)
      await page.goto('/skins')
      await stopMotion(page)
      const triggers = page.locator('section [aria-haspopup=menu]:visible')
      const count = await triggers.count()
      expect(count).toBeGreaterThan(10)
      for (let i = 0; i < count; i++) {
        await triggers.nth(i).click()
        const menu = page.getByRole('menu').first()
        await expect(menu).toBeVisible()
        expect(await findFaintText(page, '[role=menu]')).toEqual([])
        for (const row of await menu.locator('button:enabled').all()) {
          await row.hover()
          expect(await findFaintText(page, '[role=menu]')).toEqual([])
        }
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
      }
    })
  })
}

test('links inside the site lead somewhere', async ({ page, request }) => {
  test.setTimeout(120_000)
  const links = new Map<string, string>()
  for (const path of paths) {
    await page.goto(path)
    const hrefs = await page
      .locator('a[href^="/"]')
      .evaluateAll((all) => all.map((a) => a.getAttribute('href')!.replace(/#.*/, '')))
    for (const href of hrefs) if (!links.has(href)) links.set(href, path)
  }
  expect(links.size).toBeGreaterThan(10)
  const broken = []
  for (const [href, from] of links) {
    const response = await request.get(href)
    if (!response.ok()) broken.push(`${href} (on ${from}): ${response.status()}`)
  }
  expect(broken).toEqual([])
})

test('the example on the home page takes text', async ({ page }) => {
  await page.goto('/')
  const editor = page.getByRole('textbox').first()
  await editor.click()
  await page.keyboard.type('Hello ')
  await expect(editor).toContainText('Hello')
})

test('the conversation on the home page loads when it comes near', async ({ page }) => {
  await page.goto('/')
  const demo = page.locator('#conversation')
  await expect(demo.getByRole('textbox')).toHaveCount(0)
  await demo.scrollIntoViewIfNeeded()
  await demo.getByRole('button', { name: 'Fill in for me' }).click()
  await demo.getByRole('button', { name: 'Send message' }).click()
  await expect(demo.getByRole('log')).toContainText('on the checkout page, it goes blank')
})

test.describe('skins', () => {
  const long = 'This prompt is long enough to need a second line, on a phone and on a wide screen. '

  for (const id of ['chatgpt', 'claude', 'claude-code', 'codex', 'gemini', 'perplexity', 'juma']) {
    test(`${id} has room for the text and its buttons`, async ({ page }) => {
      await page.goto('/skins')
      const skin = page.locator(`#${id}`)
      const editor = skin.getByRole('textbox')
      await editor.click()
      await page.keyboard.type(long.repeat(2))

      const send = skin.getByRole('button', { name: /^Send( message)?$/ })
      await expect(send).toBeVisible()
      const boxes = async () => ({
        skin: (await skin.boundingBox())!,
        editor: (await editor.boundingBox())!,
        send: (await send.boundingBox())!,
      })
      const now = await boxes()
      expect(now.send.x + now.send.width).toBeLessThanOrEqual(now.skin.x + now.skin.width)
      // Long text gets the full width, not a column between the buttons.
      await expect
        .poll(async () => (await boxes()).editor.width / now.skin.width)
        .toBeGreaterThan(0.8)
      await send.click()
      await expect(editor).toHaveText('')
    })
  }

  test('open menus stay on the screen', async ({ page }) => {
    await page.goto('/skins')
    const width = page.viewportSize()!.width
    const triggers = page.locator('section [aria-haspopup=menu]:visible')
    for (let i = 0; i < (await triggers.count()); i++) {
      const trigger = triggers.nth(i)
      const name = await trigger.innerText()
      await trigger.click()
      const menu = page.getByRole('menu').first()
      const box = (await menu.boundingBox())!
      expect(box.x, `left edge of the menu of "${name}"`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `right edge of the menu of "${name}"`).toBeLessThanOrEqual(width)
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
    }
  })
})

test('the old address of a skin still leads to it', async ({ page }) => {
  await page.goto('/styles#codex')
  await expect(page).toHaveURL(/\/skins#codex$/)
  await expect(page.locator('#codex')).toBeInViewport()
})

test('an unknown address shows the not-found page', async ({ request }) => {
  expect((await request.get('/no-such-page')).status()).toBe(404)
})

test('the AI chat example goes from a prompt with blanks to the finished report', async ({
  page,
}) => {
  await page.goto('/docs/examples/ai-chat')
  const guide = page.locator('div:has(> [role=log])')
  const log = guide.getByRole('log')
  const click = (name: string) => guide.getByRole('button', { name, exact: true }).click()

  await click('Fill in for me')
  await click('Send message')
  await click('Queue one')
  await expect(guide.getByRole('list', { name: 'Queued messages' })).toContainText('cart page')

  await guide.getByText('Firefox', { exact: true }).click()
  await click('Send message')
  await click('Use a sample')
  await expect(guide.getByRole('button', { name: 'Open checkout.svg' })).toBeVisible()
  await click('Send message')

  await expect(log).toContainText('Browsers: Firefox. Screenshots: 1.')
  await expect(log).toContainText('Added to the report: "Also check the cart page."')
  await click('Start again')
  await expect(log).not.toContainText('Firefox')
})

test('the AI chat example goes on where it was after a stop', async ({ page }) => {
  await page.goto('/docs/examples/ai-chat')
  const guide = page.locator('div:has(> [role=log])')
  const click = (name: string) => guide.getByRole('button', { name, exact: true }).click()

  await click('Fill in for me')
  await click('Send message')
  await guide.getByText('Firefox', { exact: true }).click()
  await click('Send message')
  await click('Stop answering')
  await guide.getByRole('textbox').click()
  await page.keyboard.type('Go on')
  await click('Send message')
  await click('Use a sample')
  await click('Send message')
  await expect(guide.getByRole('log')).toContainText('Browsers: Firefox. Screenshots: 1.')
})

test('the AI chat example shows each way to answer a request', async ({ page }) => {
  await page.goto('/docs/examples/ai-chat')
  const example = page.locator('div:has(> #requests)')
  await example.getByRole('button', { name: 'Above the input' }).click()
  await expect(example.getByText('What went wrong?')).toBeVisible()
  await example.getByRole('button', { name: 'Options only' }).click()
  await expect(example.getByText('Which database should I set up?')).toBeVisible()
})

test.describe('an added image', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/docs/examples/ai-chat')
    const example = page.locator('div:has(> #requests)')
    await example.getByRole('button', { name: 'Images', exact: true }).click()
    const buffer = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 200 } })
    await example
      .locator('input[type=file]')
      .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer })
    await example.getByRole('button', { name: 'Open a.png' }).click()
  })

  const width = (page: Page) =>
    page
      .getByRole('dialog')
      .getByRole('img')
      .evaluate((image) => image.getBoundingClientRect().width)

  test('zooms with two fingers, and the page stays where it is', async ({ page }) => {
    const stage = page.locator('[data-zoom-stage]')
    await expect(stage.getByRole('img')).toBeVisible()
    const before = await width(page)
    const canMovePage = await stage.evaluate((el) => {
      const { left, top, width, height } = el.getBoundingClientRect()
      const finger = (type: string, pointerId: number, offset: number) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerId,
            pointerType: 'touch',
            bubbles: true,
            clientX: left + width / 2 + offset,
            clientY: top + height / 2,
          }),
        )
      finger('pointerdown', 11, -40)
      finger('pointerdown', 12, 40)
      finger('pointermove', 11, -80)
      finger('pointermove', 12, 80)
      finger('pointerup', 11, -80)
      finger('pointerup', 12, 80)
      const move = new Event('touchmove', { bubbles: true, cancelable: true })
      return el.dispatchEvent(Object.assign(move, { touches: [{}] }))
    })
    expect(canMovePage).toBe(false)
    await expect.poll(() => width(page)).toBeCloseTo(before * 2, 0)
    await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden')
    await stage.dblclick()
    await expect.poll(() => width(page)).toBeCloseTo(before, 0)
  })

  test('a double tap beside the small image zooms out, and does not close it', async ({ page }) => {
    const before = await width(page)
    const box = (await page.getByRole('dialog').getByRole('img').boundingBox())!
    const x = box.x + box.width / 2
    await page.mouse.dblclick(x, box.y + box.height / 2)
    await expect.poll(() => width(page)).toBeCloseTo(before * 2.5, 0)
    await page.mouse.dblclick(x, box.y + box.height + 20)
    await expect.poll(() => width(page)).toBeCloseTo(before, 0)
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test('closes, and the page scrolls again', async ({ page }) => {
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.locator('html')).not.toHaveCSS('overflow-y', 'hidden')
    await expect(page.getByRole('button', { name: 'Open a.png' })).toBeFocused()
  })
})
