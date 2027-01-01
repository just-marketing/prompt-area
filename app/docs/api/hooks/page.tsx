import type { Metadata } from 'next'
import Link from 'next/link'
import { CodeBlock } from '@/components/code-block'
import { DocsLead, DocsP, DocsH2, PropTable } from '@/components/docs/docs-primitives'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Hooks & Helpers',
  description:
    'API reference for usePromptAreaState, useMarkdownMode (markdown / plain-text toggle), usePromptHistory (recall earlier prompts), usePromptDraft (keep unsent prompts), usePromptQueue, usePromptBlanks, usePromptQuestion, usePromptDictation, the file helpers, the trigger presets (mentionTrigger, commandTrigger, hashtagTrigger, callbackTrigger), and segment helpers like getChipsByTrigger.',
  alternates: { canonical: `${SITE_URL}/docs/api/hooks` },
}

export default function HooksApiPage() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Hooks &amp; Helpers</h1>
      <DocsLead>
        The developer-experience layer: a state hook, trigger preset factories, and segment helpers
        that remove boilerplate.
      </DocsLead>

      <DocsH2 id="use-prompt-area-state">usePromptAreaState()</DocsH2>
      <DocsP>
        Manages the segment value, ref, and derived state. Call it once and spread{' '}
        <code className="font-mono">bind</code> onto the component.
      </DocsP>
      <CodeBlock
        code={`const { bind, plainText, isEmpty, hasChips, chips, clear, focus } =
  usePromptAreaState()

<PromptArea {...bind} />`}
      />
      <PropTable
        rows={[
          {
            name: 'bind',
            type: '{ ref, value, onChange }',
            description: 'Spread onto <PromptArea {...bind} />.',
          },
          {
            name: 'plainText',
            type: 'string',
            description: 'Derived plain text of the current value.',
          },
          { name: 'isEmpty', type: 'boolean', description: 'True when empty or whitespace-only.' },
          {
            name: 'hasChips',
            type: 'boolean',
            description: 'True when the value contains a chip.',
          },
          { name: 'chips', type: 'ChipSegment[]', description: 'All chip segments in the value.' },
          { name: 'clear()', type: '() => void', description: 'Clear all content.' },
          { name: 'focus() / blur()', type: '() => void', description: 'Focus or blur the input.' },
          {
            name: 'insertChip()',
            type: "(chip: Omit<ChipSegment, 'type'>) => void",
            description: 'Insert a chip imperatively.',
          },
        ]}
      />

      <DocsH2 id="use-markdown-mode">useMarkdownMode()</DocsH2>
      <DocsP>
        Owns the markdown / plain-text variant as a named mode and returns a{' '}
        <code className="font-mono">markdown</code> boolean to spread onto the component, plus{' '}
        <code className="font-mono">toggle</code>. Switching is non-destructive — the text is kept,
        only its rendering changes. The <code className="font-mono">a-large-small</code> (
        <code className="font-mono">ALargeSmall</code>) icon is the conventional toggle control.
      </DocsP>
      <CodeBlock
        code={`const { bind } = usePromptAreaState()
const { markdown, mode, toggle } = useMarkdownMode()

<PromptArea {...bind} markdown={markdown} />
<button onClick={toggle} aria-pressed={markdown}>
  <ALargeSmall className="size-4" />
</button>`}
      />
      <PropTable
        rows={[
          {
            name: 'mode',
            type: "'markdown' | 'plain'",
            description: 'The active variant.',
          },
          {
            name: 'markdown',
            type: 'boolean',
            description: 'True in markdown mode — spread as the markdown prop.',
          },
          {
            name: 'isPlainText',
            type: 'boolean',
            description: 'True in plain-text mode (inverse of markdown).',
          },
          {
            name: 'toggle()',
            type: '() => void',
            description: 'Flip between markdown and plain text.',
          },
          {
            name: 'setMode(mode)',
            type: "(mode: 'markdown' | 'plain') => void",
            description: 'Switch to an explicit mode.',
          },
        ]}
      />
      <DocsP>
        Options: <code className="font-mono">initialMode</code> (default{' '}
        <code className="font-mono">&apos;markdown&apos;</code>),{' '}
        <code className="font-mono">mode</code> for controlled use, and{' '}
        <code className="font-mono">onModeChange</code>. The pure{' '}
        <code className="font-mono">oppositeMode(mode)</code> helper is exported for custom toggles.
      </DocsP>

      <DocsH2 id="use-prompt-history">usePromptHistory()</DocsH2>
      <DocsP>
        Recalls earlier prompts with the arrow keys, as in a terminal. ArrowUp in an empty input
        brings back the last prompt, chips included, and ArrowDown goes forward. Text the user typed
        is never replaced.
      </DocsP>
      <CodeBlock
        code={`const { bind, clear } = usePromptAreaState()
const history = usePromptHistory(bind)

<PromptArea
  {...bind}
  onKeyDown={history.onKeyDown}
  onSubmit={(segments) => {
    history.add(segments)
    clear()
  }}
/>`}
      />
      <PropTable
        rows={[
          {
            name: 'onKeyDown',
            type: '(e: KeyboardEvent) => void',
            description: 'Pass to PromptArea. Handles ArrowUp and ArrowDown.',
          },
          {
            name: 'add(segments)',
            type: '(segments: Segment[]) => void',
            description: 'Remember a prompt. Empty prompts and immediate repeats are skipped.',
          },
          {
            name: 'entries',
            type: 'Segment[][]',
            description: 'Remembered prompts, oldest first. Save them to keep them across visits.',
          },
          { name: 'clear()', type: '() => void', description: 'Forget all prompts.' },
        ]}
      />
      <DocsP>
        Options, as the second argument: <code className="font-mono">initialEntries</code> and{' '}
        <code className="font-mono">maxEntries</code> (default 50).
      </DocsP>

      <DocsH2 id="use-prompt-draft">usePromptDraft()</DocsH2>
      <DocsP>
        Keeps an unsent prompt in the browser&apos;s storage, so that it survives a reload. The
        draft goes away when the prompt is emptied. A prompt that your app starts with is not
        replaced. After a submit, call clear(): it also removes the draft when the submit unmounts
        the composer. Chips are stored with their data, attached files are not.
      </DocsP>
      <CodeBlock
        code={`const { bind } = usePromptAreaState()
usePromptDraft(bind, { key: \`draft-\${chatId}\` })

<PromptArea {...bind} />`}
      />
      <PropTable
        rows={[
          {
            name: 'key',
            type: 'string',
            description:
              'Where the draft is stored. When it changes, the input shows the draft of the new key, or is emptied.',
          },
          {
            name: 'storage',
            type: "Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>",
            default: 'localStorage',
            description: 'Pass sessionStorage to keep drafts to one browser tab.',
          },
          {
            name: 'delay',
            type: 'number',
            default: '300',
            description: 'Milliseconds to wait after the last change before saving.',
          },
        ]}
      />

      <DocsH2 id="use-prompt-queue">usePromptQueue()</DocsH2>
      <DocsP>
        Lines up messages sent while the AI is still answering, and sends them one at a time as each
        answer ends. After a stop, and while <code className="font-mono">paused</code>, the queue
        waits until the next message is sent. Show it with{' '}
        <code className="font-mono">PromptQueue</code>, and use{' '}
        <code className="font-mono">SendButton</code> for the send and stop buttons. See the{' '}
        <Link
          href="/docs/examples/ai-chat"
          className="text-foreground font-medium underline underline-offset-4">
          live examples
        </Link>
        .
      </DocsP>
      <CodeBlock
        code={`const queue = usePromptQueue({
  busy,
  paused: status === 'error',
  onSend: (segments) => sendMessage({ text: segmentsToPlainText(segments) }),
  onStop: stop,
})
const send = () => {
  queue.submit(bind.value)
  clear()
}

<PromptQueue queue={queue} />
<PromptArea {...bind} onSubmit={send} onEscape={queue.stop} />
<SendButton busy={busy} empty={isEmpty} onSend={send} onStop={queue.stop} />`}
      />
      <PropTable
        rows={[
          {
            name: 'submit(segments, data?)',
            type: '(segments: Segment[], data?: Data) => void',
            description:
              'Sends the message, or queues it while busy. data, such as its files, is passed on to onSend.',
          },
          {
            name: 'stop()',
            type: '() => void',
            description: 'Calls onStop and holds the queue. Does nothing unless busy.',
          },
          {
            name: 'items',
            type: '{ id, segments, data }[]',
            description: 'Messages waiting for their turn, next one first.',
          },
          {
            name: 'isWaiting',
            type: 'boolean',
            description: 'True when messages are left but nothing is being answered.',
          },
          {
            name: 'sendNext() / remove(id)',
            type: '() => void / (id: number) => void',
            description: 'Send the next message now, or take one out of the queue.',
          },
        ]}
      />
      <DocsP>
        In CompactPromptArea, pass the <code className="font-mono">SendButton</code> as{' '}
        <code className="font-mono">submitButton</code>.
      </DocsP>

      <DocsH2 id="use-prompt-blanks">usePromptBlanks()</DocsH2>
      <DocsP>
        For prompts with blanks to fill in, written as{' '}
        <code className="font-mono">{'{{name}}'}</code>. A blank works like an empty input: the
        active one has a caret, typing fills it in, and erasing the words brings it back. Tab goes
        to the next blank and Shift+Tab back. After the last blank, Tab leaves the input as usual.
        Braces that the person types or pastes stay plain text. Name a blank after what belongs
        there, and show a hint with <code className="font-mono">active</code>, so that nobody has to
        guess what to do.
      </DocsP>
      <CodeBlock
        code={`const blanks = usePromptBlanks(bind)

<button onClick={() => blanks.setTemplate('Write a {{tone}} email to {{name}}.')}>
  Email
</button>
<PromptArea
  {...bind}
  onKeyDown={blanks.onKeyDown}
  onSubmit={(segments) => {
    // Go to the next blank instead of sending an unfinished prompt.
    if (!blanks.selectNext()) send(segments)
  }}
/>
{blanks.active && <p>Type to fill in {blanks.active}, Tab for the next</p>}`}
      />
      <PropTable
        rows={[
          {
            name: 'setTemplate(template)',
            type: '(template: string) => void',
            description: 'Replaces the prompt and selects the first blank.',
          },
          {
            name: 'selectNext()',
            type: '() => boolean',
            description:
              'Selects the blank after the caret, else the first one. False when none is left.',
          },
          {
            name: 'names',
            type: 'string[]',
            description: 'The blanks that are still to be filled in, in order.',
          },
          {
            name: 'active',
            type: 'string | null',
            description: 'The blank that typing fills in now. Null when the caret is elsewhere.',
          },
          {
            name: 'onKeyDown',
            type: '(e: KeyboardEvent) => void',
            description: 'Pass to the prompt area. Handles Tab, Shift+Tab, and deleting a blank.',
          },
        ]}
      />

      <DocsH2 id="use-prompt-question">usePromptQuestion()</DocsH2>
      <DocsP>
        Shows a question from the AI above the input, with{' '}
        <code className="font-mono">PromptQuestion</code>. While the input is empty, keys 1 to 9
        answer it, and the arrow keys and Enter pick an option. Nothing is selected at first, so
        Enter alone doesn&apos;t answer. Other text is the person&apos;s own answer and goes to{' '}
        <code className="font-mono">onSubmit</code>.
      </DocsP>
      <CodeBlock
        code={`const { onKeyDown, ...card } = usePromptQuestion(bind, {
  options: question?.options, // { value, label, description? }[]
  onAnswer: (option) => answer(option.value),
  onSkip: () => skip(), // optional: adds an X button, and Escape skips too
})

{question && <PromptQuestion {...card} question={question.text} />}
<PromptArea
  {...bind}
  onKeyDown={onKeyDown}
  aria-describedby={question ? card.id : undefined}
/>`}
      />

      <DocsH2 id="use-prompt-request">usePromptRequest()</DocsH2>
      <DocsP>
        Lets the AI ask for words, a link, a choice, images, videos, audio or other files, with{' '}
        <code className="font-mono">PromptRequest</code> above the input. The person answers with
        the input itself: its text, its attachments and its send button. An option or other words
        also answer a request for files, unless it is <code className="font-mono">required</code>.
      </DocsP>
      <CodeBlock
        code={`const { card, area, submit, canSubmit } = usePromptRequest(bind, {
  request, // { id: 'call_1', type: 'image', question: 'Which photos?', max: 4 } or null
  attachments: files,
  onFilesAdd: addFiles,
  onAnswer: ({ text, values }) => reply(request.id, { text, values, files }),
  onSkip: () => reply(request.id, { skipped: true }),
})

{card && <PromptRequest {...card} />}
<PromptArea {...bind} {...area} files={files} onSubmit={request ? submit : send} />
<SendButton
  onSend={request ? submit : send}
  empty={request ? !canSubmit : isEmpty}
/>`}
      />
      <PropTable
        rows={[
          {
            name: 'request',
            type: 'InputRequest | null',
            description:
              'The open request: { id, type, question, description?, options?, multiple?, min?, max?, accept?, maxSize?, required? }. type is text, url, choice, image, video, audio or file.',
          },
          {
            name: 'attachments',
            type: '{ name?, type?, loading?, progress?, error? }[]',
            description:
              'What is attached to the prompt area: your files, images or both. Running and failed uploads hold the answer back, so pass uploadStatus to the prompt area to show why.',
          },
          {
            name: 'onFilesAdd',
            type: '(files: File[]) => void',
            description:
              'Receives the added files that fit the request. Without it there is no button to add files.',
          },
          {
            name: 'onAnswer',
            type: '(answer, request) => void',
            description:
              'Called with an answer that fits: { text, segments, values }. values holds the picked options.',
          },
          {
            name: 'onSkip',
            type: '(request) => void',
            description:
              'Lets people skip requests that are not required, with the X button or Escape.',
          },
          {
            name: 'validate',
            type: '(answer, request) => string | undefined',
            description:
              'Your own check, for example for a number or a date. Return a message to refuse the answer.',
          },
          {
            name: 'getMessage',
            type: '(problem, request) => string',
            description:
              'Replaces the English messages. problem is accept, maxSize, max, min, url, uploading or failed.',
          },
        ]}
      />
      <DocsP>
        <code className="font-mono">{'<PromptRequest>'}</code> takes{' '}
        <code className="font-mono">addLabel</code> for the text of its button, and{' '}
        <code className="font-mono">children</code> for other ways to answer, such as a date picker.
        Give each request its own <code className="font-mono">id</code>. Add{' '}
        <code className="font-mono">{'submitButton={<SendButton ... />}'}</code> to{' '}
        <code className="font-mono">CompactPromptArea</code> so that files can be sent without text.
      </DocsP>

      <DocsH2 id="prompt-request-input">PromptRequestInput</DocsH2>
      <DocsP>
        The recommended way to show a request: in place of the input. Wrap the input in it: the
        input is hidden while the AI waits, and comes back with its text, caret and undo history. It
        takes the options of <code className="font-mono">usePromptRequest</code>, and the
        attachments of the answer as <code className="font-mono">files</code> and{' '}
        <code className="font-mono">images</code>. Keys typed in the first half second are ignored,
        so that they don&apos;t answer by accident. A second Enter or click right after the answer
        doesn&apos;t send the input either. With <code className="font-mono">onSkip</code>, the
        request has an X button in the top right.
      </DocsP>
      <CodeBlock
        code={`<PromptRequestInput
  request={request}
  files={answerFiles}
  onFilesAdd={addAnswerFiles}
  onFileRemove={removeAnswerFile}
  onFileClick={viewFile} // for example, to show it at full size
  onAnswer={({ text, values }) => reply(request.id, { text, values, files: answerFiles })}
  onSkip={() => reply(request.id, { skipped: true })}>
  <PromptArea {...bind} onSubmit={send} />
</PromptRequestInput>`}
      />

      <DocsH2 id="use-prompt-dictation">usePromptDictation()</DocsH2>
      <DocsP>
        Types what the person says at the caret, with{' '}
        <code className="font-mono">DictationControls</code> for the microphone, timer, cancel and
        done buttons. Editing or sending the prompt ends the dictation and keeps the text. It uses
        the browser&apos;s speech recognition, which some browsers don&apos;t have and which may
        send the audio to the browser&apos;s vendor.
      </DocsP>
      <CodeBlock
        code={`const dictation = usePromptDictation(bind, { lang: 'en-US', onError: showError })

<PromptArea {...bind} />
<ActionBar right={<DictationControls dictation={dictation} />} />

// Another service: report the whole text so far, final and still changing
const engine: DictationEngine = ({ onText, onEnd }, lang) => {
  const stream = openTranscription(lang, { onText, onEnd })
  return { stop: () => stream.finish(), cancel: () => stream.abort() }
}
usePromptDictation(bind, { engine })`}
      />
      <PropTable
        rows={[
          {
            name: 'isSupported',
            type: 'boolean',
            description:
              'False on the server and in browsers without speech recognition. DictationControls shows nothing then.',
          },
          { name: 'isListening', type: 'boolean', description: 'True during a dictation.' },
          {
            name: 'start() / stop()',
            type: '() => void',
            description: 'Start listening, or end the dictation and keep the text.',
          },
          {
            name: 'cancel()',
            type: '() => void',
            description: 'End the dictation and bring back the prompt from before it.',
          },
        ]}
      />

      <DocsP>
        <code className="font-mono">usePromptHistory</code>,{' '}
        <code className="font-mono">usePromptBlanks</code> and{' '}
        <code className="font-mono">usePromptQuestion</code> each return an{' '}
        <code className="font-mono">onKeyDown</code>, and{' '}
        <code className="font-mono">usePromptRequest</code> has it in{' '}
        <code className="font-mono">area</code>. To use several, call them one after another: each
        skips a key that another has handled.
      </DocsP>

      <DocsH2 id="file-helpers">File helpers</DocsH2>
      <PropTable
        rows={[
          {
            name: 'checkFiles(files, limits, attached?)',
            type: '=> { accepted: File[]; rejected: { file, reason }[] }',
            description:
              'Splits files by the limits accept (as in a file input), maxSize (bytes) and maxFiles. reason names the broken limit. Check uploads on the server as well.',
          },
          {
            name: 'pasteLongTextAsFile({ onFilesAdd, maxLength?, fileName? })',
            type: '=> (e: ClipboardEvent) => void',
            description:
              'For onRawPaste. Hands a pasted text longer than maxLength (default 10000 characters) to onFilesAdd as a text file. Text with chips copied on the same page stays text.',
          },
        ]}
      />
      <CodeBlock
        code={`const addFiles = (added: File[]) => {
  const { accepted, rejected } = checkFiles(
    added,
    { accept: 'image/*,.pdf,.txt', maxSize: 10_000_000, maxFiles: 5 },
    files.length,
  )
  upload(accepted)
  if (rejected.length > 0) showError(rejected)
}

<PromptArea
  {...bind}
  files={files}
  onFilesAdd={addFiles}
  onRawPaste={pasteLongTextAsFile({ onFilesAdd: addFiles })}
/>

// Put a pasted text back into the input
ref.current.appendText(await file.text())`}
      />

      <DocsH2 id="trigger-presets">Trigger presets</DocsH2>
      <DocsP>
        Each returns a <code className="font-mono">TriggerConfig</code> for the{' '}
        <code className="font-mono">triggers</code> prop. Pass{' '}
        <code className="font-mono">onSearch</code> to supply items, plus optional styling.
      </DocsP>
      <PropTable
        rows={[
          {
            name: 'mentionTrigger(opts?)',
            type: '(opts) => TriggerConfig',
            description: '@ dropdown for users, agents, or documents.',
          },
          {
            name: 'commandTrigger(opts?)',
            type: '(opts) => TriggerConfig',
            description:
              '/ dropdown anywhere in the input. Pass position: "start" to limit it to the start of a line.',
          },
          {
            name: 'hashtagTrigger(opts?)',
            type: '(opts) => TriggerConfig',
            description: '# tags that auto-resolve on space.',
          },
          {
            name: 'callbackTrigger(opts)',
            type: '(opts) => TriggerConfig',
            description: 'Fire a callback (e.g. file picker) instead of a dropdown.',
          },
        ]}
      />

      <DocsH2 id="segment-helpers">Segment helpers</DocsH2>
      <DocsP>Pure functions for building and reading segment arrays:</DocsP>
      <PropTable
        rows={[
          {
            name: 'text(value)',
            type: '(string) => TextSegment',
            description: 'Create a text segment.',
          },
          {
            name: 'chip(opts)',
            type: "(Omit<ChipSegment,'type'>) => ChipSegment",
            description: 'Create a chip segment.',
          },
          {
            name: 'getChips(segments)',
            type: '(Segment[]) => ChipSegment[]',
            description: 'All chips in a segment array.',
          },
          {
            name: 'getChipsByTrigger(segments, trigger)',
            type: '(Segment[], string) => ChipSegment[]',
            description: "Chips for one trigger, e.g. '@' or '/'.",
          },
          {
            name: 'isSegmentsEmpty(segments)',
            type: '(Segment[]) => boolean',
            description: 'True when empty or whitespace-only.',
          },
          {
            name: 'hasChips(segments)',
            type: '(Segment[]) => boolean',
            description: 'True when at least one chip is present.',
          },
        ]}
      />
      <CodeBlock
        code={`import { getChipsByTrigger } from '@/components/segment-helpers'

const mentions = getChipsByTrigger(bind.value, '@').map((c) => c.value)`}
      />
    </>
  )
}
