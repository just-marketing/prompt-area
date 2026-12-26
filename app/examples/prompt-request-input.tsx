'use client'

import { useState } from 'react'
import {
  ActionBar,
  PromptArea,
  PromptRequestInput,
  SendButton,
  text,
  usePromptAreaState,
  type InputRequest,
} from 'prompt-area'
import { AttachmentViewer } from './attachment-viewer'
import { isImage, openAttachment, REQUESTS, toAttachment, type Attachment } from './prompt-request'

const LABELS: { [id: string]: string } = {
  text: 'Text',
  url: 'Link',
  choice: 'Options',
  image: 'Images',
  video: 'Video',
  file: 'File',
}

export function PromptRequestInputExample() {
  const { bind, clear, isEmpty } = usePromptAreaState({
    initialValue: [text('This text stays here while you answer')],
  })
  const [request, setRequest] = useState<InputRequest | null>(
    REQUESTS.find(({ type }) => type === 'image') ?? null,
  )
  const [reply, setReply] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])

  const [viewed, setViewed] = useState<Attachment | null>(null)
  const open = ({ id }: { id: string }) =>
    openAttachment(
      attachments.find((attachment) => attachment.id === id),
      setViewed,
    )

  const close = (answer: string) => {
    setReply(answer)
    setRequest(null)
    setAttachments([])
  }
  const remove = ({ id }: { id: string }) =>
    setAttachments((prev) => prev.filter((attachment) => attachment.id !== id))

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-sm">
        <span className="text-muted-foreground mr-1">Let the AI ask for:</span>
        {REQUESTS.map((next) => (
          <button
            key={next.id}
            type="button"
            aria-pressed={next === request}
            // Keeps the focus in the input, as when the AI asks by itself.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setAttachments([])
              setRequest(next)
            }}
            className="hover:bg-accent aria-pressed:bg-accent cursor-pointer rounded-md border px-2 py-0.5">
            {LABELS[next.id]}
          </button>
        ))}
      </div>
      {reply && !request && (
        <p className="text-muted-foreground mb-3 truncate text-sm" aria-live="polite">
          {reply}
        </p>
      )}
      <PromptRequestInput
        request={request}
        images={attachments.filter(isImage).map(({ id, url, name }) => ({ id, url, alt: name }))}
        files={attachments.filter((attachment) => !isImage(attachment))}
        onFilesAdd={(files) => setAttachments((prev) => [...prev, ...files.map(toAttachment)])}
        onImageRemove={remove}
        onFileRemove={remove}
        onImageClick={open}
        onFileClick={open}
        onAnswer={({ text, values }) =>
          close(
            `Your answer: ${[...values, ...attachments.map(({ name }) => name), text]
              .filter(Boolean)
              .join(', ')}`,
          )
        }
        onSkip={() => close('You skipped the request.')}>
        <div className="rounded-2xl border p-4">
          <PromptArea {...bind} onSubmit={clear} placeholder="Ask anything..." minHeight={48} />
          <ActionBar right={<SendButton onSend={clear} empty={isEmpty} />} />
        </div>
      </PromptRequestInput>
      <AttachmentViewer attachment={viewed} onClose={() => setViewed(null)} />
    </div>
  )
}

export const promptRequestInputCode = `import { PromptArea } from '@/components/prompt-area'
import { PromptRequestInput } from '@/components/prompt-request-input'
import { usePromptAreaState } from '@/components/use-prompt-area-state'

// request, from the arguments of the model's tool call, for example:
// { id: 'call_1', type: 'image', question: 'Can you show me the screen?', max: 3 }
function Composer({ request, reply, send, viewFile }) {
  const { bind } = usePromptAreaState()
  // Your own uploads. Keep them apart from the attachments of the standard input.
  const { files, addFiles, removeFile, clearFiles } = useUploads()

  const close = (output) => {
    reply(request.id, output)
    clearFiles()
  }

  return (
    <PromptRequestInput
      request={request} // null while nothing is asked
      files={files}
      onFilesAdd={addFiles} // gets only the files that fit the request
      onFileRemove={removeFile}
      onFileClick={viewFile} // your own preview
      onAnswer={({ text, values }) => close({ text, values, files })}
      onSkip={() => close({ skipped: true })}>
      <PromptArea {...bind} onSubmit={send} />
    </PromptRequestInput>
  )
}`
