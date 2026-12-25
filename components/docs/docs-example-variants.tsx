'use client'

import { useState, type ReactNode } from 'react'
import { ExampleShowcase } from '@/components/example-showcase'
import { DocsH3 } from './docs-primitives'

type Variant = { label: string; description: ReactNode; code: string; preview: ReactNode }

// Like DocsExample, for several ways to do the same thing: shows one at a time.
export function DocsExampleVariants({
  id,
  title,
  description,
  variants,
}: {
  id: string
  title: string
  description: ReactNode
  variants: Variant[]
}) {
  const [index, setIndex] = useState(0)
  const variant = variants[index]
  return (
    <div className="flex flex-col gap-3">
      <DocsH3 id={id}>{title}</DocsH3>
      <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
      <div role="group" aria-label={title} className="flex flex-wrap gap-2">
        {variants.map(({ label }, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
            className="hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:border-primary cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors">
            {label}
          </button>
        ))}
      </div>
      <p className="text-muted-foreground text-sm leading-relaxed">{variant.description}</p>
      <ExampleShowcase key={variant.label} code={variant.code}>
        {variant.preview}
      </ExampleShowcase>
    </div>
  )
}
