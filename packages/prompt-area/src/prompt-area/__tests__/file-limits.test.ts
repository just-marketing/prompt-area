import { describe, it, expect } from 'vitest'
import { checkFiles } from '../file-limits'

const file = (name: string, type = '', size = 1) => new File(['x'.repeat(size)], name, { type })
const names = (files: File[]) => files.map((f) => f.name)

describe('checkFiles', () => {
  const png = file('a.PNG', 'image/png')
  const pdf = file('b.pdf', 'application/pdf')
  const unknown = file('c.pdf')

  it.each([
    ['image/*', ['a.PNG']],
    ['.pdf', ['b.pdf', 'c.pdf']],
    ['application/pdf', ['b.pdf']],
    [' .png , application/pdf ', ['a.PNG', 'b.pdf']],
    ['*/*', ['a.PNG', 'b.pdf', 'c.pdf']],
    ['', ['a.PNG', 'b.pdf', 'c.pdf']],
  ])('accepts %j like a file input', (accept, expected) => {
    expect(names(checkFiles([png, pdf, unknown], { accept }).accepted)).toEqual(expected)
  })

  it('says which limit a file breaks, and does not count rejected files', () => {
    const big = file('big.png', 'image/png', 11)
    const { accepted, rejected } = checkFiles(
      [pdf, big, png, file('d.png', 'image/png', 10), file('e.png', 'image/png')],
      { accept: 'image/*', maxSize: 10, maxFiles: 3 },
      1,
    )
    expect(names(accepted)).toEqual(['a.PNG', 'd.png'])
    expect(rejected.map((r) => [r.file.name, r.reason])).toEqual([
      ['b.pdf', 'accept'],
      ['big.png', 'maxSize'],
      ['e.png', 'maxFiles'],
    ])
  })

  it('accepts everything without limits', () => {
    expect(checkFiles([png, pdf], {})).toEqual({ accepted: [png, pdf], rejected: [] })
  })
})
