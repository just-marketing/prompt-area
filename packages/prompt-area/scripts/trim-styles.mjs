// Shrinks dist/styles.css, the prebuilt stylesheet, without changing a style.
//
// Tailwind registers every custom property that its shadow and animation utilities
// know, each one twice: with `@property`, and in a fallback for older browsers.
// This drops the ones that no rule in the stylesheet reads.
import { readFileSync, writeFileSync } from 'node:fs'

const file = new URL('../dist/styles.css', import.meta.url)
const css = readFileSync(file, 'utf8')

const read = new Set(Array.from(css.matchAll(/var\(\s*(--[\w-]+)/g), ([, name]) => name))
const keepIfRead = (declaration, name) => (read.has(name) ? declaration : '')

const trimmed = css
  .replace(/@property (--tw-[\w-]+)\{[^}]*\}/g, keepIfRead)
  .replace(/@layer properties\{[^{}]*\{[^{}]*\{[^{}]*\}/, (fallback) =>
    fallback.replace(/(--tw-[\w-]+):[^;}]*;?/g, keepIfRead),
  )

writeFileSync(file, trimmed)
