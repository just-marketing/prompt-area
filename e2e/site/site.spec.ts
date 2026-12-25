import AxeBuilder from '@axe-core/playwright'
import { expect, test as base } from '@playwright/test'
import sitemap from '../../app/sitemap'

/** Rules that some pages still break. Remove one from the list once it is fixed. */
const NOT_YET = ['color-contrast', 'label-content-name-mismatch', 'scrollable-region-focusable']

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

      const { violations } = await new AxeBuilder({ page })
        .disableRules(NOT_YET)
        // Sandpack, the code editor on one page, is not ours.
        .exclude('.sp-wrapper')
        .analyze()
      expect(
        violations.map(({ id, nodes }) => ({ id, where: nodes.map((n) => n.target.join(' ')) })),
      ).toEqual([])
    })
  }
})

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

test('an unknown address shows the not-found page', async ({ request }) => {
  expect((await request.get('/no-such-page')).status()).toBe(404)
})
