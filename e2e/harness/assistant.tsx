import { useLayoutEffect, useRef, useState, version } from 'react'
import {
  DictationControls,
  PromptArea,
  PromptQuestion,
  PromptQueue,
  PromptRequest,
  SendButton,
  checkFiles,
  pasteLongTextAsFile,
  segmentsToPlainText,
  usePromptAreaState,
  usePromptBlanks,
  usePromptDictation,
  usePromptDraft,
  usePromptQuestion,
  usePromptQueue,
  usePromptRequest,
  type DictationEvents,
  type PromptAreaFile,
  type TriggerConfig,
} from 'prompt-area'
import type { Harness, HarnessConfig } from './types'

type Added = PromptAreaFile & { file: File }

const forgetful: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
}

/** A chat composer with everything that helps to talk to an AI, wired up like an app does. */
export function Assistant({
  config,
  record,
  log,
  triggers,
}: {
  config: HarnessConfig
  record: (name: string, detail?: unknown) => void
  log: Harness['log']
  triggers: TriggerConfig[]
}) {
  const { requests = [], question, limits, longPaste, ...start } = config.assistant ?? {}
  const { bind, plainText, clear, isEmpty } = usePromptAreaState({ initialValue: config.value })
  const [busy, setBusy] = useState(start.busy ?? false)
  const [draftKey, setDraftKey] = useState(start.draftKey)
  const [files, setFiles] = useState<Added[]>([])
  const [isAsking, setIsAsking] = useState(question !== undefined)
  const [answered, setAnswered] = useState(0)
  const request = requests[answered]

  usePromptDraft(bind, {
    key: draftKey ?? 'none',
    storage: draftKey === undefined ? forgetful : undefined,
  })
  const blanks = usePromptBlanks(bind)

  const queue = usePromptQueue({
    busy,
    onSend: (segments) => {
      record('send', segmentsToPlainText(segments))
      setBusy(true)
    },
    onStop: () => {
      record('stop')
      setBusy(false)
    },
  })

  const asked = usePromptQuestion(bind, {
    options: isAsking ? question?.options : undefined,
    onAnswer: (option) => {
      record('answer', option.value)
      setIsAsking(false)
    },
    onSkip: question?.canSkip
      ? () => {
          record('skip')
          setIsAsking(false)
        }
      : undefined,
  })

  const addFiles = (added: File[]) => {
    const { accepted, rejected } = checkFiles(added, limits ?? {}, files.length)
    for (const { file, reason } of rejected) record('rejected', [file.name, reason])
    setFiles((all) => [
      ...all,
      ...accepted.map((file, i) => ({
        id: `${all.length + i}-${file.name}`,
        name: file.name,
        size: file.size,
        type: file.type,
        file,
      })),
    ])
  }

  const next = () => {
    setAnswered((n) => n + 1)
    setFiles([])
    clear()
  }
  const { card, area, submit, canSubmit } = usePromptRequest(bind, {
    request,
    attachments: files,
    onFilesAdd: addFiles,
    onAnswer: ({ text, values }) => {
      record('reply', { text, values, files: files.map(({ name }) => name) })
      next()
    },
    onSkip: ({ id }) => {
      record('skip', id)
      next()
    },
  })

  const speech = useRef<DictationEvents | null>(null)
  const [engine] = useState(() => (events: DictationEvents) => {
    speech.current = events
    return { stop: () => events.onEnd(), cancel: () => record('dictationCancelled') }
  })
  const dictation = usePromptDictation(bind, { engine })

  const send = () => {
    if (request) return void submit()
    queue.submit(bind.value)
    clear()
  }

  useLayoutEffect(() => {
    window.harness = {
      reactVersion: version,
      value: bind.value,
      text: plainText,
      log,
      get handle() {
        return bind.ref.current
      },
      setValue: bind.onChange,
      ask: () => {},
      setProps: () => {},
      assistant: {
        setBusy,
        setDraftKey,
        setTemplate: blanks.setTemplate,
        hear: (final, interim = '') => speech.current?.onText(final, interim),
        readFile: (index) => files[index].file.text(),
      },
    }
  }, [bind, plainText, log, blanks.setTemplate, files])

  return (
    <>
      <PromptQueue queue={queue} />
      {isAsking && question && <PromptQuestion {...asked} question={question.text} />}
      {card && <PromptRequest {...card} />}
      <PromptArea
        aria-label="Message"
        placeholder="Ask anything"
        markdown
        triggers={triggers}
        {...bind}
        {...area}
        files={files}
        onFileRemove={(file) => setFiles((all) => all.filter(({ id }) => id !== file.id))}
        onRawPaste={
          longPaste === undefined
            ? undefined
            : pasteLongTextAsFile({ onFilesAdd: addFiles, maxLength: longPaste })
        }
        onKeyDown={(e) => {
          blanks.onKeyDown(e)
          asked.onKeyDown(e)
          area.onKeyDown(e)
        }}
        onSubmit={send}
      />
      <DictationControls dictation={dictation} />
      <SendButton
        onSend={send}
        onStop={queue.stop}
        busy={busy}
        empty={request ? !canSubmit : isEmpty}
      />
    </>
  )
}
