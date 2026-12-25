'use client'

import { useState } from 'react'
import {
  ActionBar,
  PromptArea,
  PromptRequest,
  SendButton,
  usePromptAreaState,
  usePromptRequest,
  type InputRequest,
  type PromptAreaFile,
} from 'prompt-area'
import { AttachmentViewer } from './attachment-viewer'

/** What a support assistant might ask for, one request after another. */
export const REQUESTS: InputRequest[] = [
  {
    id: 'text',
    type: 'text',
    question: 'What went wrong?',
    description: 'One or two sentences are enough.',
  },
  { id: 'url', type: 'url', question: 'Which page is it on?' },
  {
    id: 'choice',
    type: 'choice',
    question: 'In which browsers do you see it?',
    multiple: true,
    options: [
      { value: 'Chrome', label: 'Chrome' },
      { value: 'Firefox', label: 'Firefox' },
      { value: 'Safari', label: 'Safari' },
      { value: 'Edge', label: 'Edge' },
    ],
  },
  {
    id: 'image',
    type: 'image',
    question: 'Can you show me the screen?',
    description: 'Add screenshots, or paste them here.',
    max: 3,
  },
  {
    id: 'video',
    type: 'video',
    question: 'Can you record the steps?',
    max: 1,
    options: [{ value: 'It happens at random', label: 'It happens at random' }],
  },
  {
    id: 'file',
    type: 'file',
    question: 'Please attach the log file.',
    accept: '.log,.txt',
    max: 1,
    required: true,
  },
]

export type Attachment = PromptAreaFile & { url: string }

export const toAttachment = (file: File): Attachment => ({
  id: crypto.randomUUID(),
  name: file.name,
  size: file.size,
  type: file.type,
  url: URL.createObjectURL(file),
})

export const isImage = ({ type }: Attachment) => type?.startsWith('image/')

/** Images and videos open on the page, other files in a new tab. */
export const openAttachment = (
  attachment: Attachment | undefined,
  view: (attachment: Attachment) => void,
) => {
  if (!attachment) return
  if (/^(image|video)\//.test(attachment.type ?? '')) view(attachment)
  else window.open(attachment.url, '_blank', 'noopener')
}

export function PromptRequestExample() {
  const { bind, clear } = usePromptAreaState()
  const [step, setStep] = useState(0)
  const [replies, setReplies] = useState<string[]>([])
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [viewed, setViewed] = useState<Attachment | null>(null)
  const request = REQUESTS.at(step)

  const reply = (text: string) => {
    setReplies([...replies, text])
    setStep(step + 1)
    setAttachments([])
    clear()
  }
  const remove = ({ id }: { id: string }) =>
    setAttachments((prev) => prev.filter((attachment) => attachment.id !== id))
  const open = ({ id }: { id: string }) =>
    openAttachment(
      attachments.find((attachment) => attachment.id === id),
      setViewed,
    )

  const { card, area, submit, canSubmit } = usePromptRequest(bind, {
    request,
    attachments,
    onFilesAdd: (files) => setAttachments((prev) => [...prev, ...files.map(toAttachment)]),
    onAnswer: ({ text, values }) =>
      reply([...values, ...attachments.map(({ name }) => name), text].filter(Boolean).join(', ')),
    onSkip: () => reply('Skipped'),
  })

  return (
    <div>
      {replies.length > 0 && (
        <dl className="mb-3 flex flex-col gap-1 text-sm">
          {replies.map((text, index) => (
            <div key={REQUESTS[index].id} className="flex gap-2">
              <dt className="text-muted-foreground shrink-0">{REQUESTS[index].question}</dt>
              <dd className="min-w-0 truncate">{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {card ? (
        <PromptRequest {...card} />
      ) : (
        <button
          type="button"
          onClick={() => {
            setReplies([])
            setStep(0)
          }}
          className="text-muted-foreground hover:text-foreground mb-3 cursor-pointer text-xs underline underline-offset-4">
          Start again
        </button>
      )}
      <div className="rounded-xl border p-4">
        <PromptArea
          {...bind}
          {...area}
          images={attachments.filter(isImage).map(({ id, url, name }) => ({ id, url, alt: name }))}
          onImageRemove={remove}
          files={attachments.filter((attachment) => !isImage(attachment))}
          onFileRemove={remove}
          onImageClick={open}
          onFileClick={open}
          onSubmit={submit}
          placeholder={request ? 'Type your answer...' : 'Thanks, that is all.'}
          minHeight={48}
        />
        <ActionBar right={<SendButton onSend={submit} empty={!canSubmit} />} />
      </div>
      <AttachmentViewer attachment={viewed} onClose={() => setViewed(null)} />
    </div>
  )
}

export const promptRequestCode = `import { PromptArea } from '@/components/prompt-area'
import { PromptRequest, usePromptRequest } from '@/components/prompt-request'
import { SendButton } from '@/components/send-button'
import { usePromptAreaState } from '@/components/use-prompt-area-state'

// request, from the arguments of the model's tool call, for example:
// { id: 'call_1', type: 'image', question: 'Can you show me the screen?', max: 3 }
function Composer({ request, reply, send }) {
  const { bind, clear, isEmpty } = usePromptAreaState()
  const { files, addFiles, removeFile, clearFiles } = useUploads() // your own uploads

  const { card, area, submit, canSubmit } = usePromptRequest(bind, {
    request, // null while nothing is asked
    attachments: files,
    onFilesAdd: addFiles, // gets only the files that fit the request
    onAnswer: ({ text, values }) => {
      reply(request.id, { text, values, files })
      clear()
      clearFiles()
    },
    onSkip: () => reply(request.id, { skipped: true }),
  })
  const onSend = request ? submit : send

  return (
    <div>
      {card && <PromptRequest {...card} />}
      <PromptArea
        {...bind}
        {...area}
        files={files}
        onFileRemove={removeFile}
        onSubmit={onSend}
      />
      <SendButton onSend={onSend} empty={request ? !canSubmit : isEmpty} />
    </div>
  )
}`
