/**
 * Compares two builds of the prompt-area package: download size, behavior,
 * looks, and typing speed. Use it to prove that a size reduction changes
 * nothing but the size.
 *
 *   node scripts/compare-builds.mjs <baseline dist> [candidate dist] [--out report.json]
 *
 * The candidate defaults to packages/prompt-area/dist. To get a baseline, build
 * the package in a git worktree of main.
 *
 *   - size:     brotli bytes after a consumer's bundler has minified the build,
 *               React and `cn` excluded, plus the prebuilt stylesheet
 *   - behavior: the same editing sessions run in Chromium against both builds;
 *               the editor's DOM, the emitted value and the selection must
 *               match after every step
 *   - looks:    screenshots at the end of every session must match
 *   - typing:   per-keystroke handler time in a long prompt, builds alternating
 *
 * Exits with 1 when behavior or looks differ. Size and speed are reported, not
 * judged: timings are noisy, so read them next to the spread of the rounds.
 * Set BENCH_CHROME to use another Chromium.
 */

import { chromium } from 'playwright-core'
import { build } from 'vite'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync } from 'node:zlib'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const EXECUTABLE = process.env.BENCH_CHROME ?? '/opt/pw-browsers/chromium'
const TYPING_LINES = [60, 600]
const TYPING_ROUNDS = 6

const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const out = outIndex === -1 ? null : args.splice(outIndex, 2)[1]
if (!args[0]) {
  console.error('usage: compare-builds.mjs <baseline dist> [candidate dist] [--out report.json]')
  process.exit(2)
}
const builds = {
  baseline: resolve(args[0]),
  candidate: resolve(args[1] ?? join(ROOT, 'packages/prompt-area/dist')),
}

// ---------------------------------------------------------------------------
// Bundling
// ---------------------------------------------------------------------------

/** Bundles `code` the way a consumer's production build would. */
async function bundle(code, { external = [] } = {}) {
  // Inside the repo, so that `react` resolves, and `cn` for builds that still import it.
  const dir = mkdtempSync(join(ROOT, 'node_modules/.compare-builds-'))
  try {
    const entry = join(dir, 'entry.js')
    writeFileSync(entry, code)
    const result = await build({
      root: dir,
      configFile: false,
      logLevel: 'error',
      define: { 'process.env.NODE_ENV': '"production"' },
      resolve: { dedupe: ['react', 'react-dom', 'cn'] },
      build: {
        write: false,
        minify: true,
        rolldownOptions: {
          input: entry,
          external,
          preserveEntrySignatures: 'strict',
          output: { format: 'es' },
        },
      },
    })
    return result.output
      .filter((file) => file.type === 'chunk')
      .map((file) => file.code)
      .join('\n')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const SIZE_ENTRIES = {
  'PromptArea only': (dist) => `export { PromptArea } from '${dist}/prompt-area/index.js'`,
  'prompt-area entry': (dist) => `export * from '${dist}/prompt-area/index.js'`,
  'all exports': (dist) => `export * from '${dist}/index.js'`,
  helpers: (dist) => `export * from '${dist}/helpers/index.js'`,
}

async function measureSizes(dist) {
  const external = ['react', 'react-dom', 'react/jsx-runtime']
  const sizes = {}
  for (const [name, code] of Object.entries(SIZE_ENTRIES)) {
    sizes[name] = brotliCompressSync(await bundle(code(dist), { external })).length
  }
  sizes['styles.css'] = brotliCompressSync(readFileSync(join(dist, 'styles.css'))).length
  return sizes
}

const harness = (dist) => `
import { createElement as h, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { PromptArea, CompactPromptArea } from '${dist}/index.js'

const people = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper']
const triggers = [
  { char: '@', position: 'any', mode: 'dropdown', reopenOnChipClick: true, emptyMessage: 'No one',
    onSearch: (q) => people.filter((p) => p.toLowerCase().includes(q.toLowerCase()))
      .map((p) => ({ value: p, label: p, description: 'Person', data: { id: p.length } })) },
  { char: '/', position: 'start', mode: 'dropdown', chipStyle: 'inline',
    onSearch: () => [{ value: 'sum', label: 'summarize' }] },
  { char: '#', position: 'any', mode: 'dropdown', resolveOnSpace: true, onSearch: () => [] },
]
const types = ['application/pdf', 'text/csv', 'application/json', 'image/png', 'application/zip']

function App({ text = '', props = {}, compact }) {
  const [value, setValue] = useState(text ? [{ type: 'text', text }] : [])
  window.__value = value
  window.__setValue = setValue
  return h(compact ? CompactPromptArea : PromptArea, {
    value, onChange: setValue, triggers, markdown: true, markdownHeadings: true, autoGrow: true,
    placeholder: 'Ask anything', submitOnEnter: false, 'data-test-id': 'editor', ...props,
  })
}

let root
window.__mount = ({ files = 0, ...options }) => {
  root?.unmount()
  const container = document.getElementById('app')
  root = createRoot(container)
  const props = { ...options.props }
  if (files) {
    props.files = types.slice(0, files).map((type, i) => ({ id: type, name: 'file' + i + '.x', type, size: 1500 * 900 ** i }))
    props.onFileRemove = () => {}
  }
  flushSync(() => root.render(h(App, { ...options, props })))
}
window.__state = () => {
  const editor = document.querySelector('[contenteditable=true]')
  const point = (node, offset) => {
    if (!editor.contains(node)) return null
    const path = [offset]
    for (; node !== editor; node = node.parentNode) path.unshift([...node.parentNode.childNodes].indexOf(node))
    return path
  }
  // Attribute order is not behavior.
  const read = (node) => node.nodeType === 3 ? node.data : [
    node.nodeName,
    Object.fromEntries([...node.attributes].map((a) => [a.name, a.value]).sort()),
    [...node.childNodes].map(read),
  ]
  const s = getSelection()
  return JSON.stringify({
    dom: [...editor.childNodes].map(read),
    value: window.__value,
    selection: s.rangeCount ? [point(s.anchorNode, s.anchorOffset), point(s.focusNode, s.focusOffset)] : null,
    popover: document.querySelector('[role=listbox]')?.innerText ?? null,
  })
}
`

// ---------------------------------------------------------------------------
// Editing sessions
// ---------------------------------------------------------------------------

const type = (text) => async (page) => {
  await page.keyboard.type(text)
}
const press =
  (key, times = 1) =>
  async (page) => {
    for (let i = 0; i < times; i++) await page.keyboard.press(key)
  }
const click = (selector) => (page) => page.click(selector)
const paste = (data) => (page) =>
  page.evaluate((entries) => {
    const clipboardData = new DataTransfer()
    for (const [format, content] of Object.entries(entries)) clipboardData.setData(format, content)
    document
      .querySelector('[contenteditable=true]')
      .dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      )
  }, data)
const setValue = (value) => (page) => page.evaluate((next) => window.__setValue(next), value)
/** Undo groups typing by a 300 ms pause. */
const pause = (page) => page.waitForTimeout(350)

const RICH_HTML =
  '<h2>Plan</h2><p>Some <b>bold</b>, <i>italic</i> and <a href="https://example.com/a">a link</a></p>' +
  '<ul><li>one<ul><li>nested</li></ul></li><li>two</li></ul><ol start="3"><li>three</li></ol>' +
  '<pre><code class="language-ts">- const a = 1</code></pre>' +
  '<table><tr><th>h</th></tr><tr><td>c</td></tr></table>'

// The `#` trigger would claim the marker of a heading.
const noTriggers = { triggers: [] }

const SESSIONS = {
  'markdown while typing': {
    props: noTriggers,
    steps: [
      type('## A *new* heading'),
      press('Enter'),
      type('Some **bold**, *italic* and ***both*** at https://example.com/a,b. Done'),
      press('ArrowLeft', 8),
      type('x'),
      press('Backspace', 12),
      press('Home'),
      type('**'),
    ],
  },
  lists: {
    steps: [
      type('- one'),
      press('Enter'),
      type('two'),
      press('Tab'),
      press('Enter'),
      type('three'),
      press('Shift+Tab'),
      press('Enter', 2),
      type('1. first'),
      press('Enter'),
      type('second'),
      press('Enter'),
      type('third'),
      press('ArrowUp'),
      press('Home'),
      press('Backspace', 2),
    ],
  },
  'chips and suggestions': {
    steps: [
      type('Hi @a'),
      press('ArrowDown'),
      press('Enter'),
      type('and #tag then'),
      press('Backspace', 5),
      press('Backspace'),
      type('@zzz'),
      press('Escape'),
      type(' @gra'),
      press('Enter'),
      press('ArrowLeft', 2),
      press('Delete'),
    ],
  },
  'commands and replacing a chip': {
    steps: [
      type('/su'),
      press('Tab'),
      type('for @alan'),
      press('Enter'),
      click('[data-chip-trigger="@"]'),
      press('ArrowDown'),
      press('Enter'),
    ],
  },
  'deleting chips and selections': {
    steps: [
      type('a #tag '),
      press('Backspace', 2),
      type(' #two @ada'),
      press('Enter'),
      type('@alan'),
      press('Enter'),
      press('Backspace', 2),
      press('Home'),
      press('Delete', 3),
      type('one two'),
      press('Shift+ArrowLeft', 3),
      press('Delete'),
      press('Control+z', 2),
    ],
  },
  'code blocks and line breaks': {
    props: noTriggers,
    steps: [
      type('```ts'),
      press('Enter'),
      type('- const `a` = *1*'),
      press('Shift+Enter'),
      type('```'),
      press('Enter'),
      type('split **here** now'),
      press('ArrowLeft', 7),
      press('Enter'),
      press('ArrowUp', 4),
      press('Home'),
      press('Delete'),
      press('Control+a'),
      press('Enter'),
    ],
  },
  'undo and formatting': {
    steps: [
      type('hello world'),
      pause,
      press('Shift+Control+ArrowLeft'),
      press('Control+b'),
      press('Control+i'),
      pause,
      type('again'),
      pause,
      press('Control+z', 2),
      press('Control+Shift+z'),
      press('Control+a'),
      press('Backspace'),
      press('Control+z'),
    ],
  },
  paste: {
    props: noTriggers,
    steps: [
      type('before '),
      paste({ 'text/plain': 'plain', 'text/html': RICH_HTML }),
      paste({ 'text/plain': '1. a\n1. b\n- c\nhttps://example.com' }),
      press('Control+a'),
      press('Control+x'),
      press('Control+v'),
    ],
  },
  'external value': {
    text: '# Title\n\n  • nested\n1. one\n2. two\nsee http://a.test/x and **bold**',
    steps: [
      setValue([
        { type: 'text', text: '- dash\n' },
        { type: 'chip', trigger: '@', value: 'v', displayText: 'Vera', data: { a: 1 } },
        { type: 'text', text: ' tail\n' },
      ]),
      press('Control+End'),
      type('more'),
      setValue([]),
    ],
  },
  'length limit': { props: { maxLength: 12 }, steps: [type('0123456789**abc**')] },
  'plain mode': {
    props: { markdown: false },
    steps: [type('- a *b* # c https://a.test'), press('Enter'), type('d')],
  },
  'three files': { files: 3, steps: [type('hello')] },
  'five files': { files: 5, steps: [click('button:has-text("more")')] },
  'dark five files': { files: 5, dark: true, steps: [click('button:has-text("more")')] },
  compact: { compact: true, steps: [type('hello'), press('Enter'), type('- two')] },
}

// ---------------------------------------------------------------------------
// Running in Chromium
// ---------------------------------------------------------------------------

async function openPage(browser, code, css, dark = false) {
  const context = await browser.newContext({
    viewport: { width: 720, height: 560 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.setContent(
    `<!doctype html><html class="${dark ? 'dark' : ''}"><head><style>${css}
      body { background: var(--background); color: var(--foreground); font: 16px sans-serif; padding: 170px 40px; }
      *, *::before, *::after { animation: none !important; transition: none !important; }
    </style></head><body><div id="app"></div></body></html>`,
  )
  await page.addScriptTag({ content: code, type: 'module' })
  await page.waitForFunction(() => window.__mount)
  return { page, errors, close: () => context.close() }
}

/** Lets React commit and a (debounced) suggestion search settle. */
const settle = (page) => page.waitForTimeout(30)

async function runSession(browser, { code, css }, { steps, dark, ...options }) {
  const { page, errors, close } = await openPage(browser, code, css, dark)
  try {
    await page.evaluate((mount) => window.__mount(mount), options)
    await page.click('[contenteditable=true]')
    await page.keyboard.press('Control+End')
    const states = []
    for (const step of steps) {
      await step(page)
      await settle(page)
      states.push(await page.evaluate(() => window.__state()))
    }
    return { states, errors, screenshot: await page.screenshot() }
  } finally {
    await close()
  }
}

/**
 * Number of pixels that differ visibly between two screenshots. A pixel that
 * differs only faintly counts when many do: light borders and backgrounds look
 * like that, while antialiasing where strokes meet touches only a few.
 */
async function countChangedPixels(page, a, b) {
  if (a.equals(b)) return 0
  return page.evaluate(
    async (sources) => {
      const [x, y] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image()
          image.src = `data:image/png;base64,${source}`
          await image.decode()
          const canvas = new OffscreenCanvas(image.width, image.height)
          const context = canvas.getContext('2d')
          context.drawImage(image, 0, 0)
          return context.getImageData(0, 0, image.width, image.height).data
        }),
      )
      let strong = 0
      let faint = 0
      for (let i = 0; i < x.length; i += 4) {
        const difference = Math.max(
          ...[0, 1, 2].map((channel) => Math.abs(x[i + channel] - y[i + channel])),
        )
        if (difference > 40) strong++
        else if (difference > 8) faint++
      }
      return faint > 50 ? strong + faint : strong
    },
    [a.toString('base64'), b.toString('base64')],
  )
}

function typingText(lines) {
  const samples = [
    'The quick brown fox jumps over the lazy dog near the river bank.',
    '  • bullet with **bold** emphasis',
    '## Heading with *italic* flair',
    '1. first step',
    '2. second step',
    'see https://example.com/path for details',
  ]
  return Array.from({ length: lines }, (_, i) => samples[i % samples.length]).join('\n')
}

/** Handler times in ms for typing in the middle of a prompt of `lines` lines. */
async function measureTyping(browser, { code, css }, lines) {
  const { page, close } = await openPage(browser, code, css)
  try {
    await page.evaluate(() => {
      window.__times = []
      let start = 0
      // React listens on its root container, which sits inside these two.
      window.addEventListener('input', () => (start = performance.now()), true)
      // The microtask runs after React's own, so the commit is included.
      window.addEventListener('input', () =>
        queueMicrotask(() => window.__times.push(performance.now() - start)),
      )
    })
    await page.evaluate((mount) => window.__mount(mount), {
      text: typingText(lines),
      props: { maxHeight: 300 },
    })
    await page.evaluate(() => {
      const editor = document.querySelector('[contenteditable=true]')
      editor.focus()
      const breaks = [...editor.childNodes].filter((node) => node.nodeName === 'BR')
      getSelection().collapse(
        editor,
        [...editor.childNodes].indexOf(breaks[Math.floor(breaks.length / 2)]),
      )
    })
    await page.keyboard.type('warm up the engine first ')
    await page.evaluate(() => (window.__times = []))
    await page.keyboard.type(' then **bold** text and https://bench.example/x to finish')
    return await page.evaluate(() => window.__times)
  } finally {
    await close()
  }
}

const quantile = (values, q) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(q * values.length))]

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

const report = { size: {}, sessions: {}, typing: {} }
const loaded = {}
for (const [name, dist] of Object.entries(builds)) {
  report.size[name] = await measureSizes(dist)
  loaded[name] = {
    code: await bundle(harness(dist)),
    css: readFileSync(join(dist, 'styles.css'), 'utf8'),
  }
}

console.log('\nSize (brotli bytes)')
for (const [entry, before] of Object.entries(report.size.baseline)) {
  const after = report.size.candidate[entry]
  const delta = after - before
  console.log(
    `  ${entry.padEnd(20)}${String(before).padStart(7)} → ${String(after).padStart(6)}  ${delta > 0 ? '+' : ''}${delta} (${((delta / before) * 100).toFixed(1)}%)`,
  )
}

const browser = await chromium.launch({ executablePath: EXECUTABLE, headless: true })
let failed = false
try {
  const blank = await browser.newPage()
  console.log('\nBehavior and looks')
  for (const [name, session] of Object.entries(SESSIONS)) {
    const [before, after] = await Promise.all([
      runSession(browser, loaded.baseline, session),
      runSession(browser, loaded.candidate, session),
    ])
    const step = before.states.findIndex((state, i) => state !== after.states[i])
    const pixels = await countChangedPixels(blank, before.screenshot, after.screenshot)
    const problems = [
      step !== -1 &&
        `differs after step ${step + 1}\n      baseline:  ${before.states[step]}\n      candidate: ${after.states[step]}`,
      pixels > 0 && `${pixels} pixels changed`,
      after.errors.length > before.errors.length && `new errors: ${after.errors.join('; ')}`,
    ].filter(Boolean)
    report.sessions[name] = problems
    if (problems.length > 0) failed = true
    console.log(`  ${problems.length > 0 ? '✗' : '✓'} ${name}`)
    for (const problem of problems) console.log(`    ${problem}`)
  }

  console.log('\nTyping (ms per keystroke)')
  for (const lines of TYPING_LINES) {
    const rounds = { baseline: [], candidate: [] }
    for (let i = 0; i < TYPING_ROUNDS; i++) {
      // Alternate which build goes first, so drift hits both alike.
      const order = i % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']
      for (const name of order) rounds[name].push(await measureTyping(browser, loaded[name], lines))
    }
    report.typing[lines] = {}
    for (const [name, times] of Object.entries(rounds)) {
      const medians = times.map((round) => quantile(round, 0.5))
      const row = {
        median: quantile(times.flat(), 0.5),
        p95: quantile(times.flat(), 0.95),
        lowestRound: Math.min(...medians),
        highestRound: Math.max(...medians),
      }
      report.typing[lines][name] = row
      console.log(
        `  ${String(lines).padStart(4)} lines  ${name.padEnd(10)} median ${row.median.toFixed(2)}  p95 ${row.p95.toFixed(2)}  round medians ${row.lowestRound.toFixed(2)}–${row.highestRound.toFixed(2)}`,
      )
    }
  }
} finally {
  await browser.close()
}

if (out) writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`)
console.log(
  failed ? '\nThe builds behave or look different.' : '\nNo difference in behavior or looks.',
)
process.exitCode = failed ? 1 : 0
