/**
 * Shows a request from the AI in place of the standard input. Wrap the input in
 * it: while there is a request, the input is hidden and the request, with its
 * own text field, is in its place. The input comes back as it was, with what the
 * person had typed.
 *
 * @example
 * ```tsx
 * <PromptRequestInput
 *   request={request} // null while nothing is asked
 *   files={answerFiles} // the attachments of the answer, not of the input
 *   onFilesAdd={addAnswerFiles}
 *   onFileRemove={removeAnswerFile}
 *   onAnswer={({ text, values }) => reply(request.id, { text, values, files: answerFiles })}
 *   onSkip={() => reply(request.id, { skipped: true })}>
 *   <PromptArea {...bind} onSubmit={send} />
 * </PromptRequestInput>
 * ```
 */

'use client'

import { useRef } from 'react'
import { cn } from '@/lib/utils'
import { isCoarsePrimaryPointer } from './dom-helpers'
import { DropOverlay } from './drop-overlay'
import { PromptArea } from './prompt-area'
import { PromptRequest, RequestCount, RequestPicker, usePromptRequest } from './prompt-request'
import type { InputRequest, UsePromptRequestOptions } from './prompt-request'
import { SendButton } from './send-button'
import type { PromptAreaProps } from './types'
import { useFileDrop } from './use-file-drop'
import { useIsomorphicLayoutEffect } from './use-isomorphic-layout-effect'
import { usePromptAreaState } from './use-prompt-area-state'

/** What was meant for one of the two must not reach the other that just took its place. */
const HOLD_MS = 500

export type PromptRequestInputProps<Request extends InputRequest = InputRequest> = Omit<
  UsePromptRequestOptions<Request>,
  'attachments'
> &
  Pick<
    PromptAreaProps,
    'files' | 'images' | 'onFileRemove' | 'onImageRemove' | 'onFileClick' | 'onImageClick'
  > & {
    /** The standard input. Hidden, but not removed, while there is a request. */
    children: React.ReactNode
    /** Placeholder of the request's own text field. */
    placeholder?: string
    /** Text of the button that opens the file picker. */
    addLabel?: string
    /** Defaults to 'Skip'. */
    skipLabel?: string
    /** Other ways to answer, such as a date picker. */
    extra?: React.ReactNode
    /** Added to the box of the request. */
    className?: string
  }

export function PromptRequestInput<Request extends InputRequest = InputRequest>({
  request,
  children,
  ...form
}: PromptRequestInputProps<Request>) {
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLDivElement>(null)
  const hasFocus = useRef(false)
  const caret = useRef<Range | null>(null)
  const holdUntil = useRef(0)
  const swappedAt = useRef(-Infinity)
  const lastKey = useRef('')
  const id = request?.id
  const shownId = useRef(id)

  // Moves the focus along, but only if it was here, and never opens the keyboard on touch.
  useIsomorphicLayoutEffect(() => {
    if (shownId.current !== id) swappedAt.current = performance.now()
    shownId.current = id
    const input = inputRef.current
    const selection = window.getSelection()
    if (id !== undefined && input?.contains(document.activeElement)) {
      holdUntil.current = performance.now() + HOLD_MS
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null
      caret.current = input.contains(range?.startContainer ?? null) ? range : null
    }
    if (!hasFocus.current || isCoarsePrimaryPointer()) return
    const target = id === undefined ? input : rootRef.current
    target?.querySelector<HTMLElement>('[role=textbox],textarea')?.focus()
    if (id === undefined && caret.current) {
      selection?.removeAllRanges()
      selection?.addRange(caret.current)
      caret.current = null
    }
  }, [id])

  return (
    <div
      ref={rootRef}
      onFocus={() => {
        hasFocus.current = true
      }}
      onBlur={(e) => {
        // Not when the window loses the focus, or when a request just hid the input.
        const { target, relatedTarget: next } = e
        const input = inputRef.current
        if (target === document.activeElement || (input?.hidden && input.contains(target))) return
        if (!e.currentTarget.contains(next)) hasFocus.current = false
      }}
      onPointerDownCapture={() => {
        holdUntil.current = 0
        lastKey.current = ''
      }}
      onClickCapture={(e) => {
        // Safari doesn't focus a button that is clicked.
        hasFocus.current = true
        // The second click of a double click on Send or Skip.
        if (e.detail < 2 || performance.now() - swappedAt.current > HOLD_MS) return
        e.preventDefault()
        e.stopPropagation()
      }}
      onKeyDownCapture={(e) => {
        const now = performance.now()
        // The key that answered a request, pressed again or held down. It would answer
        // the next request too, or type into the draft. Enter would send the draft.
        const isAgain =
          (e.key === lastKey.current || (id === undefined && e.key === 'Enter')) &&
          now - swappedAt.current <= (e.repeat ? 2 : 1) * HOLD_MS
        if (!isAgain && (id === undefined || now > holdUntil.current)) {
          lastKey.current = e.key
          return
        }
        if (isAgain && e.repeat) swappedAt.current = now
        e.preventDefault()
        e.stopPropagation()
      }}>
      {request && <RequestForm key={request.id} request={request} {...form} />}
      <div ref={inputRef} hidden={!!request}>
        {children}
      </div>
    </div>
  )
}

type RequestFormProps<Request extends InputRequest> = Omit<
  PromptRequestInputProps<Request>,
  'children' | 'request'
> & { request: Request }

function RequestForm<Request extends InputRequest>({
  request,
  onAnswer,
  onSkip,
  onFilesAdd,
  validate,
  getMessage,
  files = [],
  images = [],
  placeholder,
  addLabel,
  skipLabel = 'Skip',
  extra,
  className,
  ...attachmentProps
}: RequestFormProps<Request>) {
  const { bind } = usePromptAreaState()
  const { card, area, submit, canSubmit } = usePromptRequest(bind, {
    request,
    attachments: [...files, ...images],
    onFilesAdd,
    onAnswer,
    onSkip,
    validate,
    getMessage,
  })
  const { isDragging, dropProps } = useFileDrop({
    onFilesAdd: area.onFilesAdd,
    disabled: false,
    onDropped: () => bind.ref.current?.focus(),
    wrapper: true,
  })
  if (!card) return null

  const { picker, count, onSkip: skip, ...rest } = card
  // Words alone don't answer a required request for files or a choice.
  const isComment =
    files.length + images.length > 0 || (request.required && (picker || request.type === 'choice'))
  const isAlternative = picker || card.options.length > 0
  const defaultPlaceholder = isComment
    ? 'Add a comment...'
    : isAlternative
      ? 'Or type your answer...'
      : 'Type your answer...'
  return (
    <div
      {...dropProps}
      className={cn(
        'prompt-request-input border-border bg-background relative rounded-2xl border p-2 shadow-xs',
        className,
      )}>
      <PromptRequest {...rest} className="mb-0 border-0 p-0 shadow-none">
        {picker ? (
          <div className="p-2">
            <RequestPicker
              {...picker}
              type={request.type}
              label={addLabel}
              className="w-full justify-center border-dashed py-5">
              {count && <RequestCount count={count} />}
            </RequestPicker>
          </div>
        ) : (
          count && (
            <div className="px-2 py-1">
              <RequestCount count={count} />
            </div>
          )
        )}
        {extra}
      </PromptRequest>
      <div className="flex items-end gap-2 pt-1 pl-2">
        <div className="min-w-0 flex-1 pb-1.5">
          <PromptArea
            {...bind}
            {...area}
            {...attachmentProps}
            files={files}
            images={images}
            onSubmit={submit}
            placeholder={placeholder ?? defaultPlaceholder}
            minHeight={24}
            maxHeight={200}
          />
        </div>
        {skip && (
          <button
            type="button"
            onClick={skip}
            className="prompt-area-button text-muted-foreground hover:bg-accent hover:text-foreground h-9 shrink-0 cursor-pointer rounded-full px-3 text-sm transition-colors">
            {skipLabel}
          </button>
        )}
        <SendButton onSend={submit} empty={!canSubmit} />
      </div>
      {isDragging && <DropOverlay className="inset-0 rounded-[inherit]" />}
    </div>
  )
}
