import type { Metadata } from 'next'
import Link from 'next/link'
import { CodeBlock } from '@/components/code-block'
import { Callout, DocsLead, DocsP, DocsH2 } from '@/components/docs/docs-primitives'
import { DocsExample } from '@/components/docs/docs-example'
import { ExampleShowcase } from '@/components/example-showcase'
import { DocsExampleVariants } from '@/components/docs/docs-example-variants'
import {
  AiChatExample,
  aiChatCode,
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
})`

export const metadata: Metadata = {
  title: 'AI Chat',
  description:
    'A complete AI chat input for React, live: prompts with blanks to fill in, dictation, a message queue with a stop button, and requests from the AI for choices, images, videos and other input.',
  alternates: { canonical: `${SITE_URL}/docs/examples/ai-chat` },
}

export default function AiChatExamplesPage() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">AI Chat</h1>
      <DocsLead>
        In an AI chat, the input does more than take text. It helps people write a good prompt,
        takes the next message while the AI still answers, and collects what the AI asks for.
      </DocsLead>

      <DocsH2 id="conversation">Try the whole conversation</DocsH2>
      <DocsP>
        Report a bug to an AI in three steps. The AI is scripted, the input is real, and files stay
        in your browser.
      </DocsP>
      <ExampleShowcase code={aiChatCode}>
        <AiChatExample />
      </ExampleShowcase>
      <DocsP>
        Every part below also works on its own, and your app only downloads the ones it imports.
      </DocsP>

      <DocsH2 id="write">Write the prompt</DocsH2>
      <DocsExample
        id="blanks"
        title="Prompts with blanks"
        description="Give people a proven prompt and let them fill in only what changes. A blank works like an empty input: click it and type. Tab goes to the next one, a hint says what to do, and Send stops at a blank that was missed."
        code={promptBlanksCode}>
        <PromptBlanksExample />
      </DocsExample>
      <DocsExample
        id="dictation"
        title="Dictation"
        description="For prompts that are quicker to say than to type. Words appear at the caret, in gray while they can still change. Undo takes back the whole dictation."
        code={promptDictationCode}>
        <PromptDictationExample />
      </DocsExample>
      <Callout>
        Dictation uses the browser&apos;s speech recognition, which some browsers don&apos;t have
        and which may send the audio to the browser&apos;s vendor. Pass your own <code>engine</code>{' '}
        to use another service.
      </Callout>

      <DocsH2 id="answering">While the AI answers</DocsH2>
      <DocsExample
        id="queue"
        title="Stop and queue"
        description="Nobody has to wait for an answer to end. Messages line up and go out one at a time. After a stop, with the button or Escape, the queue waits until you send the next message."
        code={promptQueueCode}>
        <PromptQueueExample />
      </DocsExample>

      <DocsH2 id="asking">When the AI needs something</DocsH2>
      <DocsExampleVariants
        id="requests"
        title="Requests from the AI"
        description="The AI asks for exactly what it needs, and gets an answer it can use. There are three ways to show it:"
        variants={[
          {
            label: 'In place of the input',
            description:
              'Recommended for most apps. The request takes the place of the input. Once you answer or skip it, the input is back with what you had typed.',
            code: promptRequestInputCode,
            preview: <PromptRequestInputExample />,
          },
          {
            label: 'Above the input',
            description:
              'When the input should stay in view. The person answers in the input itself, and only what fits the request is accepted.',
            code: promptRequestCode,
            preview: <PromptRequestExample />,
          },
          {
            label: 'Options only',
            description:
              'The smallest one, for a question with a few options. Answer with a number key, the arrow keys and Enter, a click, or your own words.',
            code: promptQuestionCode,
            preview: <PromptQuestionExample />,
          },
        ]}
      />

      <DocsH2 id="connect">Connect your model</DocsH2>
      <DocsP>
        A request is plain JSON, so the model can make it with a tool call. This is the tool for the
        Vercel AI SDK. The code of the{' '}
        <a
          href="#conversation"
          className="text-foreground font-medium underline underline-offset-4">
          whole conversation
        </a>{' '}
        shows how the chat answers it.
      </DocsP>
      <CodeBlock code={TOOL_CODE} />
      <DocsP>
        Check the answer on your server too: the browser reports file types and sizes, and people
        can change what it sends.
      </DocsP>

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
