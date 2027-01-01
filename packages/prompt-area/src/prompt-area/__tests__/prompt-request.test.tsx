import { describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { PromptArea } from '../prompt-area'
import { PromptRequest, usePromptRequest } from '../prompt-request'
import type {
  InputRequest,
  PromptRequestState,
  RequestAttachment,
  UsePromptRequestOptions,
} from '../prompt-request'
import { usePromptAreaState, type PromptAreaState } from '../use-prompt-area-state'

const options = [
  { value: 'pg', label: 'Postgres' },
  { value: 'lite', label: 'SQLite' },
  { value: 'my', label: 'MySQL' },
]

const file = (name: string, type: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type })
const png = file('a.png', 'image/png')
const pdf = file('b.pdf', 'application/pdf')

function setup(
  first: Partial<InputRequest> | null,
  firstAttachments: RequestAttachment[] = [],
  extra: Partial<UsePromptRequestOptions> = {},
) {
  const onAnswer = vi.fn()
  const onSkip = vi.fn()
  const onFilesAdd = vi.fn()
  let area!: PromptAreaState
  let state!: PromptRequestState
  function Host({
    request,
    attachments,
  }: {
    request: Partial<InputRequest> | null
    attachments: RequestAttachment[]
  }) {
    const current = usePromptAreaState()
    const currentRequest = usePromptRequest(current.bind, {
      request: request && { id: '1', type: 'text', question: 'What now?', ...request },
      attachments,
      onAnswer,
      onSkip,
      onFilesAdd,
      ...extra,
    })
    useEffect(() => {
      area = current
      state = currentRequest
    })
    return (
      <>
        {currentRequest.card && <PromptRequest {...currentRequest.card} />}
        <PromptArea
          {...current.bind}
          {...currentRequest.area}
          onSubmit={currentRequest.submit}
          submitOnEnter
        />
      </>
    )
  }
  const { rerender, container } = render(<Host request={first} attachments={firstAttachments} />)
  const editor = screen.getByRole('textbox')
  return {
    onAnswer,
    onSkip,
    onFilesAdd,
    editor,
    press: (key: string) => fireEvent.keyDown(editor, { key }),
    write: (text: string) => act(() => area.bind.ref.current?.setText(text)),
    pick: (files: File[]) =>
      fireEvent.change(container.querySelector('input[type=file]')!, { target: { files } }),
    canSubmit: () => state.canSubmit,
    addFiles: (files: File[]) => act(() => state.area.onFilesAdd?.(files)),
    update: (request: Partial<InputRequest> | null, attachments: RequestAttachment[] = []) =>
      rerender(<Host request={request} attachments={attachments} />),
  }
}

const answerOf = (fn: ReturnType<typeof vi.fn>) => fn.mock.lastCall?.[0]
const alertText = () => screen.queryByRole('alert')?.textContent

describe('usePromptRequest', () => {
  it('does nothing without a request', () => {
    const host = setup(null)
    host.write('hello')
    host.press('Enter')
    host.press('Escape')
    host.addFiles([pdf])
    expect(host.onAnswer).not.toHaveBeenCalled()
    expect(host.onSkip).not.toHaveBeenCalled()
    expect(host.onFilesAdd).toHaveBeenCalledExactlyOnceWith([pdf])
    expect(host.canSubmit()).toBe(false)
    expect(host.editor).not.toHaveAttribute('aria-describedby')
  })

  it('asks for words', () => {
    const { editor, press, write, onAnswer, canSubmit } = setup({ description: 'In one line' })
    expect(editor).toHaveAccessibleDescription('What now? In one line')
    press('Enter')
    expect(onAnswer).not.toHaveBeenCalled()
    expect(alertText()).toBeUndefined()
    expect(canSubmit()).toBe(false)
    write('  Ship it ')
    expect(canSubmit()).toBe(true)
    press('Enter')
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(
      { text: 'Ship it', segments: [{ type: 'text', text: '  Ship it ' }], values: [] },
      expect.objectContaining({ id: '1' }),
    )
  })

  it.each([
    ['example.com', 'https://example.com/'],
    ['example.com?q=a@b', 'https://example.com/?q=a@b'],
    ['http://localhost:3000/a', 'http://localhost:3000/a'],
    ['HTTPS://example.com/a?b=c', 'https://example.com/a?b=c'],
  ])('takes the link %s', (typed, text) => {
    const { write, press, onAnswer } = setup({ type: 'url' })
    write(typed)
    press('Enter')
    expect(answerOf(onAnswer).text).toBe(text)
  })

  it.each([
    'no idea',
    'nothing',
    '42',
    'a.b@example.com',
    'me@example.com',
    'javascript:alert(1)',
    'ftp://example.com',
  ])('refuses %s as a link', (typed) => {
    const { write, press, onAnswer } = setup({ type: 'url' })
    write(typed)
    press('Enter')
    expect(onAnswer).not.toHaveBeenCalled()
    expect(alertText()).toBe('Enter a web address, like example.com.')
    write('example.com')
    expect(alertText()).toBeUndefined()
  })

  it('asks for one of several options, or other words', () => {
    const { press, write, onAnswer } = setup({ type: 'choice', options })
    press('Enter')
    expect(alertText()).toBe('Pick one option.')
    press('2')
    expect(answerOf(onAnswer)).toEqual({ text: '', segments: [], values: ['lite'] })
    write('Mongo')
    press('Enter')
    expect(answerOf(onAnswer)).toMatchObject({ text: 'Mongo', values: [] })
  })

  it('asks for several options', () => {
    const host = setup({ type: 'choice', options, multiple: true, min: 2, max: 2 })
    host.press('1')
    expect(screen.getByRole('button', { name: /Postgres/, pressed: true })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('1/2')
    host.press('Enter')
    expect(alertText()).toBe('Pick at least 2 options.')
    host.press('ArrowDown')
    host.press('ArrowDown')
    host.press(' ')
    expect(alertText()).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: /MySQL/ }))
    host.press('Enter')
    expect(alertText()).toBe('No more than 2 options, please.')
    expect(host.onAnswer).not.toHaveBeenCalled()
    host.press('1')
    host.write('and why not both')
    host.press('Enter')
    expect(answerOf(host.onAnswer)).toMatchObject({
      text: 'and why not both',
      values: ['lite', 'my'],
    })
  })

  it('starts the next request with nothing picked', () => {
    const request = { type: 'choice', options, multiple: true } as const
    const { press, update, canSubmit } = setup(request)
    press('1')
    expect(canSubmit()).toBe(true)
    update({ ...request, id: '2' })
    expect(canSubmit()).toBe(false)
    expect(screen.queryByRole('button', { pressed: true })).toBeNull()
  })

  it('asks for images', () => {
    const image = { name: 'a.png', type: 'image/png' }
    const request = { type: 'image', min: 2, max: 3 } as const
    const host = setup(request)
    const input = document.querySelector('input[type=file]')
    expect(input).toHaveAttribute('accept', 'image/*')
    expect(input).toHaveAttribute('multiple')
    expect(screen.getByRole('button', { name: 'Add images' })).toBeEnabled()

    host.pick([png, pdf])
    expect(host.onFilesAdd).toHaveBeenCalledExactlyOnceWith([png])
    expect(alertText()).toBe('Only images can be added here.')
    host.pick([png])
    expect(alertText()).toBeUndefined()

    host.update(request, [image])
    host.press('Enter')
    expect(alertText()).toBe('Add at least 2 images.')
    host.update(request, [image, { ...image, progress: 0.5 }])
    expect(alertText()).toBe('Wait until the upload is done.')
    host.update(request, [image, { ...image, error: 'Too large' }])
    expect(alertText()).toBe('Remove the file that failed to upload.')
    host.update(request, [image, { name: 'b.pdf', type: 'application/pdf' }])
    expect(alertText()).toBe('Only images can be added here.')
    // The image strip has no types.
    host.update(request, [image, {}, {}])
    expect(alertText()).toBeUndefined()
    expect(screen.getByRole('button', { name: 'Add images' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('3/3')
    host.addFiles([png])
    expect(alertText()).toBe('No more than 3 images, please.')
    host.press('Enter')
    expect(alertText()).toBeUndefined()
    expect(answerOf(host.onAnswer)).toEqual({ text: '', segments: [], values: [] })
  })

  it('limits the type and size of files', () => {
    const { pick, onFilesAdd } = setup({
      type: 'file',
      accept: '.pdf,.txt',
      maxSize: 1572864,
      max: 1,
    })
    expect(document.querySelector('input[type=file]')).not.toHaveAttribute('multiple')
    pick([png])
    expect(alertText()).toBe('Only .pdf, .txt can be added here.')
    pick([file('big.pdf', 'application/pdf', 1572865)])
    expect(alertText()).toBe('Files can be up to 1.5 MB.')
    expect(onFilesAdd).not.toHaveBeenCalled()
  })

  it('names small size limits in KB', () => {
    const { pick } = setup({ type: 'file', maxSize: 10240 })
    pick([file('notes.txt', 'text/plain', 10241)])
    expect(alertText()).toBe('Files can be up to 10 KB.')
  })

  it('can be answered when the model asks for more than it allows or offers', () => {
    const { press, write, update, onAnswer } = setup({ type: 'choice', required: true })
    write('Postgres')
    press('Enter')
    expect(answerOf(onAnswer).text).toBe('Postgres')

    write('')
    update({ id: '2', type: 'choice', options, multiple: true, min: 5, required: true })
    press('1')
    press('Enter')
    expect(alertText()).toBe('Pick at least 3 options.')
    press('2')
    press('3')
    press('Enter')
    expect(answerOf(onAnswer).values).toEqual(['pg', 'lite', 'my'])

    update({ id: '3', type: 'image', min: 3, max: 1, required: true }, [{ type: 'image/png' }])
    onAnswer.mockClear()
    press('Enter')
    expect(onAnswer).toHaveBeenCalledOnce()
  })

  it.each([
    { min: null, max: null, maxSize: null, accept: null, options: null },
    { min: 0, max: 0, maxSize: 0, accept: '', options: [] },
  ])('takes limits that the model filled in with nothing as left out: %o', (empty) => {
    const request = { type: 'image', ...empty } as unknown as Partial<InputRequest>
    const { pick, onFilesAdd } = setup(request)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add images' }).disabled).toBe(
      false,
    )
    pick([png, pdf])
    expect(onFilesAdd).toHaveBeenCalledWith([png])
    expect(alertText()).toBe('Only images can be added here.')
  })

  it('takes words or an option in place of files, unless the files are required', () => {
    const request = { type: 'video' as const, options: [{ value: 'none', label: 'No video' }] }
    const { press, write, update, onAnswer } = setup(request)
    write('Use the one from yesterday')
    press('Enter')
    expect(answerOf(onAnswer).text).toBe('Use the one from yesterday')
    onAnswer.mockClear()
    update({ ...request, id: '2', required: true })
    press('Enter')
    expect(onAnswer).not.toHaveBeenCalled()
    expect(alertText()).toBe('Add a video.')
    fireEvent.click(screen.getByRole('button', { name: /No video/ }))
    expect(answerOf(onAnswer).values).toEqual(['none'])
  })

  it('has no button for files when the app takes none', () => {
    setup({ type: 'audio' }, [], { onFilesAdd: undefined })
    expect(screen.queryByRole('button', { name: /Add/ })).toBeNull()
  })

  it('can be skipped unless it is required', () => {
    const { press, update, onSkip } = setup({})
    press('Escape')
    expect(onSkip).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: '1' }))
    update({ required: true })
    press('Escape')
    expect(screen.queryByRole('button', { name: 'Skip question' })).toBeNull()
    expect(onSkip).toHaveBeenCalledOnce()
  })

  it("uses the app's own check and messages", () => {
    const { press, write, onAnswer, update } = setup({}, [], {
      validate: ({ text }) => (/^\d+$/.test(text) ? undefined : 'Enter a number'),
      getMessage: (problem, { type }) => `${problem} ${type}`,
    })
    write('ten')
    press('Enter')
    expect(alertText()).toBe('Enter a number')
    write('10')
    expect(alertText()).toBeUndefined()
    press('Enter')
    expect(answerOf(onAnswer).text).toBe('10')
    update({ id: '2', type: 'url' })
    press('Enter')
    expect(alertText()).toBe('url url')
  })
})
