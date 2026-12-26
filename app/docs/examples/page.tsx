import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { DocsLead } from '@/components/docs/docs-primitives'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Examples',
  description:
    'Live, interactive examples of Prompt Area — triggers (@mentions, /commands, #tags), formatting, attachments, agent-style inputs, and developer-experience helpers.',
  alternates: { canonical: `${SITE_URL}/docs/examples` },
}

const EXAMPLES = [
  {
    href: '/docs/examples/triggers',
    title: 'Triggers',
    description: '@mentions, grouped suggestions, /commands, #tags, callbacks, and async search.',
  },
  {
    href: '/docs/examples/formatting',
    title: 'Formatting',
    description:
      'Inline markdown and code, a markdown / plain-text toggle, and rotating placeholders.',
  },
  {
    href: '/docs/examples/attachments',
    title: 'Attachments',
    description: 'Files and images by drop or paste, plus copy & paste with chips.',
  },
  {
    href: '/docs/examples/ai-chat',
    title: 'AI Chat',
    description:
      'A whole conversation to try: prompts with blanks, dictation, a queue with stop, and requests from the AI for choices, images and files.',
  },
  {
    href: '/docs/examples/dx-helpers',
    title: 'DX Helpers',
    description:
      'usePromptAreaState, trigger presets, segment helpers, and recall of earlier prompts.',
  },
  {
    href: '/docs/examples/vercel-ai-sdk',
    title: 'Vercel AI SDK',
    description: 'Stream chat with useChat — onSubmit to sendMessage, status-aware send/stop.',
  },
  {
    href: '/docs/examples/collaborative',
    title: 'Collaborative',
    description: 'Multiplayer composer over Vercel WebSockets — live presence, typing, shared doc.',
  },
  {
    href: '/skins',
    title: 'Agent Skins',
    description:
      'ChatGPT, Claude, Codex, Gemini and other agent inputs on the Skins page, ready to copy.',
  },
]

export default function ExamplesOverviewPage() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Examples</h1>
      <DocsLead>
        Live, interactive examples you can preview and copy. Each renders the real component —
        toggle between Preview and Code on any example.
      </DocsLead>

      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {EXAMPLES.map((ex) => (
          <Link
            key={ex.href}
            href={ex.href}
            className="group hover:bg-accent/40 flex items-start justify-between gap-3 rounded-lg border p-4 transition-colors">
            <span className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{ex.title}</span>
              <span className="text-muted-foreground text-sm leading-relaxed">
                {ex.description}
              </span>
            </span>
            <ArrowRight className="text-muted-foreground mt-1 size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </>
  )
}
