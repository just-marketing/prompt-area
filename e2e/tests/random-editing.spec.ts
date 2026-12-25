import { chip, expect, test, text, type Editor } from './editor'

/**
 * Long runs of random keys, checked after every key against a simple model: a
 * list of characters and chips with a caret. The seeds are fixed, so a failure
 * repeats. Add the seed of a failure found elsewhere to keep it covered.
 */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8]
const STEPS = 60

function createRandom(seed: number) {
  let state = seed
  return (below: number) => {
    // mulberry32
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % below
  }
}

class Model {
  constructor(
    public units: string[],
    public caret = units.length,
  ) {}

  insert(unit: string) {
    this.units.splice(this.caret++, 0, unit)
  }

  press(key: string) {
    if (key === 'Shift+Enter') this.insert('\n')
    else if (key === 'Backspace' && this.caret > 0) this.units.splice(--this.caret, 1)
    else if (key === 'Delete') this.units.splice(this.caret, 1)
    else if (key === 'ArrowLeft') this.caret = Math.max(0, this.caret - 1)
    else if (key === 'ArrowRight') this.caret = Math.min(this.units.length, this.caret + 1)
  }

  get text() {
    return this.units.join('')
  }

  get offset() {
    return this.units.slice(0, this.caret).join('').length
  }
}

async function run(editor: Editor, model: Model, seed: number) {
  const random = createRandom(seed)
  const pick = <T>(items: T[]) => items[random(items.length)]
  const steps: string[] = []
  for (let i = 0; i < STEPS; i++) {
    if (random(2)) {
      const letter = pick(['a', 'b', 'c', ' ', '.', '*', '`', '1'])
      steps.push(letter)
      model.insert(letter)
      await editor.type(letter)
    } else {
      const key = pick([
        'ArrowLeft',
        'ArrowLeft',
        'ArrowRight',
        'Backspace',
        'Delete',
        'Shift+Enter',
      ])
      steps.push(key)
      model.press(key)
      await editor.press(key)
    }
    await test.step(`${i}: ${steps[i]}`, async () => {
      await expect
        .poll(() => editor.page.evaluate(() => window.harness.text), { message: steps.join(', ') })
        .toBe(model.text)
      expect(await editor.caret(), steps.join(', ')).toBe(model.offset)
    })
  }
  await editor.expectText(model.text)
}

test.describe('random editing', () => {
  for (const seed of SEEDS) {
    test(`text, seed ${seed}`, async ({ editor }) => {
      await editor.start({ value: [text('one two\nthree')] })
      await run(editor, new Model([...'one two\nthree']), seed)
    })

    test(`text and chips, seed ${seed}`, async ({ editor }) => {
      await editor.start({
        value: [text('to '), chip('anna'), chip('boris'), text('\n'), chip('zoe'), text(' ok')],
      })
      await run(editor, new Model([...'to ', '@anna', '@boris', '\n', '@zoe', ...' ok']), seed)
    })
  }
})
