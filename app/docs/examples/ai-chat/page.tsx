import type { Metadata } from 'next'
import Link from 'next/link'
import { Callout, DocsLead, DocsP, DocsH2 } from '@/components/docs/docs-primitives'
import { DocsExample } from '@/components/docs/docs-example'
import {
  PromptQueueExample,
  promptQueueCode,
  PromptBlanksExample,
  promptBlanksCode,
  PromptQuestionExample,
  promptQuestionCode,
  PromptDictationExample,
  promptDictationCode,
} from '@/app/examples'

const SITE_URL = 'https://prompt-area.com'

export const metadata: Metadata = {
  title: 'AI Chat',
  description:
    'Live examples of optional parts for AI chat inputs in React: a message queue with a stop button, prompts with blanks to fill in, questions from the AI, and dictation.',
  alternates: { canonical: `${SITE_URL}/docs/examples/ai-chat` },
}

export default function AiChatExamplesPage() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">AI Chat</h1>
      <DocsLead>
        Four optional parts for talking to an AI. Each works on its own, and your app only downloads
        the ones it imports.
      </DocsLead>

      <DocsH2 id="example">Examples</DocsH2>
      <DocsExample
        id="queue"
        title="Stop and queue"
        description="Messages sent during an answer line up and go out one at a time. Stop with the button or Escape: the queue then waits until you send the next message."
        code={promptQueueCode}>
        <PromptQueueExample />
      </DocsExample>
      <DocsExample
        id="blanks"
        title="Prompts with blanks"
        description="Typing replaces the selected blank. Tab goes to the next one, Shift+Tab goes back, and a click selects a blank."
        code={promptBlanksCode}>
        <PromptBlanksExample />
      </DocsExample>
      <DocsExample
        id="question"
        title="A question from the AI"
        description="Answer with a number key, with the arrow keys and Enter, with a click, or in your own words. Skip it with the X or Escape, if the app allows it."
        code={promptQuestionCode}>
        <PromptQuestionExample />
      </DocsExample>
      <DocsExample
        id="dictation"
        title="Dictation"
        description="Words appear at the caret while you speak, in gray while they can still change. Undo takes back the whole dictation."
        code={promptDictationCode}>
        <PromptDictationExample />
      </DocsExample>
      <Callout>
        Dictation uses the browser&apos;s speech recognition, which some browsers don&apos;t have
        and which may send the audio to the browser&apos;s vendor. Pass your own <code>engine</code>{' '}
        to use another service.
      </Callout>

      <DocsP>
        Full signatures live in the{' '}
        <Link
          href="/docs/api/hooks#use-prompt-queue"
          className="text-foreground font-medium underline underline-offset-4">
          Hooks &amp; Helpers
        </Link>{' '}
        reference.
      </DocsP>
    </>
  )
}
