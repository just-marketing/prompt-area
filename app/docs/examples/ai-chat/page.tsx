import type { Metadata } from 'next'
import Link from 'next/link'
import { CodeBlock } from '@/components/code-block'
import { Callout, DocsLead, DocsP, DocsH2 } from '@/components/docs/docs-primitives'
import { DocsExample } from '@/components/docs/docs-example'
import {
  PromptQueueExample,
  promptQueueCode,
  PromptBlanksExample,
  promptBlanksCode,
  PromptQuestionExample,
  promptQuestionCode,
  PromptRequestInputExample,
  promptRequestInputCode,
  PromptRequestExample,
  promptRequestCode,
  PromptDictationExample,
  promptDictationCode,
} from '@/app/examples'

const SITE_URL = 'https://prompt-area.com'

const TOOL_CODE = `import { tool } from 'ai'
import { z } from 'zod'

export const askUser = tool({
  description: 'Ask the user for something you need before you can go on.',
  inputSchema: z.object({
    type: z.enum(['text', 'url', 'choice', 'image', 'video', 'audio', 'file']),
    question: z.string(),
    description: z.string().optional(),
    options: z.array(z.object({ value: z.string(), label: z.string() })).max(9).optional(),
    multiple: z.boolean().optional().describe('For choice: more than one option'),
    min: z.number().int().positive().optional().describe('Fewest files or options'),
    max: z.number().int().positive().optional().describe('Most files or options'),
    required: z.boolean().optional().describe('The user cannot skip it'),
  }),
  // No execute: the user answers in the chat.
})

// In the chat, with addToolOutput from useChat. part is the tool part in state 'input-available'.
const request = part && { id: part.toolCallId, ...part.input }
const reply = (toolCallId, output) => addToolOutput({ tool: 'askUser', toolCallId, output })`

export const metadata: Metadata = {
  title: 'AI Chat',
  description:
    'Live examples of optional parts for AI chat inputs in React: a message queue with a stop button, prompts with blanks to fill in, questions from the AI, requests for images, videos and other input, and dictation.',
  alternates: { canonical: `${SITE_URL}/docs/examples/ai-chat` },
}

export default function AiChatExamplesPage() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">AI Chat</h1>
      <DocsLead>
        Five optional parts for talking to an AI. Each works on its own, and your app only downloads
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
        id="request-input"
        title="Requests in place of the input"
        description="While the AI waits for an answer, its request takes the place of the input. We recommend this for most apps. Once you answer or skip it, the input is back with what you had typed. Files stay in your browser in this demo."
        code={promptRequestInputCode}>
        <PromptRequestInputExample />
      </DocsExample>
      <DocsExample
        id="request"
        title="Requests above the input"
        description="The alternative, when the input should stay in view: the person answers in the input itself. Only what fits the request is accepted. Files stay in your browser in this demo."
        code={promptRequestCode}>
        <PromptRequestExample />
      </DocsExample>
      <DocsP>
        A request is plain JSON, so the model can make it with a tool call. With the Vercel AI SDK:
      </DocsP>
      <CodeBlock code={TOOL_CODE} />
      <DocsP>
        Check the answer on your server too: the browser reports file types and sizes, and people
        can change what it sends.
      </DocsP>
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
