/**
 * Lets the AI ask for input: words, a link, a choice, or images, videos, audio
 * and other files. The request shows above the prompt area, and the person
 * answers with the prompt area itself: its text, its attachments and its send
 * button. A request is plain JSON, so the arguments of a tool call can be one.
 *
 * @example
 * ```tsx
 * // request: { id: 'call_1', type: 'image', question: 'Which photos should I use?', max: 4 }
 * function Composer({ request, reply, send }) {
 *   const { bind, clear, isEmpty } = usePromptAreaState()
 *   const { files, addFiles, clearFiles } = useUploads() // your own uploads
 *   const { card, area, submit, canSubmit } = usePromptRequest(bind, {
 *     request,
 *     attachments: files,
 *     onFilesAdd: addFiles,
 *     onAnswer: (answer) => {
 *       reply(request.id, answer)
 *       clear()
 *       clearFiles()
 *     },
 *     onSkip: () => reply(request.id, null),
 *   })
 *
 *   return (
 *     <>
 *       {card && <PromptRequest {...card} />}
 *       <PromptArea {...bind} {...area} files={files} onSubmit={request ? submit : send} />
 *       <SendButton onSend={request ? submit : send} empty={request ? !canSubmit : isEmpty} />
 *     </>
 *   )
 * }
 * ```
 */

'use client'

import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { isCoarsePrimaryPointer } from './dom-helpers'
import { checkFiles, matchesAccept } from './file-limits'
import type { FileLimits } from './file-limits'
import { segmentsToPlainText } from './prompt-area-engine'
import { Icon } from './prompt-icon'
import { PromptQuestion, usePromptQuestion } from './prompt-question'
import type { PromptQuestionState, QuestionOption } from './prompt-question'
import type { Segment } from './types'
import type { PromptAreaBind } from './use-prompt-area-state'

export type InputRequestType = 'text' | 'url' | 'choice' | 'image' | 'video' | 'audio' | 'file'

export type InputRequest = {
  /** Tells requests apart, for example the id of the tool call. */
  id: string
  /** What to answer with. */
  type: InputRequestType
  question: string
  /** Shown under the question. */
  description?: string
  /** Answers to pick from. They also work beside a request for text or files. */
  options?: QuestionOption[]
  /** For `choice`: more than one option can be picked, and sending answers. */
  multiple?: boolean
  /** Fewest files, or picked options with `multiple`. Defaults to 1. */
  min?: number
  /** Most files, or picked options with `multiple`. No limit when left out or 0. */
  max?: number
  /**
   * Allowed files, written as for `<input accept>`. Defaults to every file of the
   * type, such as `'image/*'`.
   */
  accept?: string
  /** Largest allowed size of one file, in bytes. No limit when left out or 0. */
  maxSize?: number
  /** Can't be skipped, and words alone don't answer a request for files or a choice. */
  required?: boolean
}

export type InputAnswer = {
  /** What the person wrote, trimmed. For `url`, the full address. */
  text: string
  /** The same with its chips. */
  segments: Segment[]
  /** Values of the picked options. */
  values: string[]
}

/** The parts of `PromptAreaFile` and `PromptAreaImage` that a request looks at. */
export type RequestAttachment = {
  name?: string
  type?: string
  loading?: boolean
  progress?: number
  error?: string
}

/**
 * Why an answer or a file isn't accepted: a file of another type or too large,
 * too many or too few files or options, no web address, or an upload that is
 * still running or has failed.
 */
export type RequestProblem = 'accept' | 'maxSize' | 'max' | 'min' | 'url' | 'uploading' | 'failed'

export type UsePromptRequestOptions<Request extends InputRequest = InputRequest> = {
  /** The open request, if any. */
  request?: Request | null
  /** Everything attached to the prompt area: `files`, `images` or both. */
  attachments?: RequestAttachment[]
  /** Receives the added files that fit the request, or all while there is none. */
  onFilesAdd?: (files: File[]) => void
  /** Called with an answer that fits. Clear the prompt area and close the request. */
  onAnswer: (answer: InputAnswer, request: Request) => void
  /** Lets the person skip requests that aren't `required`. Close the request then. */
  onSkip?: (request: Request) => void
  /** Your own check, without side effects. Return a message to refuse the answer. */
  validate?: (answer: InputAnswer, request: Request) => string | undefined
  /** Replaces the English messages. */
  getMessage?: (problem: RequestProblem, request: Request) => string
}

export type PromptRequestCard = Omit<PromptQuestionState, 'onKeyDown'> & {
  request: InputRequest
  /** Files or options so far, such as `2/4`. Set when there is a `max`. */
  count?: string
  /** Why the last answer or file wasn't accepted. */
  error?: string
  /** Set for a request for files. */
  picker?: {
    accept?: string
    multiple: boolean
    disabled: boolean
    onFiles: (files: File[]) => void
  }
}

export type PromptRequestState = {
  /** Props for `<PromptRequest>`, or null while there is no request. */
  card: PromptRequestCard | null
  /** Props for the prompt area. */
  area: {
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void
    onFilesAdd?: (files: File[]) => void
    'aria-describedby'?: string
  }
  /** Answers the request. Returns false when there is none or the answer doesn't fit. */
  submit: () => boolean
  /** Whether there is something to send. */
  canSubmit: boolean
}

type FileKind = { accept?: string; one: string; many: string }

const FILE_KINDS: { [type in InputRequestType]?: FileKind } = {
  image: { accept: 'image/*', one: 'an image', many: 'images' },
  video: { accept: 'video/*', one: 'a video', many: 'videos' },
  audio: { accept: 'audio/*', one: 'an audio file', many: 'audio files' },
  file: { one: 'a file', many: 'files' },
}

const PAPERCLIP =
  'm16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551'

const NO_ATTACHMENTS: never[] = []
const NO_OPTIONS: never[] = []

function formatSize(bytes: number): string {
  const kb = bytes / 1024
  return kb < 1000 ? `${+kb.toFixed(1)} KB` : `${+(kb / 1024).toFixed(1)} MB`
}

function defaultMessage(problem: RequestProblem, request: InputRequest): string {
  const { type, min = 1, max, accept, maxSize = 0 } = request
  const kind = FILE_KINDS[type]
  const many = kind?.many ?? 'options'
  const count = (n?: number) => (n === 1 ? (kind?.one ?? 'one option') : `${n} ${many}`)
  switch (problem) {
    case 'accept':
      return `Only ${accept?.replace(/\s*,\s*/g, ', ') || many} can be added here.`
    case 'maxSize':
      return `Files can be up to ${formatSize(maxSize)}.`
    case 'max':
      return `No more than ${count(max)}, please.`
    case 'min':
      return `${kind ? 'Add' : 'Pick'} ${min > 1 ? 'at least ' : ''}${count(min)}.`
    case 'url':
      return 'Enter a web address, like example.com.'
    case 'uploading':
      return 'Wait until the upload is done.'
    case 'failed':
      return 'Remove the file that failed to upload.'
  }
}

/** The full address for what the person typed, or null. Adds a missing `https://`. */
function parseUrl(text: string): string | null {
  const hasScheme = /^https?:\/\//i.test(text)
  // Numbers, plain words and email addresses would pass as well.
  if (!hasScheme && !/^(?=[^/?#@]+([/?#]|$))[^/?#@]+\.[^/?#@]/.test(text)) return null
  try {
    return new URL(hasScheme ? text : `https://${text}`).href
  } catch {
    return null
  }
}

export function usePromptRequest<Request extends InputRequest = InputRequest>(
  bind: PromptAreaBind,
  {
    request,
    attachments = NO_ATTACHMENTS,
    onFilesAdd,
    onAnswer,
    onSkip,
    validate,
    getMessage = defaultMessage,
  }: UsePromptRequestOptions<Request>,
): PromptRequestState {
  const [state, setState] = useState<{
    id?: string
    picked: string[]
    /** Why the last file was refused. */
    rejected?: RequestProblem
    /** The picked values of a refused answer. Its message follows what changes since. */
    refused?: string[]
  }>({ picked: [] })
  // A new request starts from nothing.
  if (state.id !== request?.id) setState({ id: request?.id, picked: [] })

  const text = segmentsToPlainText(bind.value).trim()
  const kind = request ? FILE_KINDS[request.type] : undefined
  const accept = request?.accept || kind?.accept
  const options = request?.options ?? NO_OPTIONS
  // Without options there is nothing to pick, so words answer it.
  const isChoice = request?.type === 'choice' && options.length > 0
  const isMultiple = isChoice && request.multiple === true
  // Models often fill in what they don't need with null, 0 or ''.
  const max = ((kind || isMultiple) && request?.max) || undefined
  // The model may ask for more than it allows or offers.
  const most = Math.min(max ?? Infinity, isChoice ? options.length : Infinity)
  const min = Math.max(1, Math.min(request?.min ?? 1, most))
  const { picked } = state
  const count = kind ? attachments.length : picked.length

  const findProblem = (values: string[]): RequestProblem | undefined => {
    if (attachments.some(({ error }) => error)) return 'failed'
    if (attachments.some(({ loading, progress }) => loading || progress !== undefined)) {
      return 'uploading'
    }
    // One option answers any request.
    if (values.length > 0 && !isMultiple) return
    if (request?.type === 'url') return parseUrl(text) === null ? 'url' : undefined
    if (!kind && !isChoice) return
    // So do the person's own words, unless the request is required.
    if (count === 0 && text !== '' && !request?.required) return
    const isWrongType = ({ name = '', type }: RequestAttachment) =>
      type !== undefined && !matchesAccept({ name, type }, accept ?? '')
    if (kind && attachments.some(isWrongType)) return 'accept'
    if (count < min) return 'min'
    if (max !== undefined && count > max) return 'max'
  }

  /** The answer, and why it doesn't fit, if so. */
  const check = (current: Request, values: string[]) => {
    const problem = findProblem(values)
    const isUrl = current.type === 'url' && values.length === 0
    const answer = { text: (isUrl && parseUrl(text)) || text, segments: bind.value, values }
    const error = problem ? getMessage(problem, { ...current, min }) : validate?.(answer, current)
    return { answer, error }
  }

  // From a button back to the input. On touch, that would open the keyboard.
  const focus = () => {
    if (!isCoarsePrimaryPointer()) bind.ref.current?.focus()
  }

  const send = (values: string[]) => {
    if (!request) return false
    const { answer, error } = check(request, values)
    setState((prev) => ({ ...prev, rejected: undefined, refused: error ? values : undefined }))
    focus()
    if (error) return false
    onAnswer(answer, request)
    return true
  }

  const canSubmit = !!request && (text !== '' || attachments.length > 0 || picked.length > 0)

  const addFiles = (files: File[]) => {
    if (!kind) return onFilesAdd?.(files)
    const limits: FileLimits = { accept, maxSize: request?.maxSize || undefined, maxFiles: max }
    const { accepted, rejected } = checkFiles(files, limits, attachments.length)
    const reason = rejected[0]?.reason
    setState((prev) => ({ ...prev, rejected: reason === 'maxFiles' ? 'max' : reason }))
    if (accepted.length > 0) onFilesAdd?.(accepted)
  }

  const { onKeyDown, ...question } = usePromptQuestion(bind, {
    options: request ? options : undefined,
    picked: isMultiple ? picked : undefined,
    onAnswer: ({ value }) => {
      if (!isMultiple) return void send([value])
      setState((prev) => ({
        ...prev,
        picked: prev.picked.includes(value)
          ? prev.picked.filter((other) => other !== value)
          : [...prev.picked, value],
      }))
    },
    onSkip: request && onSkip && !request.required ? () => onSkip(request) : undefined,
  })

  let error: string | undefined
  if (request) {
    if (state.rejected) error = getMessage(state.rejected, request)
    else if (state.refused) error = check(request, isMultiple ? picked : state.refused).error
  }

  return {
    card: request
      ? {
          ...question,
          request,
          count: max === undefined ? undefined : `${count}/${max}`,
          error,
          picker:
            kind && onFilesAdd
              ? {
                  accept,
                  multiple: max !== 1,
                  disabled: max !== undefined && count >= max,
                  onFiles: (files) => {
                    addFiles(files)
                    focus()
                  },
                }
              : undefined,
        }
      : null,
    area: {
      onKeyDown,
      onFilesAdd: onFilesAdd && addFiles,
      'aria-describedby': request ? question.id : undefined,
    },
    submit: () => (canSubmit || kind || isChoice ? send(picked) : false),
    canSubmit,
  }
}

type RequestPickerProps = NonNullable<PromptRequestCard['picker']> & {
  type: InputRequestType
  label?: string
  className?: string
  children?: React.ReactNode
}

/** The button that opens the file picker. */
export function RequestPicker({
  accept,
  multiple,
  disabled,
  onFiles,
  type,
  label,
  className,
  children,
}: RequestPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const kind = FILE_KINDS[type]
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className={cn(
          'prompt-area-button border-border hover:bg-accent flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors disabled:pointer-events-none disabled:opacity-50',
          className,
        )}>
        <Icon path={PAPERCLIP} />
        {label ?? `Add ${multiple ? kind?.many : kind?.one}`}
        {children}
      </button>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []))
          // Lets the same file be added again after it was removed.
          e.target.value = ''
        }}
      />
    </>
  )
}

export function RequestCount({ count }: { count: string }) {
  return (
    <span role="status" className="text-foreground/70 [font-variant-numeric:tabular-nums]">
      {count}
    </span>
  )
}

export type PromptRequestProps = PromptRequestCard & {
  /** Text of the button that opens the file picker. */
  addLabel?: string
  /** Other ways to answer, shown at the end: a date picker, files from a library. */
  children?: React.ReactNode
  className?: string
}

export function PromptRequest({
  request,
  count,
  error,
  picker,
  addLabel,
  children,
  ...question
}: PromptRequestProps) {
  return (
    <PromptQuestion {...question} question={request.question} description={request.description}>
      {(picker || count) && (
        <div className="flex items-center gap-2 px-2 py-1">
          {picker && <RequestPicker {...picker} type={request.type} label={addLabel} />}
          {count && <RequestCount count={count} />}
        </div>
      )}
      {children}
      {error && (
        <div role="alert" className="text-destructive px-2 py-1">
          {error}
        </div>
      )}
    </PromptQuestion>
  )
}
