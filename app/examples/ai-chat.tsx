'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ActionBar,
  DictationControls,
  PromptArea,
  PromptQueue,
  PromptRequestInput,
  SendButton,
  segmentsToPlainText,
  text,
  usePromptAreaState,
  usePromptBlanks,
  usePromptDictation,
  usePromptQueue,
  type InputRequest,
} from 'prompt-area'
import { cn } from '@/lib/utils'
import { AttachmentViewer } from './attachment-viewer'
import { BlanksHint } from './blanks-hint'
import { isImage, openAttachment, toAttachment, type Attachment } from './prompt-request'

const TEMPLATE = 'When I {{do what?}} on the {{which?}} page, {{what happens?}}'
const FILLED_IN = 'When I apply a coupon on the checkout page, it goes blank'
const FOLLOW_UP = 'Also check the cart page.'

/** What the scripted AI asks for before it writes its report. */
const REQUESTS: InputRequest[] = [
  {
    id: 'browsers',
    type: 'choice',
    question: 'In which browsers do you see it?',
    multiple: true,
    options: ['Chrome', 'Firefox', 'Safari'].map((name) => ({ value: name, label: name })),
  },
  { id: 'screen', type: 'image', question: 'Can you show me the screen?', max: 3 },
]

const SAMPLE_IMAGE = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400">
<rect width="640" height="400" fill="#fff"/><rect width="640" height="48" fill="#e4e4e7"/>
<circle cx="28" cy="24" r="7" fill="#f87171"/><circle cx="52" cy="24" r="7" fill="#fbbf24"/>
<circle cx="76" cy="24" r="7" fill="#4ade80"/><rect x="104" y="12" width="420" height="24" rx="12" fill="#fff"/>
<text x="120" y="29" font-family="sans-serif" font-size="14" fill="#52525b">shop.example/checkout</text>
</svg>`

type Message = { id: number; from: 'person' | 'ai'; text: string; images?: Attachment[] }
type Answer = { text: string; request?: InputRequest }
type Step = { title: string; hint: string; action?: { label: string; run: () => void } }

const WORD_MS = 110
const WORDS_OF_THINKING = 8

export function AiChatExample() {
  const [round, setRound] = useState(0)
  return <Conversation key={round} onRestart={() => setRound(round + 1)} />
}

function Conversation({ onRestart }: { onRestart: () => void }) {
  const { bind, clear, isEmpty } = usePromptAreaState({ initialValue: [text(TEMPLATE)] })
  const blanks = usePromptBlanks(bind)
  const dictation = usePromptDictation(bind)
  const [messages, setMessages] = useState<Message[]>([
    { id: 0, from: 'ai', text: 'Hi! Tell me about the bug, and I will write the report.' },
  ])
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [answered, setAnswered] = useState('')
  const [request, setRequest] = useState<InputRequest | null>(null)
  const [replies, setReplies] = useState<string[]>([])
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [viewed, setViewed] = useState<Attachment | null>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const busy = answer !== null
  const isDone = replies.length === REQUESTS.length

  const add = (...added: Omit<Message, 'id'>[]) =>
    setMessages((prev) => [
      ...prev,
      ...added.map((message, index) => ({ ...message, id: prev.length + index })),
    ])

  const queue = usePromptQueue({
    busy,
    paused: request !== null,
    onSend: (segments) => {
      const prompt = segmentsToPlainText(segments)
      add({ from: 'person', text: prompt })
      setAnswer(
        isDone
          ? { text: `Added to the report: "${prompt}"` }
          : {
              text:
                replies.length > 0
                  ? 'Thanks. There is one more thing I need.'
                  : 'Thanks, that helps. I am looking for reports like this one, and then I need two more things from you to find the cause.',
              // After a stop, it goes on where it was.
              request: REQUESTS[replies.length],
            },
      )
    },
    onStop: () => {
      add({ from: 'ai', text: answered ? `${answered} (stopped)` : 'Stopped.' })
      setAnswer(null)
      setAnswered('')
    },
  })

  // Stands in for the AI: writes the answer word by word.
  useEffect(() => {
    if (!answer) return
    const words = answer.text.split(' ')
    let count = -WORDS_OF_THINKING
    const timer = setInterval(() => {
      count++
      if (count <= words.length) {
        setAnswered(words.slice(0, Math.max(count, 0)).join(' '))
        return
      }
      clearInterval(timer)
      setMessages((prev) => [...prev, { id: prev.length, from: 'ai', text: answer.text }])
      setAnswer(null)
      setAnswered('')
      setRequest(answer.request ?? null)
    }, WORD_MS)
    return () => clearInterval(timer)
  }, [answer])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [messages, answered, request, attachments, queue.items])

  const send = () => {
    // Go to the next blank instead of sending an unfinished prompt.
    if (isEmpty || blanks.selectNext()) return
    queue.submit(bind.value)
    clear()
  }

  const reply = (words: string) => {
    if (!request) return
    const images = attachments
    const next = [...replies, words || String(images.length)]
    add(
      { from: 'ai', text: request.question },
      { from: 'person', text: words, images: images.length > 0 ? images : undefined },
    )
    setReplies(next)
    setRequest(null)
    setAttachments([])
    setAnswer(
      next.length < REQUESTS.length
        ? { text: 'Got it.', request: REQUESTS[next.length] }
        : { text: `The report is ready. Browsers: ${next[0]}. Screenshots: ${next[1]}.` },
    )
  }

  const addFiles = (files: File[]) =>
    setAttachments((prev) => [...prev, ...files.map(toAttachment)])
  const open = ({ id }: { id: string }) =>
    openAttachment(
      [...attachments, ...messages.flatMap(({ images }) => images ?? [])].find(
        (attachment) => attachment.id === id,
      ),
      setViewed,
    )

  const step = getStep()
  function getStep(): Step {
    if (isDone) {
      return {
        title: 'The AI has what it needs',
        hint: 'Keep chatting, or go through it again.',
        action: { label: 'Start again', run: onRestart },
      }
    }
    if (request?.type === 'image') {
      return attachments.length > 0
        ? { title: '3. Give the AI what it asks for', hint: 'Click the image to view it, or send.' }
        : {
            title: '3. Give the AI what it asks for',
            hint: 'Pick, drop or paste an image.',
            action: {
              label: 'Use a sample',
              run: () =>
                addFiles([new File([SAMPLE_IMAGE], 'checkout.svg', { type: 'image/svg+xml' })]),
            },
          }
    }
    if (request || replies.length > 0) {
      return {
        title: '3. Give the AI what it asks for',
        hint:
          request || busy
            ? 'Its request takes the place of the input until you answer or skip it.'
            : 'You stopped it. Send a message, and it goes on.',
      }
    }
    if (busy) {
      return queue.items.length > 0
        ? { title: '2. Keep going while it answers', hint: 'Queued. It goes out by itself.' }
        : {
            title: '2. Keep going while it answers',
            hint: 'Send another message now, and it waits its turn.',
            action: { label: 'Queue one', run: () => queue.submit([text(FOLLOW_UP)]) },
          }
    }
    if (isEmpty || blanks.names.length > 0) {
      return {
        title: '1. Write the prompt',
        hint: 'Fill in the blanks with your own words.',
        action: { label: 'Fill in for me', run: () => bind.ref.current?.setText(FILLED_IN) },
      }
    }
    return { title: '1. Write the prompt', hint: 'Now send it.' }
  }

  return (
    <div className="flex h-[30rem] flex-col overflow-hidden rounded-2xl border">
      <div className="bg-muted flex min-h-16 items-center justify-between gap-3 border-b px-4 py-2 text-sm">
        <p aria-live="polite">
          <span className="block font-medium">{step.title}</span>
          <span className="text-foreground/70">{step.hint}</span>
        </p>
        {step.action && (
          <button
            type="button"
            // Keeps the focus in the input.
            onMouseDown={(e) => e.preventDefault()}
            onClick={step.action.run}
            className="bg-background hover:bg-accent shrink-0 cursor-pointer rounded-md border px-3 py-1.5 font-medium transition-colors">
            {step.action.label}
          </button>
        )}
      </div>
      <div
        ref={logRef}
        role="log"
        aria-label="Conversation"
        aria-busy={busy}
        tabIndex={0}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 text-sm">
        {messages.map(({ id, from, text, images }) => (
          <div
            key={id}
            className={cn(
              'flex max-w-[85%] flex-col gap-2 break-words first:mt-auto',
              from === 'person' && 'items-end self-end',
            )}>
            {images?.map((image) => (
              <button
                key={image.id}
                type="button"
                aria-label={`View ${image.name}`}
                onClick={() => open(image)}
                className="cursor-pointer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt="" className="h-16 rounded-lg border" />
              </button>
            ))}
            {text && (
              <p
                className={cn(
                  'max-w-full',
                  from === 'person' && 'bg-primary text-primary-foreground rounded-2xl p-3',
                )}>
                {text}
              </p>
            )}
          </div>
        ))}
        {busy && <p className="text-foreground/70 max-w-[85%]">{answered || 'Thinking...'}</p>}
      </div>
      <div className="p-3 pt-0">
        <PromptRequestInput
          request={request}
          images={attachments.filter(isImage).map(({ id, url, name }) => ({ id, url, alt: name }))}
          onFilesAdd={addFiles}
          onImageRemove={({ id }) =>
            setAttachments((prev) => prev.filter((attachment) => attachment.id !== id))
          }
          onImageClick={open}
          onAnswer={({ text, values }) => reply([...values, text].filter(Boolean).join(', '))}
          onSkip={() => reply('Skipped')}>
          <PromptQueue queue={queue} />
          <div className="group/composer rounded-2xl border p-4">
            <PromptArea
              {...bind}
              onKeyDown={blanks.onKeyDown}
              onSubmit={send}
              onEscape={queue.stop}
              placeholder={busy ? 'Queue the next message...' : 'Ask anything...'}
              minHeight={24}
              maxHeight={120}
            />
            <ActionBar
              left={<BlanksHint blanks={blanks} />}
              right={
                <>
                  <DictationControls dictation={dictation} />
                  <SendButton busy={busy} empty={isEmpty} onSend={send} onStop={queue.stop} />
                </>
              }
            />
          </div>
        </PromptRequestInput>
      </div>
      <AttachmentViewer attachment={viewed} onClose={() => setViewed(null)} />
    </div>
  )
}

export const aiChatCode = `import { useChat } from '@ai-sdk/react'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { ActionBar } from '@/components/action-bar'
import { DictationControls } from '@/components/dictation-controls'
import { PromptArea } from '@/components/prompt-area'
import { segmentsToPlainText } from '@/components/prompt-area-engine'
import { PromptQueue } from '@/components/prompt-queue'
import { PromptRequestInput } from '@/components/prompt-request-input'
import { SendButton } from '@/components/send-button'
import { usePromptAreaState } from '@/components/use-prompt-area-state'
import { usePromptBlanks } from '@/components/use-prompt-blanks'
import { usePromptDictation } from '@/components/use-prompt-dictation'
import { usePromptQueue } from '@/components/use-prompt-queue'

function Composer() {
  const { bind, clear, isEmpty } = usePromptAreaState()
  const { files, addFiles, removeFile, clearFiles } = useUploads() // your own uploads
  const { messages, status, sendMessage, stop, addToolOutput } = useChat({
    // Goes on once the person has answered.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
  })
  const busy = status === 'submitted' || status === 'streaming'

  // The AI asks by calling a tool, and waits for its output.
  const call = messages
    .at(-1)
    ?.parts.find(({ type, state }) => type === 'tool-askUser' && state === 'input-available')
  const request = call ? { id: call.toolCallId, ...call.input } : null
  const reply = (output) => {
    addToolOutput({ tool: 'askUser', toolCallId: call.toolCallId, output })
    clearFiles()
  }

  const blanks = usePromptBlanks(bind)
  const dictation = usePromptDictation(bind)
  const queue = usePromptQueue({
    busy,
    paused: status === 'error' || request !== null,
    onSend: (segments) => sendMessage({ text: segmentsToPlainText(segments) }),
    onStop: stop,
  })

  const send = () => {
    if (blanks.selectNext()) return // a blank is still to be filled in
    queue.submit(bind.value) // sent now, or queued while busy
    clear()
  }

  return (
    <>
      <button onClick={() => blanks.setTemplate('When I {{do what?}}, {{what happens?}}')}>
        Report a bug
      </button>
      <PromptRequestInput
        request={request}
        files={files}
        onFilesAdd={addFiles}
        onFileRemove={removeFile}
        onAnswer={({ text, values }) => reply({ text, values, files })}
        onSkip={() => reply({ skipped: true })}>
        <PromptQueue queue={queue} />
        <div className="rounded-2xl border p-4">
          <PromptArea
            {...bind}
            onKeyDown={blanks.onKeyDown}
            onSubmit={send}
            onEscape={queue.stop}
          />
          <ActionBar
            left={blanks.active && <span>Type to fill in {blanks.active}, Tab for the next</span>}
            right={
              <>
                <DictationControls dictation={dictation} />
                <SendButton busy={busy} empty={isEmpty} onSend={send} onStop={queue.stop} />
              </>
            }
          />
        </div>
      </PromptRequestInput>
    </>
  )
}`
