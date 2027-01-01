// Shrinks dist/styles.css, the prebuilt stylesheet, without changing a style.
//
// Tailwind registers every custom property that its shadow and animation utilities
// know, each one twice: with `@property`, and in a fallback for older browsers.
// Registering does two things: it sets an initial value, and it keeps the property
// from being inherited. This drops a registration where neither matters: when no rule
// sets the property, or when each rule that reads it also sets it. The initial value
// moves into the rules that read it.
import { readFileSync, writeFileSync } from 'node:fs'

const file = new URL('../dist/styles.css', import.meta.url)
const css = readFileSync(file, 'utf8')

const REGISTRATION = /@property (--tw-[\w-]+)\{([^}]*)\}/g
const FALLBACK = /@layer properties\{[^{}]*\{[^{}]*\{[^{}]*\}/

// The `enter` keyframes read what `fade-in-0` sets, but always on the same element.
// styles.css keeps the line height of the editor from being inherited.
const IS_HANDLED = /^--tw-(enter-|leading$)/

const rules = Array.from(css.replace(FALLBACK, '').matchAll(/\{([^{}]*)\}/g), ([, body]) => body)
const sets = (body, name) => body.split(';').some((line) => line.startsWith(`${name}:`))
const reads = (body, name) => new RegExp(`var\\(${name}[,)]`).test(body)

let trimmed = css
for (const [registration, name, body] of css.matchAll(REGISTRATION)) {
  const isSet = rules.some((rule) => sets(rule, name))
  const isInherited = rules.some((rule) => reads(rule, name) && !sets(rule, name))
  if (isSet && isInherited && !IS_HANDLED.test(name)) continue
  const initial = /initial-value:(.*)/.exec(body)?.[1]
  trimmed = trimmed
    .replace(registration, '')
    .replace(FALLBACK, (rule) => rule.replace(new RegExp(`${name}:[^;}]*;?`), ''))
  if (initial) trimmed = trimmed.replaceAll(`var(${name})`, `var(${name},${initial})`)
}

// Without any registration left, the block around the fallback is empty.
trimmed = trimmed.replace(/@layer properties\{[^{}]*\{[^{}]*\{\}\}\}/, '')

writeFileSync(file, trimmed)
