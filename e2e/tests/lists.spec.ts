import { test, text } from './editor'

test.describe('bullet lists', () => {
  test('a dash becomes a bullet and Shift+Enter continues the list', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('- one', 'two')
    await editor.expectText('• one\n• two')
  })

  test('Enter continues a list instead of sending', async ({ editor }) => {
    await editor.start()
    await editor.type('- one')
    await editor.press('Enter')
    await editor.expectTypingLandsAt('• one\n• X')
    await editor.expectCalls('submit', [])
  })

  test('Enter on an empty item ends the list', async ({ editor }) => {
    await editor.start()
    await editor.type('- one')
    await editor.press('Enter', 'Enter')
    await editor.expectTypingLandsAt('• one\nX')
  })

  test('Tab nests an item, Shift+Tab takes it back', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('- one', 'two')
    await editor.press('Tab')
    await editor.expectText('• one\n  • two')
    await editor.press('Tab')
    await editor.expectText('• one\n  • two')
    await editor.press('Shift+Tab')
    await editor.expectTypingLandsAt('• one\n• twoX')
  })

  test('the first item does not nest and keeps the focus', async ({ editor }) => {
    await editor.start()
    await editor.type('- one')
    await editor.press('Tab')
    await editor.expectTypingLandsAt('• oneX')
  })

  test('Backspace behind the bullet removes it', async ({ editor }) => {
    await editor.start({ value: [text('- one')] })
    await editor.press('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Backspace')
    await editor.expectText('one')
    await editor.expectTypingLandsAt('Xone')
  })

  test('keeps the dash when normalizeBullets is off', async ({ editor }) => {
    await editor.start({ props: { normalizeBullets: false } })
    await editor.typeLines('- one', 'two')
    await editor.expectText('- one\n- two')
  })
})

test.describe('numbered lists', () => {
  test('counts up', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('1. one', 'two', 'three')
    await editor.expectText('1. one\n2. two\n3. three')
  })

  test('goes from 9 to 10 and beyond', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('1. a', ...Array<string>(10).fill('b'))
    const lines = ['1. a', ...Array.from({ length: 10 }, (_, i) => `${i + 2}. b`)]
    await editor.expectText(lines.join('\n'))
    await editor.expectTypingLandsAt(`${lines.join('\n')}X`)
  })

  test('renumbers after a new item in the middle, and undoes both at once', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('1. a', 'b', 'c')
    await editor.press('ArrowUp', 'End', 'Shift+Enter')
    await editor.expectTypingLandsAt('1. a\n2. b\n3. X\n4. c')
    await editor.press('ControlOrMeta+z', 'ControlOrMeta+z')
    await editor.expectText('1. a\n2. b\n3. c')
  })

  test('renumbers after an item is removed', async ({ editor }) => {
    await editor.start({ value: [text('1. a\n2. b\n3. c')] })
    await editor.press('ArrowUp', 'End', 'Shift+Home', 'Backspace', 'Backspace')
    await editor.expectText('1. a\n2. c')
  })

  test('a nested list starts at 1 and the outer one goes on', async ({ editor }) => {
    await editor.start()
    await editor.typeLines('1. a', 'b')
    await editor.press('Tab')
    await editor.expectText('1. a\n  1. b')
    await editor.press('Shift+Enter', 'Shift+Tab')
    await editor.expectTypingLandsAt('1. a\n  1. b\n2. X')
  })

  test('a year at the start of a line keeps its number', async ({ editor }) => {
    await editor.start()
    await editor.type('1985. A year')
    await editor.expectText('1985. A year')
  })
})
