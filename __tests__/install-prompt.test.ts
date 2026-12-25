import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { INSTALL_PROMPT, INSTALL_PROMPT_VERSION } from '@/lib/install-prompt'

describe('install prompt for AI agents', () => {
  it.each(['README.md', 'public/llms-full.txt'])('is repeated word for word in %s', (file) => {
    expect(readFileSync(file, 'utf-8')).toContain(`\`\`\`text\n${INSTALL_PROMPT}\n\`\`\``)
  })

  it('was revised for the current package version', () => {
    const { version } = JSON.parse(readFileSync('packages/prompt-area/package.json', 'utf-8'))
    expect(
      INSTALL_PROMPT_VERSION,
      `Update INSTALL_PROMPT in lib/install-prompt.ts for ${version}, then set INSTALL_PROMPT_VERSION`,
    ).toBe(version)
  })
})
