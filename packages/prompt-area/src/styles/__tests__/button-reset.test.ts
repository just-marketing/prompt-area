import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = join(__dirname, '../..')

const components = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
  (file) => file.endsWith('.tsx') && !file.includes('__tests__'),
)

/** Source with comments removed, so JSDoc examples are not counted. */
const read = (file: string) =>
  readFileSync(join(src, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('button reset', () => {
  it('is applied to every button the components render', () => {
    const count = (pattern: RegExp) =>
      Object.fromEntries(
        components
          .map((file) => [file, read(file).match(pattern)?.length ?? 0] as const)
          .filter(([, total]) => total > 0),
      )

    const buttons = count(/<button\b/g)
    // Both navigation buttons share one class constant.
    const resets = count(/\bprompt-area-button\b|className=\{NAV_BUTTON_CLASS\}/g)
    const nav = 'chat-prompt-layout/chat-prompt-layout.tsx'
    resets[nav] -= 1

    expect(Object.keys(buttons).length).toBeGreaterThan(0)
    expect(resets).toEqual(buttons)
  })
})
