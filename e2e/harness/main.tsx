import { StrictMode, useLayoutEffect, useState, version } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ActionBar,
  ChatPromptLayout,
  CompactPromptArea,
  PromptArea,
  PromptRequestInput,
  StatusBar,
  UploadStatus,
  segmentsToPlainText,
  usePromptAreaState,
  usePromptHistory,
  type InputRequest,
  type PromptAreaFile,
  type PromptAreaImage,
  type PromptAreaProps,
} from 'prompt-area'
import { createPromptArea } from 'prompt-area/core'
import 'prompt-area/styles.css'
import { Assistant } from './assistant'
import { createTriggers } from './triggers'
import type { Harness, HarnessConfig } from './types'

const config = JSON.parse(decodeURIComponent(location.hash.slice(1)) || '{}') as HarnessConfig

const log: Harness['log'] = []
const record = (name: string, detail?: unknown) => void log.push([name, detail])

const CorePromptArea = createPromptArea()
const triggers = createTriggers(record)

function Composer() {
  const { bind, plainText, clear } = usePromptAreaState({ initialValue: config.value })
  const history = usePromptHistory(bind)
  const [props, setProps] = useState(config.props ?? {})
  const [files, setFiles] = useState<PromptAreaFile[]>(config.props?.files ?? [])
  const [requests, setRequests] = useState<InputRequest[]>([])
  const [images, setImages] = useState(config.props?.images ?? [])

  const shared = {
    'aria-label': 'Message',
    placeholder: 'Ask anything',
    markdown: true,
    ...props,
    ...bind,
    triggers,
    onSubmit: (segments) => {
      record('submit', segmentsToPlainText(segments))
      history.add(segments)
      clear()
    },
    onEscape: () => record('escape'),
    onChipAdd: (chip) => record('chipAdd', chip.value),
    onChipDelete: (chip) => record('chipDelete', chip.value),
    onChipClick: (chip) => record('chipClick', chip.value),
    onPaste: ({ source }) => record('paste', source),
    files,
    onFileRemove: (file) => setFiles((all) => all.filter((f) => f.id !== file.id)),
    images,
    uploadStatus: UploadStatus,
    onImageRemove: (image) => setImages((all) => all.filter((i) => i.id !== image.id)),
    ...(config.takesFiles && {
      onFilesAdd: (added, source) => {
        record('files', { source, names: added.map((file) => file.name) })
        setFiles((all) => [
          ...all,
          ...added.map(({ name, size, type }, i) => ({
            id: `${all.length + i}-${name}`,
            name,
            size,
            type,
          })),
        ])
      },
    }),
  } satisfies PromptAreaProps

  const ask = (next: InputRequest[]) => setRequests(next)

  // After every render, so tests see the latest value.
  useLayoutEffect(() => {
    window.harness = {
      reactVersion: version,
      value: bind.value,
      text: plainText,
      log,
      // Read when a test asks, because the editor can replace it.
      get handle() {
        return bind.ref.current
      },
      setValue: bind.onChange,
      ask,
      setProps: (next) => setProps((all) => ({ ...all, ...next })),
    }
  })

  if (config.component === 'compact') {
    return <CompactPromptArea {...shared} onPlusClick={() => record('plus')} />
  }
  const editorProps = {
    ...shared,
    onLinkClick: (url: string) => record('link', url),
    onUndo: () => record('undo'),
    onRedo: () => record('redo'),
    onFileClick: (file: PromptAreaFile) => record('fileClick', file.name),
    onImageClick: (image: PromptAreaImage) => record('imageClick', image.alt),
    onKeyDown: config.history ? history.onKeyDown : undefined,
  }
  if (config.component === 'core') {
    // Built without the optional features, so it takes fewer props.
    return (
      <CorePromptArea
        {...bind}
        onSubmit={shared.onSubmit}
        placeholder="Ask anything"
        aria-label="Message"
      />
    )
  }
  if (config.component === 'layout') {
    return (
      <ChatPromptLayout
        className="chat"
        prompt={
          <>
            <StatusBar left={<span>Draft</span>} />
            <PromptArea {...editorProps} />
            <ActionBar
              right={
                <button type="button" onClick={() => shared.onSubmit(bind.value)}>
                  Send
                </button>
              }
            />
          </>
        }>
        {Array.from({ length: 60 }, (_, i) => (
          <p key={i}>Message {i + 1}</p>
        ))}
      </ChatPromptLayout>
    )
  }
  if (config.takesRequests) {
    const next = () => {
      setFiles([])
      setRequests((all) => all.slice(1))
    }
    return (
      <PromptRequestInput
        request={requests[0]}
        files={files}
        onFilesAdd={(added) =>
          setFiles((all) => [
            ...all,
            ...added.map(({ name, type }, i) => ({ id: `${all.length + i}`, name, type })),
          ])
        }
        onFileRemove={shared.onFileRemove}
        onFileClick={editorProps.onFileClick}
        onAnswer={({ text, values }, { id }) => {
          record('answer', { id, text, values, files: files.map(({ name }) => name) })
          next()
        }}
        onSkip={({ id }) => {
          record('skip', id)
          next()
        }}>
        <PromptArea {...editorProps} files={[]} />
      </PromptRequestInput>
    )
  }
  return <PromptArea {...editorProps} />
}

function SecondEditor() {
  const { bind } = usePromptAreaState()
  return <PromptArea {...bind} triggers={triggers} aria-label="Second" />
}

const centered: React.CSSProperties = {
  position: 'fixed',
  top: '50%',
  left: '50%',
  width: 400,
  transform: 'translate(-50%, -50%)',
}

function Surroundings({ children }: { children: React.ReactNode }) {
  const frame = <div id="frame">{children}</div>
  switch (config.around) {
    case 'dialog':
      return <div style={centered}>{frame}</div>
    case 'clipping-dialog':
      return <div style={{ ...centered, overflow: 'hidden' }}>{frame}</div>
    case 'scroller':
      return (
        <div data-testid="scroller" style={{ height: 320, overflow: 'auto' }}>
          <div style={{ height: 120 }} />
          {frame}
          <div style={{ height: 900 }} />
        </div>
      )
    case 'page-bottom':
      return <div style={{ position: 'fixed', bottom: 8, left: 8, width: 400 }}>{frame}</div>
    case 'scaled':
      return <div style={{ transform: 'scale(0.7)', transformOrigin: '0 0' }}>{frame}</div>
    default:
      return frame
  }
}

function App() {
  if (config.component === 'layout') {
    return (
      <div style={{ height: 500 }}>
        <h1>Test page</h1>
        <Composer />
      </div>
    )
  }
  return (
    <>
      <h1>Test page</h1>
      <Surroundings>
        {config.component === 'assistant' ? (
          <Assistant config={config} record={record} log={log} triggers={triggers} />
        ) : (
          <Composer />
        )}
      </Surroundings>
      {config.second && <SecondEditor />}
      <p>Text below</p>
      <label>
        Other field <input />
      </label>
    </>
  )
}

const root = createRoot(document.getElementById('root')!)
root.render(
  config.strict ? (
    <StrictMode>
      <App />
    </StrictMode>
  ) : (
    <App />
  ),
)
