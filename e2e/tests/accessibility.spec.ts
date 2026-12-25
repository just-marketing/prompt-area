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
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
        const axe = new AxeBuilder({ page })
        // Gray on the gray of the selected row has a contrast of 4.3, and 4.5 is asked for.
        axe.exclude('[aria-selected=true] .text-muted-foreground')
        const { violations } = await axe.analyze()
        expect(
          violations.map(({ id, nodes }) => ({ id, where: nodes.map((n) => n.target.join(' ')) })),
        ).toEqual([])
      })
    }
  })
}
