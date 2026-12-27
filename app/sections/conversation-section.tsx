'use client'

import { Suspense, useRef } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ArrowRight, Hand, ListPlus, Mic, TextCursorInput } from 'lucide-react'
import { Reveal } from '@/components/reveal'
import { useNearViewport } from '@/hooks/use-near-viewport'
import { track } from '@/lib/analytics'

const AiChatExample = dynamic(() =>
  import('@/app/examples/ai-chat').then((m) => ({ default: m.AiChatExample })),
)

const DOCS = '/docs/examples/ai-chat'

// In the order in which the conversation shows them.
const PARTS = [
  {
    icon: TextCursorInput,
    title: 'Prompts with blanks',
    text: 'Offer a proven prompt, and people fill in only what changes.',
    href: `${DOCS}#blanks`,
  },
  {
    icon: Mic,
    title: 'Dictation',
    text: 'Spoken words appear at the caret, in browsers with speech recognition.',
    href: `${DOCS}#dictation`,
  },
  {
    icon: ListPlus,
    title: 'Message queue',
    text: 'Send the next message while the AI still answers, or stop it.',
    href: `${DOCS}#queue`,
  },
  {
    icon: Hand,
    title: 'Requests from the AI',
    text: 'The AI asks for a choice, a link, an image or a file, right in the input.',
    href: `${DOCS}#requests`,
  },
]

// Same size as the example, so nothing moves when it arrives.
const placeholder = <div aria-hidden className="bg-card h-[30rem] rounded-2xl border" />

/** A whole scripted conversation with the real input, beside the parts it is made of. */
export function ConversationSection() {
  const [demoRef, near] = useNearViewport<HTMLDivElement>()
  const tracked = useRef(false)
  const handleInteract = () => {
    if (tracked.current) return
    tracked.current = true
    track('demo_interacted', { location: 'conversation' })
  }

  return (
    <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-12">
      <Reveal className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-2 text-center lg:text-left">
          <h2 className="text-2xl font-semibold tracking-tight">
            Built for the whole conversation
          </h2>
          <p className="text-muted-foreground">
            Report a bug to a scripted AI and see what the input does before, during, and after each
            answer.
          </p>
        </div>
        <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-1">
          {PARTS.map((part) => (
            <li key={part.title} className="flex items-start gap-3">
              <div className="bg-muted shrink-0 rounded-md p-2">
                <part.icon className="size-4" />
              </div>
              <div>
                <Link
                  href={part.href}
                  className="text-sm font-medium underline-offset-4 hover:underline">
                  {part.title}
                </Link>
                <p className="text-muted-foreground text-sm">{part.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-col items-center gap-3 lg:items-start">
          <p className="text-muted-foreground text-center text-sm lg:text-left">
            Each part is opt-in. Your app only downloads the ones it imports.
          </p>
          <Link
            href={DOCS}
            onClick={() => track('cta_clicked', { cta: 'ai_chat_example', location: 'home' })}
            className="hover:bg-accent inline-flex items-center gap-1.5 rounded-md border px-5 py-2.5 text-sm font-medium transition-colors">
            See the code
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </Reveal>
      <Reveal lift={false} delay={0.05} className="min-w-0">
        <div
          ref={demoRef}
          id="conversation"
          className="scroll-mt-20"
          onFocusCapture={handleInteract}
          onInputCapture={handleInteract}>
          {near ? (
            <Suspense fallback={placeholder}>
              <AiChatExample />
            </Suspense>
          ) : (
            placeholder
          )}
        </div>
      </Reveal>
    </div>
  )
}
