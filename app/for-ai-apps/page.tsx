import type { Metadata } from 'next'
import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Boxes,
  Code2,
  Hand,
  ListPlus,
  Mic,
  Paperclip,
  Plug,
  Save,
  ShieldCheck,
  TextCursorInput,
  Zap,
} from 'lucide-react'
import { CodeBlock } from '@/components/code-block'
import { InstallMethodTabs } from '@/components/install-method-tabs'
import { SITE_URL } from '@/lib/site'
import { BackToHome } from '@/components/back-to-home'
import { FaqSection } from '@/components/faq-section'

export const metadata: Metadata = {
  title: 'React Input for AI Chatbots & LLM Apps — Prompt Area',
  description:
    'Prompt Area is a React chat input built for AI and LLM apps: @mentions, /commands, attachments, a message queue, and requests from the AI. It drops into any OpenAI, Anthropic, or Vercel AI SDK chatbot.',
  keywords: [
    'react input for AI chatbot',
    'chat textarea for LLM apps',
    'LLM chat UI component',
    'OpenAI chat UI component',
    'AI UI component react',
    'vercel ai sdk chat input',
    'human in the loop chat input',
    'react chat message queue',
  ],
  alternates: { canonical: `${SITE_URL}/for-ai-apps` },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/for-ai-apps`,
    title: 'React Input for AI Chatbots & LLM Apps — Prompt Area',
    description:
      'A React chat input built for AI and LLM apps: mentions, commands, attachments, and structured output for any model provider.',
  },
}

const FEATURES = [
  {
    icon: Bot,
    title: 'Built for AI chat, not documents',
    text: 'Mentions, slash commands, and tags map cleanly to context, actions, and metadata. Dropped files and recall of earlier prompts with the up arrow are built in too.',
  },
  {
    icon: Code2,
    title: 'Structured output for your model',
    text: 'Read typed chips with getChipsByTrigger() and plain text together. Send exactly what your prompt needs without parsing strings.',
  },
  {
    icon: Plug,
    title: 'Provider-agnostic',
    text: 'Works with OpenAI, Anthropic, the Vercel AI SDK, LangChain, or your own backend. Prompt Area owns the input, not your runtime.',
  },
  {
    icon: Zap,
    title: 'Zero dependencies, small download',
    text: 'No ProseMirror, Slate, or Lexical. The full editor is 20.6 kB, and you can build one from only the features you use, starting at 12.6 kB (brotli, without React).',
  },
  {
    icon: Boxes,
    title: 'Composable chat UI',
    text: 'Pair the input with Action Bar, Status Bar, Compact, and Chat Prompt Layout companions to assemble a full composer.',
  },
  {
    icon: ShieldCheck,
    title: 'Accessible & i18n-ready',
    text: 'ARIA roles, keyboard navigation, and IME/CJK composition handling so your chat works for everyone, in any language.',
  },
]

// Off until an app uses them. The conversation on the home page shows most of them at work.
const CONVERSATION_PARTS = [
  {
    icon: Hand,
    title: 'Requests from the AI',
    text: 'Your model asks for a choice, text, a link, images, videos, audio, or other files, and the request takes the place of the input until it is answered.',
    href: '/docs/examples/ai-chat#requests',
  },
  {
    icon: ListPlus,
    title: 'Message queue and stop button',
    text: 'People send the next message while the AI still answers. Messages go out one at a time, and Send turns into Stop.',
    href: '/docs/examples/ai-chat#queue',
  },
  {
    icon: TextCursorInput,
    title: 'Prompts with blanks',
    text: 'Turn {{name}} in a template into a blank to fill in. Tab goes to the next one.',
    href: '/docs/examples/ai-chat#blanks',
  },
  {
    icon: Save,
    title: 'Saved drafts',
    text: 'An unsent prompt survives a reload, chips included, with one draft per chat.',
    href: '/docs/api/hooks#use-prompt-draft',
  },
  {
    icon: Mic,
    title: 'Dictation',
    text: 'Speech is typed at the caret, with the speech recognition of the browser or your own engine.',
    href: '/docs/examples/ai-chat#dictation',
  },
  {
    icon: Paperclip,
    title: 'Upload progress and limits',
    text: 'Show progress and errors on each file, check type, size, and count, and attach a very long paste as a file.',
    href: '/docs/examples/attachments#files',
  },
]

const FAQ = [
  {
    question: 'What is the best React input component for an AI chatbot?',
    answer:
      'Prompt Area is a React chat input built specifically for AI and LLM apps. It provides @mentions, /commands, #tags, inline markdown, and file attachments in a single zero-dependency component, and returns structured data you can send straight to your model.',
  },
  {
    question: 'Does Prompt Area work with the Vercel AI SDK?',
    answer:
      'Yes. Prompt Area is the input layer only, so it drops into any chat stack. Read the plain text (and structured chips) from the composer and pass them to the Vercel AI SDK, OpenAI, Anthropic, or any provider.',
  },
  {
    question: 'Can I use Prompt Area as a ChatGPT- or Claude-style input?',
    answer:
      'Yes. The component ships example compositions for Claude Code–style and Codex-style inputs, including model selectors and context trays, that you can adapt to your own LLM app.',
  },
  {
    question: 'Can users drop files into the chat input?',
    answer:
      'Yes. Set the onFilesAdd prop to receive every dropped or pasted file, images included. The input shows a label while files are dragged over it, and your app checks and uploads the files.',
  },
  {
    question: 'Can the AI ask the user for input, such as a choice or a file?',
    answer:
      'Yes. Pass a request to PromptRequestInput, and it takes the place of the input until the person answers or skips it. A request is plain JSON, so your model can create one with a tool call, and the answer becomes the output of that call. This suits human-in-the-loop steps in agents.',
  },
  {
    question: 'Can users send a message while the AI is still answering?',
    answer:
      'Yes. The usePromptQueue hook lines up messages and sends them one at a time when the AI is done. PromptQueue shows what is waiting, and SendButton turns into a stop button.',
  },
  {
    question: 'Does Prompt Area support voice input?',
    answer:
      'Yes. usePromptDictation and DictationControls type speech at the caret. By default they use the speech recognition of the browser, which some browsers do not have and which may send the audio to the browser vendor. You can pass your own engine instead.',
  },
  {
    question: 'How do I send mentions and commands to my LLM?',
    answer:
      'Call getChipsByTrigger(value, "@") for mentions and getChipsByTrigger(value, "/") for commands to get typed values, then include them in your prompt or tool call alongside the message text.',
  },
]

function structuredData() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  }
}

export default function ForAiAppsPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-12 px-4 py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData()) }}
      />

      <BackToHome />

      <header className="flex flex-col gap-4">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          For AI & LLM apps
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          The React chat input built for AI apps
        </h1>
        <p className="text-muted-foreground text-base leading-relaxed">
          Prompt Area is a zero-dependency React composer for LLM chatbots and AI products. It
          brings @mentions, /commands, #tags, and file attachments to your input, lets your model
          ask for what it needs, and hands it clean structured data — no editor framework, no
          lock-in.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/#conversation"
            className="bg-foreground text-background inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90">
            Try a conversation
          </Link>
          <a
            href="https://github.com/just-marketing/prompt-area"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:bg-accent inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium transition-colors">
            Star on GitHub
            <ArrowUpRight className="size-3.5" />
          </a>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <div key={f.title} className="flex flex-col gap-2 rounded-lg border p-5">
            <f.icon className="text-foreground size-5" />
            <h2 className="text-base font-semibold">{f.title}</h2>
            <p className="text-muted-foreground text-sm leading-relaxed">{f.text}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">Everything around the answer</h2>
          <p className="text-muted-foreground leading-relaxed">
            In an AI chat, the input does more than take text. These parts are opt-in, and your app
            only downloads the ones it imports.
          </p>
        </div>
        <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
          {CONVERSATION_PARTS.map((part) => (
            <li key={part.title} className="flex items-start gap-3">
              <div className="bg-muted shrink-0 rounded-md p-2">
                <part.icon className="size-4" />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-semibold">
                  <Link href={part.href} className="underline-offset-4 hover:underline">
                    {part.title}
                  </Link>
                </h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{part.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <CodeBlock
          code={`// The AI asks by calling a tool. Your chat passes the call on as a request.
<PromptRequestInput
  request={{ id: call.id, type: 'image', question: 'Can you show me the screen?' }}
  files={files}
  onFilesAdd={addFiles}
  onAnswer={({ text }) => reply(call.id, { text, files })}>
  <PromptArea {...bind} onSubmit={send} />
</PromptRequestInput>`}
        />
        <Link
          href="/docs/examples/ai-chat"
          className="hover:bg-accent inline-flex items-center gap-1.5 self-start rounded-md border px-4 py-2 text-sm font-medium transition-colors">
          See the full example
          <ArrowRight className="size-4" />
        </Link>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">Drop it into your LLM stack</h2>
        <p className="text-muted-foreground leading-relaxed">
          Install the component, read the message and any structured chips, and send them to your
          provider. The input does not care which model or framework you use.
        </p>
        <CodeBlock
          code={`const { bind, plainText } = usePromptAreaState()
const mentions = getChipsByTrigger(bind.value, '@').map((c) => c.value)
const command = getChipsByTrigger(bind.value, '/')[0]?.value

await streamChat({
  messages: [{ role: 'user', content: plainText }],
  context: mentions,
  command,
})`}
        />
        <div className="max-w-xl">
          <InstallMethodTabs location="for_ai_apps" />
        </div>
      </section>

      <FaqSection items={FAQ} />

      <section className="flex flex-col gap-3 border-t pt-8">
        <h2 className="text-sm font-semibold">Keep exploring</h2>
        <div className="flex flex-col gap-2">
          <Link
            href="/blog/build-ai-chat-textarea-react-mentions"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors">
            <ArrowUpRight className="size-3.5" />
            How to build an AI chat textarea in React
          </Link>
          <Link
            href="/compare"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors">
            <ArrowUpRight className="size-3.5" />
            Compare Prompt Area vs other libraries
          </Link>
        </div>
      </section>
    </div>
  )
}
