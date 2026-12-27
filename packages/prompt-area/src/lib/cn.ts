/**
 * Joins class names. When two of them set the same thing, only the last one stays, so
 * the `className` that an app passes wins over the styles of a component.
 *
 * It knows the kinds of Tailwind utilities that these components have on their root,
 * because an app can override only those. A merger for every utility adds about 9 kB to
 * an app. `cn.test.ts` compares this one with such a merger, the `cn` package.
 *
 * The npm build maps `@/lib/utils` to this file. In a shadcn project the components use
 * the project's own `cn` instead.
 */

// Tells `text-[14px]` from `text-[red]`.
const LENGTH = '\\d|\\[[\\d.-]|[[(](length:|calc|min|max|clamp)|([23]?xs|sm|base|md|lg|\\d?xl)\\b'

// What utilities set. The first pattern that matches counts, and its second item names
// the group. Without one, the group is what the first parentheses match.
const GROUPS: [string, string?][] = [
  [
    '(block|flex|grid|hidden|contents|flow-root|list-item|inline|inline-(block|flex|grid|table)|table|table-(c|foo|h|r).*|line-clamp-.*)$',
    'display',
  ],
  ['(static|fixed|absolute|relative|sticky)$', 'position'],
  [
    `text-(?!wrap|nowrap|balance|pretty|ellipsis|clip|shadow|(left|center|right|justify|start|end)$|${LENGTH})`,
    'color',
  ],
  ['border-(solid|dashed|dotted|double|hidden|none)$', 'line'],
  [`border-(?!([xytrblse]|b[es])(-|$)|collapse|separate|spacing|${LENGTH})`, 'border-color'],
  [
    'bg-(?!auto|cover|contain|fixed|local|scroll|clip|origin|blend|no-|repeat|gradient-|linear|radial|conic|none|center|top|bottom|left|right|position|size|[[(](url|image|length|position|size|[a-z-]*gradient))',
    'background',
  ],
  ['(border(-[by])?|rounded(-t)?|shadow|shrink|transition)$'],
  ['(items|justify)-(?!items|self)'],
  ['(cursor|pointer-events|transition(?!-[nd][io][rs]))-'],
  [
    `-?([mp][xytrbl]?|[wh]|size|gap|opacity|flex|shrink|text|border(-[by])?|rounded(-t)?|shadow(?!-(\\[?\\(?color|ini)))-(${LENGTH}|[[(]|(px|auto|full|none|initial|screen|fit|min|max|lh|[dls]?v[hw]|inner)$)`,
  ],
  ['\\[([\\w-]+):'],
]

// The groups that set more than themselves.
const SETS: Record<string, string> = {
  p: 'pt pr pb pl',
  px: 'pr pl',
  py: 'pt pb',
  m: 'mt mr mb ml',
  mx: 'mr ml',
  my: 'mt mb',
  size: 'w h',
  flex: 'flex shrink',
  rounded: 'rounded rounded-t',
  border: 'border border-b',
  'border-y': 'border-y border-b',
}

// Made on first use, so that an app can leave this file out when it uses none of it.
let patterns: [RegExp, string | undefined][]
const merged = new Map<string, string>()

export function cn(...names: (string | false | null | undefined)[]): string {
  const classes = names.filter(Boolean).join(' ')
  let result = merged.get(classes)
  if (result === undefined) {
    patterns ??= GROUPS.map(([pattern, group]) => [new RegExp('^' + pattern), group])
    const seen = new Set<string>()
    const kept: string[] = []
    for (const name of classes.split(/\s+/).reverse()) {
      // The modifiers are part of what `hover:p-2!` sets.
      const [, modifiers = '', utility = ''] = /^((?:\[.*?\]|\(.*?\)|[^[(])*:)?(.+)?$/.exec(name)!
      const plain = utility.replace(/^!|!$/, '')
      const [pattern, group] = patterns.find(([pattern]) => pattern.test(plain)) ?? []
      const key = pattern && (group ?? pattern.exec(plain)![1])
      const sets = key
        ? (SETS[key] ?? key).split(' ').map((item) => modifiers + (plain === utility) + item)
        : [name]
      if (!key || sets.some((item) => !seen.has(item))) kept.unshift(name)
      sets.forEach((item) => seen.add(item))
    }
    result = kept.join(' ')
    // Keeps a class name that changes on every render from filling the memory.
    if (merged.size > 500) merged.clear()
    merged.set(classes, result)
  }
  return result
}
