# Prompt Area

A production-grade `contentEditable` rich text input. Install it **two ways from the same source**: an [npm package](https://www.npmjs.com/package/prompt-area) (`pnpm add prompt-area` or `npm install prompt-area`) or a [shadcn registry](https://ui.shadcn.com/docs/registry) component you copy into your repo. Dependency-light either way.

**New in 0.9:** saved drafts, a message queue, prompts with blanks, requests from the AI, dictation, and upload progress. Each is off until you use it. [Read what's new](https://prompt-area.com/blog/prompt-area-0-9) or the [changelog](packages/prompt-area/CHANGELOG.md).

**Try it live:** [run the example in your browser](https://prompt-area.com/docs/try-it-live) — a full Vite + React app, no setup ([source](examples/basic)).

![Prompt Area](public/opengraph-image.png)

<a href="https://www.producthunt.com/products/prompt-area?utm_source=badge-featured&utm_medium=badge" target="_blank">
  <img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1190356&theme=light" alt="Prompt Area — a production-grade rich text input for AI chat interfaces | Product Hunt" width="250" height="54" />
</a>

## Why Prompt Area?

Most rich text editors are full document editors shoehorned into chat inputs. Prompt Area is purpose-built for **prompt-style inputs** — think ChatGPT, Linear, Slack composer boxes — where you need mentions, slash commands, markdown, and chips without pulling in a heavyweight editor framework.

- **Zero extra dependencies** — no ProseMirror, Slate, or Lexical; just React + your stack
- **Two distribution models** — `npm install` for a versioned package, or shadcn to own the source
- **Tiny surface area** — one component, one hook, done

## Install

### npm package

```bash
pnpm add prompt-area
# or: npm install prompt-area  ·  yarn add prompt-area  ·  bun add prompt-area
```

```tsx
'use client'
import { PromptArea } from 'prompt-area'
import 'prompt-area/styles.css'
```

The package ships a prebuilt, self-contained `styles.css` (no Tailwind required) plus an optional `prompt-area/tailwind.css` preset for token-level theming. It needs only React. See [`packages/prompt-area/README.md`](packages/prompt-area/README.md) for the full guide.

The full editor is 20.6 kB of JavaScript (brotli, without React). To download less, build one from only the features you use with `createPromptArea` from `prompt-area/core`, starting at 12.6 kB. See [Only the features you use](packages/prompt-area/README.md#only-the-features-you-use).

### shadcn registry

Prefer to own the source? Copy it into your project:

```bash
pnpm dlx shadcn@latest add https://prompt-area.com/r/prompt-area.json
# or: npx shadcn@latest add https://prompt-area.com/r/prompt-area.json
```

### Install with AI coding agents

Copy this prompt and give it to your AI coding agent (Claude Code, Codex, Cursor, etc.). It reads the [machine-readable docs](https://prompt-area.com/llms-full.txt), installs Prompt Area (npm by default, or the shadcn registry if you ask for it), and wires it into your app — replacing any existing chat input or scaffolding a new one:

```text
Install Prompt Area — a production-grade React chat/prompt input (@mentions, /commands, #tags, inline markdown and code, file drop and paste, prompt history, drafts, message queue, dictation) — into this project. Do the full integration yourself; don't just print instructions.

1. Read the docs first. Fetch https://prompt-area.com/llms-full.txt and read it in full. It is the source of truth for the API, props, triggers, helpers, and required CSS — use it, don't guess.

2. Detect the project's package manager from its lockfile (npm, yarn, pnpm, or bun) and use it for every install and CLI command below. If prompt-area is already installed, update it to the latest version first.

3. Choose how to install, and default to the npm package:
   - npm package (default): add prompt-area@latest with the detected package manager, then import { PromptArea } from 'prompt-area' and import 'prompt-area/styles.css' once at the app root. No Tailwind required. If download size matters, build the editor with createPromptArea from 'prompt-area/core' and only the features you use.
   - shadcn: only if this project already uses shadcn/ui (a components.json exists) AND I explicitly ask for it — run shadcn@latest add https://prompt-area.com/r/prompt-area.json with the detected package manager's runner (npx, pnpm dlx, yarn dlx, or bunx), then add the .prompt-area-* component classes from the docs to globals.css.
   If it is ambiguous, ask me which I want together with the question in step 4; otherwise use the npm package.

4. Ask me which features I want before you write any code. Look at the app first, then send me one short message: the features you suggest and why each fits this app, then the others in one line each. Wait for my answer, and add only what I pick. If nobody can answer, add none of them and list your suggestions at the end instead. Features the current input already has don't need a question: keep them.
   - Suggestions: @mentions, /commands, or #tags with a list to pick from.
   - Files: drop, paste, or attach files and images, with limits and upload progress. Long pastes can become a file.
   - Prompt history: the up arrow in an empty input brings back earlier prompts.
   - Drafts: an unsent prompt survives a reload.
   - Stop button and message queue: people can stop an answer, or send the next message while the AI is still answering.
   - Blanks: prompt templates with {{blanks}} to fill in.
   - Requests from the AI: the AI asks for text, a choice, or files in place of the input.
   - Dictation: voice input.
   - Markdown: formatting and code are styled while typing.

5. Wire it into the app. If a chat/prompt composer (or a <textarea> used as one) already exists, replace it with PromptArea, keeping the existing submit, placeholder, and send/attach controls. If there is no composer yet, scaffold a minimal working one from the Quick Start — controlled state via usePromptAreaState and an onSubmit that sends the plain text.

6. Add the features I picked and the ones the input already had, and leave out the rest:
   - Suggestions: connect the triggers to real project data (if there is none yet, leave a clearly marked stub). When one trigger lists several kinds of things, such as people and files, give each suggestion a group.
   - Files: connect onFilesAdd to the app's uploads, and show the attached files with the files, images, onFileRemove, and onImageRemove props. Apply the app's type, size, and count limits with checkFiles, show each upload's progress and error with uploadStatus={UploadStatus}, and turn long pastes into a file with pasteLongTextAsFile.
   - Prompt history: add usePromptHistory.
   - Drafts: add usePromptDraft with a key per chat.
   - Stop button and message queue: use SendButton (in CompactPromptArea, pass it as submitButton), and usePromptQueue with PromptQueue.
   - Blanks: add usePromptBlanks.
   - Requests from the AI: add PromptRequestInput.
   - Dictation: add usePromptDictation with DictationControls.
   - Markdown: it is on by default, so pass markdown={false} if it isn't one of them.

7. Verify your work. Make sure the project typechecks and builds, fix any import or CSS wiring, then show me the final component, the features you added, and how to run it.
```

<details>
<summary>Add the required CSS classes to your <code>globals.css</code> after <code>@layer base</code></summary>

```css
@layer components {
  .prompt-area-chip {
    display: inline-flex;
    align-items: center;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    user-select: none;
    vertical-align: baseline;
    margin: 0 1px;
    background-color: var(--secondary);
    color: var(--foreground);
  }
  .prompt-area-md-marker {
    font-size: 0;
    display: inline;
  }
  .prompt-area-chip--inline {
    padding: 0;
    border-radius: 0;
    margin: 0;
    font-weight: 700;
  }
  /* A blank of usePromptBlanks: a field with hidden braces around its name. */
  .prompt-area-blank {
    border-radius: 4px;
    background-color: var(--muted);
    color: var(--muted-foreground);
    box-decoration-break: clone;
    padding: 1px 0;
  }
  .prompt-area-blank-brace {
    font-size: 0.6em;
    opacity: 0;
  }
  /* The active one is selected, so that typing replaces it, but looks like an empty input. */
  .prompt-area-blank[data-active] {
    box-shadow: 0 0 0 1px var(--muted-foreground);
  }
  /* Browsers without color-mix keep the plain colors above. */
  @supports (color: color-mix(in lab, red, red)) {
    .prompt-area-blank {
      background-color: color-mix(in srgb, var(--foreground) 8%, transparent);
      color: color-mix(in srgb, var(--foreground) 65%, transparent);
    }
    .prompt-area-blank[data-active] {
      box-shadow: 0 0 0 1px color-mix(in srgb, var(--foreground) 50%, transparent);
    }
  }
  .prompt-area-blank[data-active] ::selection {
    background-color: transparent;
    color: inherit;
  }
  .prompt-area-blank[data-active] .prompt-area-blank-name::before {
    content: '';
    margin-inline: -2px 1px;
    border-inline-start: 1px solid var(--foreground);
    animation: prompt-area-blink 1s step-end infinite;
  }
  @keyframes prompt-area-blink {
    50% {
      opacity: 0;
    }
  }
  ::highlight(prompt-area-interim) {
    color: var(--muted-foreground);
  }
}
```

</details>

## Quick Start

```tsx
'use client'

import { useState } from 'react'
import { PromptArea } from '@/components/prompt-area'
import type { Segment, TriggerConfig } from '@/components/types'

const triggers: TriggerConfig[] = [
  {
    char: '@',
    position: 'any',
    mode: 'dropdown',
    onSearch: (query) =>
      [
        { value: 'alice', label: 'Alice' },
        { value: 'bob', label: 'Bob' },
      ].filter((u) => u.label.toLowerCase().includes(query.toLowerCase())),
  },
]

export function Chat() {
  const [segments, setSegments] = useState<Segment[]>([])

  return (
    <PromptArea
      value={segments}
      onChange={setSegments}
      triggers={triggers}
      placeholder="Type @ to mention someone..."
      onSubmit={(segs) => {
        console.log('Submitted:', segs)
        setSegments([])
      }}
    />
  )
}
```

## Comparison

How Prompt Area stacks up against popular alternatives:

> **Legend:** :white_check_mark: Full support :large_orange_diamond: Partial :x: None

| Feature                      |      Prompt Area      |     react-mentions     |         Tiptap         |        Lexical         |        Plate.js        |       BlockNote        |       BlockSuite       | react-textarea-autosize |
| ---------------------------- | :-------------------: | :--------------------: | :--------------------: | :--------------------: | :--------------------: | :--------------------: | :--------------------: | :---------------------: |
| @Mentions / Tagging          |  :white_check_mark:   |   :white_check_mark:   | :large_orange_diamond: | :large_orange_diamond: |   :white_check_mark:   | :large_orange_diamond: |   :white_check_mark:   |           :x:           |
| Slash Commands               |  :white_check_mark:   |          :x:           |   :white_check_mark:   |          :x:           |   :white_check_mark:   |   :white_check_mark:   |   :white_check_mark:   |           :x:           |
| Auto-grow on Focus           |  :white_check_mark:   |          :x:           |          :x:           |          :x:           |          :x:           |          :x:           |          :x:           |   :white_check_mark:    |
| Inline Markdown              |  :white_check_mark:   |          :x:           |   :white_check_mark:   |   :white_check_mark:   |   :white_check_mark:   | :large_orange_diamond: |   :white_check_mark:   |           :x:           |
| Undo / Redo                  |  :white_check_mark:   |          :x:           |   :white_check_mark:   |   :white_check_mark:   |   :white_check_mark:   |   :white_check_mark:   |   :white_check_mark:   |           :x:           |
| File & Image Attachments     |  :white_check_mark:   |          :x:           | :large_orange_diamond: |          :x:           | :large_orange_diamond: |   :white_check_mark:   |   :white_check_mark:   |           :x:           |
| Dark Mode                    |  :white_check_mark:   |          :x:           |          :x:           |          :x:           |   :white_check_mark:   |   :white_check_mark:   | :large_orange_diamond: |           :x:           |
| Accessibility (ARIA)         |  :white_check_mark:   | :large_orange_diamond: | :large_orange_diamond: |   :white_check_mark:   |   :white_check_mark:   | :large_orange_diamond: | :large_orange_diamond: |   :white_check_mark:    |
| IME Support (CJK)            |  :white_check_mark:   | :large_orange_diamond: |   :white_check_mark:   |   :white_check_mark:   | :large_orange_diamond: | :large_orange_diamond: | :large_orange_diamond: |   :white_check_mark:    |
| Copy/Paste Chip Preservation |  :white_check_mark:   |          :x:           | :large_orange_diamond: | :large_orange_diamond: | :large_orange_diamond: |   :white_check_mark:   |   :white_check_mark:   |           :x:           |
| Action Bar / Toolbar         |  :white_check_mark:   |          :x:           | :large_orange_diamond: |          :x:           |   :white_check_mark:   |   :white_check_mark:   |   :white_check_mark:   |           :x:           |
| Zero-config State Hook       |  :white_check_mark:   |          :x:           |          :x:           |          :x:           |          :x:           |   :white_check_mark:   |          :x:           |           :x:           |
| Bundle Approach              | npm + shadcn registry |      npm package       |      npm package       |      npm package       |      npm package       |      npm package       |      npm package       |       npm package       |
| Extra Dependencies           |         **0**         |           0            |           3+           |           2+           |           5+           |           5+           |           5+           |            0            |

## Features

- **Trigger-based chips** — Type `@`, `/`, `#` (or any character) to activate dropdowns or callbacks
- **Immutable chip pills** — Resolved mentions, commands, and tags render as non-editable chips
- **Inline markdown** — Live preview of `**bold**`, `*italic*`, `***bold-italic***`, `` `code` `` and fenced code blocks
- **URL detection** — Auto-links URLs with Cmd/Ctrl+Click to open
- **List auto-formatting** — Type `- ` or `* ` to start bullet lists with Tab/Shift+Tab indentation
- **Grouped suggestions** — List suggestions under headings, such as People and Files under one `@`
- **Prompt recall** — `usePromptHistory()` brings back earlier prompts with the up arrow
- **Saved drafts** — `usePromptDraft()` keeps an unsent prompt across reloads
- **Long pastes as files** — `pasteLongTextAsFile()` attaches a long pasted text instead of filling the input
- **Message queue** — `usePromptQueue()` lines up messages sent while the AI answers, with a stop button
- **Prompts with blanks** — `usePromptBlanks()` turns `{{name}}` into blanks to fill in, with Tab to the next
- **Questions from the AI** — `<PromptQuestion>` offers answers above the input, picked with a number key
- **Requests for input** — `<PromptRequestInput>` lets the AI ask for text, links, choices, images, videos and other files
- **Dictation** — `usePromptDictation()` types what the person says at the caret
- **Undo/redo** — Full history with debounced snapshots
- **Copy/paste** — Keeps chips and their data between Prompt Areas on the same page, pastes as plain text elsewhere, and auto-resolves triggers in pasted text
- **IME support** — Proper composition handling for CJK input
- **Auto-grow** — Expands on focus, shrinks on blur
- **File & image attachments** — Drop, paste or attach files and screenshots, with thumbnails, upload progress, errors, size and type limits, and remove buttons
- **Rotating placeholders** — Pass a `string[]` placeholder to animate between texts
- **Keyboard shortcuts** — Bold, italic, submit, dismiss, and more
- **Imperative API** — `focus()`, `insertChip()`, `setText()`, `getSelection()`, `clear()`, and more
- **DX helpers** — `usePromptAreaState()` hook, trigger presets, and segment helpers

## API Reference

### `PromptAreaProps`

| Prop               | Type                                                 | Default                  | Description                                                                                                                                                                               |
| ------------------ | ---------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`            | `Segment[]`                                          | required                 | Controlled segment array                                                                                                                                                                  |
| `onChange`         | `(segments: Segment[]) => void`                      | required                 | Called on content changes                                                                                                                                                                 |
| `triggers`         | `TriggerConfig[]`                                    | `[]`                     | Trigger character configurations                                                                                                                                                          |
| `placeholder`      | `string \| string[]`                                 | —                        | Placeholder text when empty; an array animates between items                                                                                                                              |
| `className`        | `string`                                             | —                        | CSS class for the container                                                                                                                                                               |
| `disabled`         | `boolean`                                            | `false`                  | Disable the input                                                                                                                                                                         |
| `markdown`         | `boolean`                                            | —                        | Enable inline markdown rendering                                                                                                                                                          |
| `markdownHeadings` | `boolean`                                            | `false`                  | With `markdown`, show `# ` to `###### ` headings at heading size                                                                                                                          |
| `normalizeBullets` | `boolean`                                            | `true`                   | With `markdown`, turn typed and pasted `- ` list markers into `•` in the value                                                                                                            |
| `onSubmit`         | `(segments: Segment[]) => void`                      | —                        | Called on Enter (without Shift)                                                                                                                                                           |
| `onEscape`         | `() => void`                                         | —                        | Called on Escape                                                                                                                                                                          |
| `onKeyDown`        | `(e: React.KeyboardEvent<HTMLDivElement>) => void`   | —                        | A key was pressed, before the input handles it. Call preventDefault() to handle the key yourself.                                                                                         |
| `onBlur`           | `(e: React.FocusEvent<HTMLDivElement>) => void`      | —                        | The input lost focus. Check relatedTarget to see where focus went.                                                                                                                        |
| `onRawPaste`       | `(e: React.ClipboardEvent<HTMLDivElement>) => void`  | —                        | A paste is starting, before the clipboard is read. Call preventDefault() to handle the paste yourself.                                                                                    |
| `onChipClick`      | `(chip: ChipSegment) => void`                        | —                        | Called when a chip is clicked                                                                                                                                                             |
| `onChipAdd`        | `(chip: ChipSegment) => void`                        | —                        | Called when a chip is added                                                                                                                                                               |
| `onChipDelete`     | `(chip: ChipSegment) => void`                        | —                        | Called when a chip is deleted                                                                                                                                                             |
| `onLinkClick`      | `(url: string) => void`                              | —                        | Called on Cmd/Ctrl+Click on a URL                                                                                                                                                         |
| `onPaste`          | `(data) => void`                                     | —                        | Called after paste with segments and source                                                                                                                                               |
| `onUndo`           | `(segments: Segment[]) => void`                      | —                        | Called after undo                                                                                                                                                                         |
| `onRedo`           | `(segments: Segment[]) => void`                      | —                        | Called after redo                                                                                                                                                                         |
| `minHeight`        | `number`                                             | `80`                     | Minimum height in pixels                                                                                                                                                                  |
| `maxHeight`        | `number`                                             | —                        | Maximum height in pixels                                                                                                                                                                  |
| `autoFocus`        | `boolean`                                            | `false`                  | Auto-focus on mount                                                                                                                                                                       |
| `autoGrow`         | `boolean`                                            | `false`                  | Expand on focus, shrink on blur                                                                                                                                                           |
| `maxLength`        | `number`                                             | —                        | Maximum number of characters when typing. Longer text is cut back, except chips, which count as trigger plus display text. Suggestions, paste, setText() and appendText() are not capped. |
| `submitOnEnter`    | `boolean`                                            | —                        | Whether Enter (without Shift) submits. When unset, Enter submits, except on touch devices, where it adds a line. Set true to submit everywhere, or false to always add a line.            |
| `spellCheck`       | `boolean`                                            | —                        | Turn the browser spell check on or off.                                                                                                                                                   |
| `aria-label`       | `string`                                             | `'Text input'`           | Accessible label                                                                                                                                                                          |
| `aria-describedby` | `string`                                             | —                        | Id of the element that describes the input.                                                                                                                                               |
| `data-test-id`     | `string`                                             | —                        | Test ID for e2e testing                                                                                                                                                                   |
| `images`           | `PromptAreaImage[]`                                  | —                        | Image attachments to display                                                                                                                                                              |
| `imagePosition`    | `'above' \| 'below'`                                 | `'above'`                | Image strip placement relative to the text                                                                                                                                                |
| `onImagePaste`     | `(file: File) => void`                               | —                        | Called when an image is pasted                                                                                                                                                            |
| `onFilesAdd`       | `(files: File[], source: 'drop' \| 'paste') => void` | —                        | Called with every dropped or pasted file, images included (replaces `onImagePaste`)                                                                                                       |
| `uploadStatus`     | `ComponentType<UploadStatusProps>`                   | —                        | Pass `UploadStatus` to show the `progress` and `error` of files and images                                                                                                                |
| `dropLabel`        | `string`                                             | `'Drop files to attach'` | Text shown while files are dragged over the prompt area                                                                                                                                   |
| `onImageRemove`    | `(image: PromptAreaImage) => void`                   | —                        | Called when an image's remove button is clicked                                                                                                                                           |
| `onImageClick`     | `(image: PromptAreaImage) => void`                   | —                        | Called when an image is clicked, also with the keyboard                                                                                                                                   |
| `files`            | `PromptAreaFile[]`                                   | —                        | File attachments to display                                                                                                                                                               |
| `filePosition`     | `'above' \| 'below'`                                 | `'above'`                | File strip placement relative to the text                                                                                                                                                 |
| `onFileRemove`     | `(file: PromptAreaFile) => void`                     | —                        | Called when a file's remove button is clicked                                                                                                                                             |
| `onFileClick`      | `(file: PromptAreaFile) => void`                     | —                        | Called when a file is clicked, also with the keyboard                                                                                                                                     |

### `PromptAreaHandle` (ref)

```tsx
const ref = useRef<PromptAreaHandle>(null)

<PromptArea ref={ref} ... />

ref.current.focus()                   // Focus the editor
ref.current.blur()                    // Blur the editor
ref.current.insertChip(chip)          // Insert a chip at cursor position
ref.current.getPlainText()            // Get plain text content
ref.current.clear()                   // Clear all content and undo history
ref.current.setText(text)             // Replace all content with plain text
ref.current.appendText(text)          // Add plain text at the end and keep the chips
ref.current.getCursorPosition()       // Caret position in plain-text characters, or null when there is none
ref.current.setCursorPosition(offset) // Move the caret to a plain-text position
ref.current.setCursorToEnd()          // Move the caret to the end
ref.current.getSelection()            // Selection as plain-text positions, or null when there is none
ref.current.setSelection(start, end)  // Select the text between two plain-text positions
```

### `TriggerConfig`

| Field                | Type                                                                         | Description                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `char`               | `string`                                                                     | Trigger character (e.g., `'@'`, `'/'`, `'#'`)                                                                              |
| `position`           | `'start' \| 'any'`                                                           | Where the trigger is valid                                                                                                 |
| `mode`               | `'dropdown' \| 'callback' \| 'launch'`                                       | Show a dropdown, call onActivate after the character is typed, or call it instead of typing the character (launch).        |
| `onSearch`           | `(query, { signal }) => TriggerSuggestion[] \| Promise<TriggerSuggestion[]>` | Fetch suggestions (dropdown mode); `signal` aborts superseded searches                                                     |
| `onSelect`           | `(suggestion) => string \| void`                                             | Customize chip display text                                                                                                |
| `onActivate`         | `(context) => void`                                                          | Handler for callback mode                                                                                                  |
| `resolveOnSpace`     | `boolean`                                                                    | Auto-resolve on space (e.g., `#tag`)                                                                                       |
| `reopenOnChipClick`  | `boolean`                                                                    | In dropdown mode, clicking a chip opens its suggestions again, and picking one replaces the chip. onChipClick still fires. |
| `chipStyle`          | `'pill' \| 'inline'`                                                         | Visual style for chips                                                                                                     |
| `chipClassName`      | `string`                                                                     | CSS class for chips                                                                                                        |
| `accessibilityLabel` | `string`                                                                     | ARIA label for the trigger                                                                                                 |
| `searchDebounceMs`   | `number`                                                                     | Debounce before `onSearch` (default `0`; first empty-query search is always immediate)                                     |
| `onSearchError`      | `(error: unknown) => void`                                                   | Called when `onSearch` rejects (non-abort errors)                                                                          |
| `emptyMessage`       | `string`                                                                     | Dropdown message for empty results (popover hides if unset)                                                                |

### `Segment`

```ts
type Segment = TextSegment | ChipSegment

type TextSegment = { type: 'text'; text: string }

type ChipSegment = {
  type: 'chip'
  trigger: string // e.g., '@'
  value: string // e.g., 'user-123'
  displayText: string // e.g., 'Alice'
  data?: unknown
  autoResolved?: boolean
}
```

## DX Helpers

`usePromptAreaState()` wires up the segment state, ref, and derived values, and trigger presets replace hand-written configs:

```tsx
import { PromptArea } from '@/components/prompt-area'
import { usePromptAreaState } from '@/components/use-prompt-area-state'
import { mentionTrigger, commandTrigger, hashtagTrigger } from '@/components/trigger-presets'
import { getChipsByTrigger } from '@/components/segment-helpers'

function ChatInput() {
  const { bind, plainText, isEmpty, chips, clear, focus } = usePromptAreaState()
  const mentions = getChipsByTrigger(bind.value, '@')

  return (
    <PromptArea
      {...bind}
      triggers={[
        mentionTrigger({ onSearch: searchUsers }),
        commandTrigger({ onSearch: searchCommands }),
        hashtagTrigger(),
      ]}
      onSubmit={() => {
        sendMessage(plainText, mentions)
        clear()
      }}
    />
  )
}
```

`useMarkdownMode()` toggles the input between its markdown and plain-text variants — spread its `markdown` boolean onto `<PromptArea>` and wire `toggle` to a button (the `a-large-small` / `ALargeSmall` icon is the conventional control). Switching is non-destructive: the text is kept, only its rendering changes.

```tsx
import { useMarkdownMode } from '@/components/use-markdown-mode'
import { ALargeSmall } from 'lucide-react'

const { bind } = usePromptAreaState()
const { markdown, mode, toggle } = useMarkdownMode()

<PromptArea {...bind} markdown={markdown} />
<button onClick={toggle} aria-pressed={markdown}>
  <ALargeSmall className="size-4" />
  {mode === 'markdown' ? 'Markdown' : 'Plain text'}
</button>
```

`usePromptHistory()` recalls earlier prompts with the arrow keys, as in a terminal. ArrowUp in an empty input brings back the last prompt, chips included, and typed text is never replaced:

```tsx
import { usePromptHistory } from '@/components/use-prompt-history'

const { bind, clear } = usePromptAreaState()
const history = usePromptHistory(bind)

<PromptArea
  {...bind}
  onKeyDown={history.onKeyDown}
  onSubmit={(segments) => {
    history.add(segments)
    clear()
  }}
/>
```

`usePromptDraft()` keeps an unsent prompt in `localStorage`, so that it survives a reload. Use one key per chat:

```tsx
import { usePromptDraft } from '@/components/use-prompt-draft'

usePromptDraft(bind, { key: `draft-${chatId}` })
```

`checkFiles()` applies type, size and count limits, and `pasteLongTextAsFile()` turns a long pasted text into a file:

```tsx
import { checkFiles } from '@/components/file-limits'
import { pasteLongTextAsFile } from '@/components/long-paste'
import { UploadStatus } from '@/components/upload-status'

const addFiles = (added: File[]) => {
  const limits = { accept: 'image/*,.pdf,.txt', maxSize: 10_000_000, maxFiles: 5 }
  const { accepted, rejected } = checkFiles(added, limits, files.length)
  upload(accepted)
}

;<PromptArea
  {...bind}
  files={files}
  onFilesAdd={addFiles}
  onRawPaste={pasteLongTextAsFile({ onFilesAdd: addFiles })}
  uploadStatus={UploadStatus} // shows the `progress` (0 to 1) and the `error` of a file
/>
```

`usePromptQueue()` lines up messages sent while the AI is still answering. `<PromptQueue>` shows how many wait and keeps the next one in view, and `<SendButton>` turns into a stop button:

```tsx
import { PromptQueue } from '@/components/prompt-queue'
import { SendButton } from '@/components/send-button'
import { usePromptQueue } from '@/components/use-prompt-queue'

const queue = usePromptQueue({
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
<SendButton busy={busy} empty={isEmpty} onSend={send} onStop={queue.stop} />
```

`usePromptBlanks()` fills in prompts with `{{blanks}}`. A blank works like an empty input: the active one has a caret, typing fills it in, and erasing the words brings it back. Tab goes to the next blank. Name a blank after what belongs there, such as `{{which page?}}`, and show a hint with `active`. Braces that the person types or pastes stay plain text:

```tsx
import { usePromptBlanks } from '@/components/use-prompt-blanks'

const blanks = usePromptBlanks(bind)

<button onClick={() => blanks.setTemplate('Write a {{tone}} email to {{name}}.')}>Email</button>
<PromptArea
  {...bind}
  onKeyDown={blanks.onKeyDown}
  onSubmit={(segments) => {
    if (!blanks.selectNext()) send(segments) // go to the next blank, or send
  }}
/>
{blanks.active && <p>Type to fill in {blanks.active}, Tab for the next</p>}
```

`usePromptQuestion()` and `<PromptQuestion>` show a question from the AI above the input, answered with a number key, the arrow keys and Enter, or the person's own words:

```tsx
import { PromptQuestion, usePromptQuestion } from '@/components/prompt-question'

const { onKeyDown, ...card } = usePromptQuestion(bind, {
  options: question?.options, // { value, label, description? }[]
  onAnswer: (option) => answer(option.value),
  onSkip: () => skip(), // optional: adds an X button, and Escape skips too
})

return (
  <>
    {question && <PromptQuestion {...card} question={question.text} />}
    <PromptArea {...bind} onKeyDown={onKeyDown} aria-describedby={question ? card.id : undefined} />
  </>
)
```

`<PromptRequestInput>` lets the AI ask for words, a link, a choice, images, videos, audio or other files, and accepts only what fits. Wrap the input in it: while the AI waits, the request takes the place of the input, which then comes back with what the person had typed:

```tsx
import { PromptRequestInput } from '@/components/prompt-request-input'

return (
  <PromptRequestInput
    request={request}
    files={answerFiles} // the attachments of the answer, not of the input
    onFilesAdd={addAnswerFiles}
    onFileRemove={removeAnswerFile}
    onFileClick={viewFile} // for example, to show it at full size
    onAnswer={({ text, values }) => reply(request.id, { text, values, files: answerFiles })}
    onSkip={() => reply(request.id, { skipped: true })}>
    <PromptArea {...bind} onSubmit={send} />
  </PromptRequestInput>
)
```

To keep the input in view, show the request above it with `usePromptRequest()` and `<PromptRequest>`. The person then answers with the input itself:

```tsx
import { PromptRequest, usePromptRequest } from '@/components/prompt-request'

// request: { id: 'call_1', type: 'image', question: 'Which photos should I use?', max: 4 } or null
const { card, area, submit, canSubmit } = usePromptRequest(bind, {
  request,
  attachments: files,
  onFilesAdd: addFiles, // gets only the files that fit
  onAnswer: ({ text, values }) => reply(request.id, { text, values, files }),
  onSkip: () => reply(request.id, { skipped: true }), // optional
})

return (
  <>
    {card && <PromptRequest {...card} />}
    <PromptArea {...bind} {...area} files={files} onSubmit={request ? submit : send} />
    <SendButton onSend={request ? submit : send} empty={request ? !canSubmit : isEmpty} />
  </>
)
```

A request is plain JSON, so the arguments of a tool call can be one. See [AI Chat](https://prompt-area.com/docs/examples/ai-chat) for a tool definition.

`usePromptDictation()` and `<DictationControls>` type what the person says at the caret:

```tsx
import { DictationControls } from '@/components/dictation-controls'
import { usePromptDictation } from '@/components/use-prompt-dictation'

const dictation = usePromptDictation(bind)

<PromptArea {...bind} />
<ActionBar right={<DictationControls dictation={dictation} />} />
```

It uses the browser's speech recognition, which some browsers don't have (the microphone is hidden there) and which may send the audio to the browser's vendor. Pass your own `engine` to use another service.

Also available: `callbackTrigger()` for callback-mode triggers, and segment helpers — `text()`, `chip()`, `isSegmentsEmpty()`, `hasChips()`, `getChips()`, `segmentsToPlainText()`, `plainTextToSegments()`. See [llms-full.txt](https://prompt-area.com/llms-full.txt) for the complete reference.

## Chip Customization

Style chips per-trigger using `chipClassName` and `chipStyle`:

```tsx
const triggers: TriggerConfig[] = [
  {
    char: '/',
    position: 'start',
    mode: 'dropdown',
    chipStyle: 'inline',
    chipClassName: 'text-violet-700 dark:text-violet-400',
    onSearch: searchCommands,
  },
  {
    char: '@',
    position: 'any',
    mode: 'dropdown',
    chipClassName: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
    onSearch: searchUsers,
  },
]
```

## Keyboard Shortcuts

| Shortcut              | Action                                                                  |
| --------------------- | ----------------------------------------------------------------------- |
| `Enter`               | Submit, or newline on touch (or continue list)                          |
| `Shift+Enter`         | Insert newline                                                          |
| `Escape`              | Dismiss dropdown / fire onEscape                                        |
| `Cmd/Ctrl+B`          | Toggle **bold**                                                         |
| `Cmd/Ctrl+I`          | Toggle _italic_                                                         |
| `Cmd/Ctrl+Z`          | Undo                                                                    |
| `Cmd/Ctrl+Shift+Z`    | Redo (also `Ctrl+Y`)                                                    |
| `Tab` / `Shift+Tab`   | Indent / outdent list item                                              |
| `ArrowUp/Down`        | Navigate dropdown suggestions                                           |
| `ArrowUp` when empty  | Recall earlier prompts (with `usePromptHistory`)                        |
| `Tab` / `Shift+Tab`   | Next / previous blank (with `usePromptBlanks`)                          |
| `Escape` when empty   | Skip the AI's question, if the app allows it (with `usePromptQuestion`) |
| `1` to `9` when empty | Answer the AI's question (with `usePromptQuestion`)                     |
| `Backspace` on chip   | Delete chip (or revert if auto-resolved)                                |

## Development

This is a pnpm workspace: the `prompt-area` npm package lives in `packages/prompt-area`, and the docs/demo site (the repo root) consumes it.

```bash
pnpm install            # Install dependencies (pnpm required)
pnpm dev                # Start the docs site (Next.js + Turbopack)
pnpm test               # Run tests (Vitest)
pnpm test:e2e           # Run the browser tests (Playwright)
pnpm lint               # Lint with ESLint
pnpm typecheck          # Type-check the docs site
pnpm build              # Production build of the docs site
pnpm registry:build     # Build shadcn registry JSON

pnpm package:build      # Build the npm package (ESM + .d.ts + CSS)
pnpm package:typecheck  # Type-check the package
pnpm package:check      # Validate package exports & types (publint + attw)
```

### Project Structure

```
packages/prompt-area/        # The npm package (single source of truth)
├── src/
│   ├── prompt-area/             # Core component
│   │   ├── prompt-area.tsx          # Main component + rendering
│   │   ├── types.ts                 # All type definitions
│   │   ├── prompt-area-engine.ts    # contentEditable engine
│   │   ├── prompt-area-list-ops.ts  # List auto-formatting operations
│   │   ├── use-prompt-area.ts        # State management hook
│   │   ├── use-prompt-area-events.ts # Event handlers
│   │   ├── use-prompt-area-state.ts  # Zero-config state hook
│   │   ├── use-trigger-search.ts     # Trigger/search logic
│   │   ├── trigger-popover.tsx       # Dropdown popover
│   │   ├── trigger-presets.ts        # Pre-built trigger configs
│   │   ├── dom-helpers.ts            # DOM utilities
│   │   ├── cursor-helpers.ts         # Cursor/selection utilities
│   │   ├── clipboard-helpers.ts      # Chip-preserving copy/paste
│   │   ├── segment-helpers.ts        # Segment manipulation
│   │   └── __tests__/                # Unit tests
│   ├── action-bar/             # Toolbar component
│   ├── status-bar/             # Status display component
│   ├── compact-prompt-area/    # Pill-shaped collapsible variant
│   ├── chat-prompt-layout/     # Chat UI layout component
│   ├── helpers/                # Server-safe re-exports
│   ├── styles/                 # Tokens, theme mappings, component CSS
│   └── index.ts                # Public barrel
├── tsup.config.ts              # Library build (ESM + .d.ts)
└── package.json                # exports map, peer deps

app/                            # Docs + demo site (Next.js)
├── page.tsx                    # Landing page
├── examples/                   # 20+ interactive demos
└── sections/                   # Landing page sections

registry.json                   # shadcn registry, built from packages/prompt-area/src
```

## Related Projects

- [Agency Skills](https://github.com/just-marketing/agency-skills) — A sibling open-source project by Juma: a library of Claude Code skills that give marketing agencies repeatable, deliverable-oriented workflows for audits, strategy, content, reporting, and operations.

## License

MIT
