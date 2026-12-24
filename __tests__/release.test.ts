import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

describe('release', () => {
  it('has a changelog section for the current package version', () => {
    const { version } = JSON.parse(readFileSync('packages/prompt-area/package.json', 'utf-8'))
    const headings = readFileSync('packages/prompt-area/CHANGELOG.md', 'utf-8')
      .split('\n')
      .filter((line) => line.startsWith('## '))
    expect(headings).toContain(`## ${version}`)
  })
})
