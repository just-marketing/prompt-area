import { describe, expect, it } from 'vitest'
import { joinClasses, setsTextSize } from '../join-classes'

describe('joinClasses', () => {
  it('leaves out conditions that are off', () => {
    expect(joinClasses('a', false, undefined, null, 'b')).toBe('a b')
  })
})

describe('setsTextSize', () => {
  it.each([
    'text-xs',
    'text-base',
    'mt-2 text-2xl',
    'text-sm/6',
    'text-[15px]',
    'text-(length:--x)',
  ])('is true for %s', (className) => expect(setsTextSize(className)).toBe(true))

  it.each([undefined, '', 'text-red-500', 'text-[red]', 'text-(--x)', 'md:text-base', 'text-left'])(
    'is false for %s',
    (className) => expect(setsTextSize(className)).toBe(false),
  )
})
