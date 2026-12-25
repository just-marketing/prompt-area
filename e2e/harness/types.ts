import type { InputRequest, PromptAreaHandle, PromptAreaProps, Segment } from 'prompt-area'

/** What a test can ask the page for. Travels as JSON in the URL hash. */
export type HarnessConfig = {
  /** Which component to show. Defaults to `PromptArea`. */
  component?: 'full' | 'core' | 'compact' | 'layout'
  /** What the component sits in. */
  around?: 'dialog' | 'clipping-dialog' | 'scroller' | 'page-bottom'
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
      | 'images'
      | 'files'
      | 'dropLabel'
    >
  >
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
}

declare global {
  interface Window {
    harness: Harness
  }
}
