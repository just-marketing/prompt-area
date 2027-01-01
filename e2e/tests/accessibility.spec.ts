import AxeBuilder from '@axe-core/playwright'
import type { HarnessConfig } from '../harness/types'
import { chip, expect, test, text, type Editor } from './editor'

const states: Record<string, { config: HarnessConfig; act?: (editor: Editor) => Promise<void> }> = {
  empty: { config: {} },
  'formatted text and chips': {
    config: { value: [text('# Hi\n- **a** `b` https://example.com '), chip('anna')] },
  },
  'open suggestions': {
    config: {},
    act: async (editor) => {
      await editor.focusAtEnd()
      await editor.type('@')
      await expect(editor.options).toHaveCount(4)
    },
  },
  files: {
    config: { props: { files: [1, 2, 3, 4].map((i) => ({ id: `${i}`, name: `f${i}.pdf` })) } },
  },
  'a queue and a question': {
    config: {
      component: 'assistant',
      assistant: {
        busy: true,
        question: {
          text: 'Which tone?',
          options: ['Warm', 'Plain'].map((label) => ({ value: label, label, description: 'text' })),
          canSkip: true,
        },
      },
    },
    act: async (editor) => {
      await editor.focusAtEnd()
      for (const message of ['one', 'two']) {
        await editor.type(message)
        await editor.press('Enter')
      }
      await editor.press('ArrowDown')
      await expect(editor.page.getByRole('listitem')).toHaveCount(2)
    },
  },
  'a refused answer to a request': {
    config: {
      component: 'assistant',
      assistant: { requests: [{ id: '1', type: 'image', question: 'Show it to me', max: 2 }] },
    },
    act: async (editor) => {
      await editor.focusAtEnd()
      await editor.page.getByRole('button', { name: 'Dictate' }).click()
      await editor.press('Enter')
      await expect(editor.page.getByRole('alert')).toBeVisible()
    },
  },
  compact: { config: { component: 'compact', value: [text('hello')] } },
  disabled: { config: { value: [text('hello')], props: { disabled: true } } },
}

for (const theme of ['light', 'dark']) {
  test.describe(`accessibility, ${theme}`, () => {
    for (const [name, { config, act }] of Object.entries(states)) {
      test(name, async ({ editor, page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await editor.open(config)
        await page.evaluate(
          (t) => document.documentElement.classList.toggle('dark', t === 'dark'),
          theme,
        )
        await act?.(editor)
        // Wait for fades: half-transparent text has too little contrast.
        await page.evaluate(() =>
          Promise.allSettled(document.getAnimations().map((a) => a.finished)),
        )
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(
          violations.map(({ id, nodes }) => ({ id, where: nodes.map((n) => n.target.join(' ')) })),
        ).toEqual([])
      })
    }
  })
}
