import { expect, test as base, type Locator, type Page } from '@playwright/test'
import type { ChipSegment, InputRequest, Segment } from 'prompt-area'
import type { HarnessConfig } from '../harness/types'

type TestFile = { name: string; type: string; size?: number }

export const text = (value: string): Segment => ({ type: 'text', text: value })
export const chip = (value: string, more: Partial<ChipSegment> = {}): ChipSegment => ({
  type: 'chip',
  trigger: '@',
  value,
  displayText: value,
  ...more,
})

/** The editor on the test page. Edits go through real keys and the real mouse. */
export class Editor {
  readonly box: Locator
  readonly list: Locator
  readonly options: Locator

  constructor(readonly page: Page) {
    this.box = page.locator('[role=textbox]:not([aria-label=Second])')
    this.list = page.getByRole('listbox')
    this.options = this.list.getByRole('option')
  }

  async open(config: HarnessConfig = {}) {
    // A changed hash alone would not load the page again.
    if (this.page.url() !== 'about:blank') await this.page.goto('about:blank')
    await this.page.goto(`./#${encodeURIComponent(JSON.stringify(config))}`)
    await expect(this.box).toBeVisible()
  }

  /** Opens the page and puts the caret behind the content. */
  async start(config: HarnessConfig = {}) {
    await this.open(config)
    await this.focusAtEnd()
  }

  async focusAtEnd() {
    await this.box.focus()
    await this.press('ControlOrMeta+End')
    // WebKit on Linux ignores that key.
    await this.page.evaluate(() => window.harness.handle?.setCursorToEnd())
  }

  async type(value: string) {
    await this.page.keyboard.type(value)
  }

  async press(...keys: string[]) {
    for (const key of keys) await this.page.keyboard.press(key)
  }

  /** Types lines with Shift+Enter between them. */
  async typeLines(...lines: string[]) {
    for (const [i, line] of lines.entries()) {
      if (i > 0) await this.press('Shift+Enter')
      await this.type(line)
    }
  }

  async setValue(value: Segment[]) {
    await this.page.evaluate((v) => window.harness.setValue(v), value)
  }

  /** Lets the AI ask, one request after another. */
  async ask(...requests: InputRequest[]) {
    await this.page.evaluate((r) => window.harness.ask(r), requests)
  }

  async setProps(props: HarnessConfig['props']) {
    await this.page.evaluate((p) => window.harness.setProps(p), props)
  }

  value() {
    return this.page.evaluate(() => window.harness.value)
  }

  caret() {
    return this.page.evaluate(() => window.harness.handle?.getCursorPosition() ?? null)
  }

  /** Checks the details of every call of one callback, oldest first. */
  async expectCalls(name: string, details: unknown[]) {
    await expect
      .poll(() =>
        this.page.evaluate(
          (n) => window.harness.log.filter(([logged]) => logged === n).map(([, detail]) => detail),
          name,
        ),
      )
      .toEqual(details)
  }

  /** What the page shows: chips as text, invisible helper characters left out. */
  shownText() {
    return this.box.evaluate((box) => {
      const read = (node: Node): string => {
        if (node instanceof Text) return node.data
        if (node instanceof HTMLBRElement) return '\n'
        return Array.from(node.childNodes, read).join('')
      }
      return read(box).replace(/[\u200b\ufeff]/g, '')
    })
  }

  /** The value the app gets. The page must show the same. */
  async expectText(expected: string) {
    await expect.poll(() => this.page.evaluate(() => window.harness.text)).toBe(expected)
    // Browsers don't show the last <br> of a block, so a final empty line has two.
    await expect.poll(async () => (await this.shownText()).replace(/\n$/, '')).toBe(expected)
  }

  /** Checks the caret by what a user would notice: where the next letter lands. */
  async expectTypingLandsAt(expected: string, letter = 'X') {
    await this.type(letter)
    await this.expectText(expected)
  }

  /**
   * Pastes through the real clipboard. A paste event made up by a script
   * carries no data in Firefox.
   */
  async paste(data: Record<string, string> | string) {
    const flavors = typeof data === 'string' ? { 'text/plain': data } : data
    await this.page.evaluate((d) => {
      document.addEventListener(
        'copy',
        (e) => {
          e.preventDefault()
          e.stopImmediatePropagation()
          for (const type in d) e.clipboardData?.setData(type, d[type])
        },
        { capture: true, once: true },
      )
    }, flavors)
    const selection = await this.page.evaluate(() => window.harness.handle?.getSelection())
    // Firefox copies only when something is selected.
    await this.press('ControlOrMeta+a', 'ControlOrMeta+c')
    if (selection) {
      await this.page.evaluate(
        ({ start, end }) => window.harness.handle?.setSelection(start, end),
        selection,
      )
    }
    await this.press('ControlOrMeta+v')
  }

  /** Files can't be put on the clipboard from a page, so this event is made up. */
  async pasteFiles(...files: TestFile[]) {
    await this.box.evaluate((box, list) => {
      const data = new DataTransfer()
      for (const { name, type, size = 1 } of list) {
        data.items.add(new File([new Uint8Array(size)], name, { type }))
      }
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clipboardData', { value: data })
      box.dispatchEvent(event)
    }, files)
  }

  /** Drags files over an element, then drops them, leaves with them, or stays. */
  async dragFiles(
    files: TestFile[],
    end: 'drop' | 'leave' | 'stay' = 'drop',
    target: Locator = this.box,
  ) {
    await target.evaluate(
      (element, [list, how]) => {
        const data = new DataTransfer()
        for (const { name, type, size = 1 } of list) {
          data.items.add(new File([new Uint8Array(size)], name, { type }))
        }
        const fire = (type: string, more: DragEventInit = {}) =>
          element.dispatchEvent(
            new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, ...more }),
          )
        fire('dragenter')
        fire('dragover')
        if (how === 'drop') fire('drop')
        if (how === 'leave') fire('dragleave', { relatedTarget: document.body })
      },
      [files, end] as const,
    )
  }
}

/** Gives every test an editor, and fails a test when the page reports an error. */
export const test = base.extend<{ editor: Editor }>({
  editor: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await provide(new Editor(page))
    expect(errors, 'errors reported by the page').toEqual([])
  },
})

export { expect }
