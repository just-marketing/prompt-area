import type {
  FileLimits,
  InputRequest,
  PromptAreaHandle,
  PromptAreaProps,
  QuestionOption,
  Segment,
} from 'prompt-area'

/** What a test can ask the page for. Travels as JSON in the URL hash. */
export type HarnessConfig = {
  /** Which component to show. Defaults to `PromptArea`. */
  component?: 'full' | 'core' | 'compact' | 'layout' | 'assistant'
  /** What the assistant around the editor does. Only for `assistant`. */
  assistant?: AssistantConfig
  /** What the component sits in. */
  around?: 'dialog' | 'clipping-dialog' | 'scroller' | 'page-bottom' | 'scaled'
  /** Show a second editor below, labelled "Second". */
  second?: boolean
  /** Initial content. */
  value?: Segment[]
  /** Remember submitted prompts for the arrow keys. */
  history?: boolean
  /** Take dropped and pasted files, and show them. */
  takesFiles?: boolean
  /** Wrap the editor, so that `harness.ask` shows a request in its place. */
  takesRequests?: boolean
  /** Render in React's strict mode. */
  strict?: boolean
  /** Extra props that survive JSON, so no callbacks. */
  props?: Partial<
    Pick<
      PromptAreaProps,
      | 'placeholder'
      | 'disabled'
      | 'markdown'
      | 'markdownHeadings'
      | 'normalizeBullets'
      | 'minHeight'
      | 'maxHeight'
      | 'maxLength'
      | 'autoFocus'
      | 'autoGrow'
      | 'submitOnEnter'
      | 'className'
      | 'images'
      | 'files'
      | 'dropLabel'
      | 'aria-label'
    >
  >
}

export type AssistantConfig = {
  /** Start while an answer is being written, so messages wait in the queue. */
  busy?: boolean
  /** Keep the unsent prompt under this key. */
  draftKey?: string
  /** Ask this question above the editor. */
  question?: { text: string; options: QuestionOption[]; canSkip?: boolean }
  /** Ask for these, one after the other. */
  requests?: InputRequest[]
  /** Turn pasted text longer than this into a file. */
  longPaste?: number
  /** Limits for added files. */
  limits?: FileLimits
}

/** What a test can do to the assistant that a person can't. */
export type AssistantControls = {
  setBusy: (busy: boolean) => void
  setDraftKey: (key: string) => void
  setTemplate: (template: string) => void
  /** Makes the dictation hear words: the final ones, then those that may change. */
  hear: (final: string, interim?: string) => void
  /** Reads a file that was added. */
  readFile: (index: number) => Promise<string>
}

/** `window.harness`: how a test looks inside the page. */
export type Harness = {
  reactVersion: string
  value: Segment[]
  text: string
  /** Callbacks the component made, oldest first. */
  log: [name: string, detail?: unknown][]
  handle: PromptAreaHandle | null
  setValue: (value: Segment[]) => void
  /** Shows these requests one after another. */
  ask: (requests: InputRequest[]) => void
  setProps: (props: HarnessConfig['props']) => void
  assistant?: AssistantControls
}

declare global {
  interface Window {
    harness: Harness
  }
}
