import type { Metadata } from 'next'
import Link from 'next/link'
import { DocsLead, DocsP, DocsH2, PropTable } from '@/components/docs/docs-primitives'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
  title: 'PromptArea Props',
  description:
    'Full prop reference for the PromptArea component — value/onChange, triggers, placeholder, markdown, attachments, sizing, event callbacks, trigger options, and ref methods.',
  alternates: { canonical: `${SITE_URL}/docs/api/prompt-area` },
}

export default function PromptAreaApiPage() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">PromptArea Props</h1>
      <DocsLead>
        Complete reference for <code className="font-mono">PromptAreaProps</code>. The component is
        controlled — <code className="font-mono">value</code> and{' '}
        <code className="font-mono">onChange</code> are required (the{' '}
        <Link
          href="/docs/api/hooks"
          className="text-foreground font-medium underline underline-offset-4">
          state hook
        </Link>{' '}
        provides both via <code className="font-mono">bind</code>).
      </DocsLead>

      <DocsH2 id="core">Core</DocsH2>
      <PropTable
        rows={[
          { name: 'value', type: 'Segment[]', description: 'The document segments (controlled).' },
          {
            name: 'onChange',
            type: '(segments: Segment[]) => void',
            description: 'Called when the content changes.',
          },
          {
            name: 'triggers',
            type: 'TriggerConfig[]',
            description: 'Trigger configurations for @mentions, /commands, #tags, and callbacks.',
          },
          {
            name: 'placeholder',
            type: 'string | string[]',
            description: 'Placeholder text. Pass an array to animate between several.',
          },
          {
            name: 'markdown',
            type: 'boolean',
            description:
              'Render inline markdown (bold, italic, code, URLs, lists) and fenced code blocks. Also enables rich paste: content from Word, Slack, Notion, Google Docs, GitHub, or the web is converted to markdown source (preferring text/markdown, then text/html), and pasted list bullets normalize to •.',
          },
          {
            name: 'markdownHeadings',
            type: 'boolean',
            default: 'false',
            description:
              'When markdown is on, also render ATX headings ("# " through "###### ") at heading size, with the hashes hidden. Off by default: a comment box is prose, and turning a typed "## " into a display heading there would surprise rather than help. Turn it on for editors that hold a document. Retune the scale with the --prompt-area-heading-1…6 CSS variables.',
          },
          {
            name: 'normalizeBullets',
            type: 'boolean',
            default: 'true',
            description:
              'When markdown is on, rewrite list markers ("- ") to the "•" glyph in the value, for typed and pasted lists alike. Set false to keep "- " in the value (e.g. when the host renders the output as real markdown).',
          },
          {
            name: 'disabled',
            type: 'boolean',
            default: 'false',
            description:
              'Whether the input is disabled. Content cannot be edited, pasted into or cut; copying still works.',
          },
          {
            name: 'className',
            type: 'string',
            description: 'Additional CSS class for the container.',
          },
        ]}
      />

      <DocsH2 id="sizing">Sizing &amp; focus</DocsH2>
      <PropTable
        rows={[
          {
            name: 'minHeight',
            type: 'number',
            default: '80',
            description: 'Minimum height in pixels.',
          },
          { name: 'maxHeight', type: 'number', description: 'Maximum height in pixels.' },
          {
            name: 'maxLength',
            type: 'number',
            description:
              'Maximum number of characters when typing. Longer text is cut back to this length. Chips count as their trigger plus display text. Picked suggestions, pasted text, setText() and appendText() are not capped. While a chip is past the limit, nothing more can be typed.',
          },
          {
            name: 'autoGrow',
            type: 'boolean',
            default: 'false',
            description: 'Grow to fit content on focus, shrink on blur.',
          },
          { name: 'autoFocus', type: 'boolean', description: 'Auto-focus on mount.' },
          { name: "'aria-label'", type: 'string', description: 'Accessible label for the input.' },
          {
            name: "'aria-describedby'",
            type: 'string',
            description: 'Id of the element that describes the input.',
          },
          {
            name: 'spellCheck',
            type: 'boolean',
            description: 'Turn the browser spell check on or off.',
          },
          { name: "'data-test-id'", type: 'string', description: 'Test ID for end-to-end tests.' },
        ]}
      />

      <DocsH2 id="callbacks">Event callbacks</DocsH2>
      <PropTable
        rows={[
          {
            name: 'onSubmit',
            type: '(segments: Segment[]) => void',
            description: 'Enter pressed without Shift.',
          },
          {
            name: 'submitOnEnter',
            type: 'boolean',
            description:
              'Whether Enter (without Shift) submits. When unset, Enter submits, except on touch devices, where it adds a line. Set true to submit everywhere, or false to always add a line.',
          },
          {
            name: 'onKeyDown',
            type: '(e: React.KeyboardEvent<HTMLDivElement>) => void',
            description:
              'A key was pressed, before the input handles it. Call preventDefault() to handle the key yourself.',
          },
          {
            name: 'onBlur',
            type: '(e: React.FocusEvent<HTMLDivElement>) => void',
            description: 'The input lost focus. Check relatedTarget to see where focus went.',
          },
          { name: 'onEscape', type: '() => void', description: 'Escape pressed.' },
          {
            name: 'onChipClick',
            type: '(chip: ChipSegment) => void',
            description: 'A chip element was clicked.',
          },
          {
            name: 'onChipAdd',
            type: '(chip: ChipSegment) => void',
            description: 'A chip was added (selection, auto-resolve, paste, or insert).',
          },
          {
            name: 'onChipDelete',
            type: '(chip: ChipSegment) => void',
            description: 'A chip was deleted (backspace or forward delete).',
          },
          {
            name: 'onLinkClick',
            type: '(url: string) => void',
            description: 'A URL link was clicked.',
          },
          {
            name: 'onPaste',
            type: '(data: { segments; source }) => void',
            description:
              "Content pasted; source is 'internal' for chips copied on this page, otherwise 'external'.",
          },
          {
            name: 'onRawPaste',
            type: '(e: React.ClipboardEvent<HTMLDivElement>) => void',
            description:
              'A paste is starting, before the clipboard is read. Call preventDefault() to handle the paste yourself. pasteLongTextAsFile() returns a handler that attaches long texts as a file.',
          },
          {
            name: 'onUndo / onRedo',
            type: '(segments: Segment[]) => void',
            description: 'After an undo or redo, with the restored segments.',
          },
        ]}
      />

      <DocsH2 id="attachments">Attachments</DocsH2>
      <PropTable
        rows={[
          {
            name: 'images',
            type: 'PromptAreaImage[]',
            description:
              'Image attachments to display. Set progress (0 to 1) while it uploads, or error with a reason when it fails. uploadStatus shows both.',
          },
          {
            name: 'imagePosition',
            type: "'above' | 'below'",
            default: "'above'",
            description: 'Where the image strip renders.',
          },
          {
            name: 'onImagePaste',
            type: '(file: File) => void',
            description:
              'An image was pasted from the clipboard. Not called when onFilesAdd is set.',
          },
          {
            name: 'onFilesAdd',
            type: "(files: File[], source: 'drop' | 'paste') => void",
            description:
              'Files were dropped or pasted, images included. Setting it makes the prompt area a drop target. Nothing is filtered, so check type, size and count here, for example with checkFiles().',
          },
          {
            name: 'dropLabel',
            type: 'string',
            default: "'Drop files to attach'",
            description: 'Text shown over the prompt area while files are dragged over it.',
          },
          {
            name: 'files',
            type: 'PromptAreaFile[]',
            description:
              'File attachments to display. Set progress (0 to 1) while it uploads, or error with a reason when it fails. uploadStatus shows both.',
          },
          {
            name: 'uploadStatus',
            type: 'ComponentType<UploadStatusProps>',
            description:
              'Pass UploadStatus to show the progress and the error of files and images. Without it, neither is shown and your app does not download it.',
          },
          {
            name: 'filePosition',
            type: "'above' | 'below'",
            default: "'above'",
            description: 'Where the file strip renders.',
          },
          {
            name: 'onImageRemove / onFileRemove',
            type: '(item) => void',
            description: 'The remove button on an attachment was clicked.',
          },
          {
            name: 'onImageClick / onFileClick',
            type: '(item) => void',
            description: 'An attachment was clicked, or opened with the keyboard.',
          },
        ]}
      />

      <DocsH2 id="trigger-config">Trigger options</DocsH2>
      <DocsP>
        Each entry of <code className="font-mono">triggers</code> is a{' '}
        <code className="font-mono">TriggerConfig</code>. The{' '}
        <Link
          href="/docs/api/hooks"
          className="text-foreground font-medium underline underline-offset-4">
          trigger presets
        </Link>{' '}
        accept the same options.
      </DocsP>
      <PropTable
        rows={[
          {
            name: 'char',
            type: 'string',
            description: 'The trigger character, such as @, / or #.',
          },
          {
            name: 'position',
            type: "'start' | 'any'",
            description: 'Only at the start of a line, or after any space.',
          },
          {
            name: 'mode',
            type: "'dropdown' | 'callback' | 'launch'",
            description:
              'Show a dropdown, call onActivate after the character is typed, or call it instead of typing the character (launch).',
          },
          {
            name: 'onSearch',
            type: '(query, { signal }) => TriggerSuggestion[] | Promise<TriggerSuggestion[]>',
            description:
              'Return the suggestions for the typed text. The signal aborts when a newer search starts.',
          },
          {
            name: 'onSelect',
            type: '(suggestion) => string | void',
            description:
              'A suggestion was selected. Return the text to show in the chip, or nothing to use its label.',
          },
          {
            name: 'onActivate',
            type: '(context) => void',
            description: 'The trigger was activated, in callback and launch modes.',
          },
          {
            name: 'resolveOnSpace',
            type: 'boolean',
            description:
              'Turn the typed text into a chip when space is pressed. Backspace reverts it.',
          },
          {
            name: 'reopenOnChipClick',
            type: 'boolean',
            description:
              'In dropdown mode, clicking a chip opens its suggestions again, and picking one replaces the chip. onChipClick still fires.',
          },
          {
            name: 'chipStyle',
            type: "'pill' | 'inline'",
            default: "'pill'",
            description: 'Show chips as pills or as bold text.',
          },
          {
            name: 'chipClassName',
            type: 'string',
            description: 'CSS class for the chips of this trigger.',
          },
          {
            name: 'accessibilityLabel',
            type: 'string',
            description: 'Label for assistive technology, such as "mention".',
          },
          {
            name: 'searchDebounceMs',
            type: 'number',
            default: '0',
            description:
              'Wait this long before calling onSearch. The first search, with no text yet, is immediate.',
          },
          {
            name: 'onSearchError',
            type: '(error: unknown) => void',
            description: 'A search failed.',
          },
          {
            name: 'emptyMessage',
            type: 'string',
            description: 'Shown when there are no suggestions. Without it, the list hides.',
          },
        ]}
      />

      <DocsH2 id="handle">Imperative handle</DocsH2>
      <DocsP>
        Attach a ref to access <code className="font-mono">PromptAreaHandle</code>:
      </DocsP>
      <PropTable
        rows={[
          { name: 'focus()', type: '() => void', description: 'Focus the editable area.' },
          { name: 'blur()', type: '() => void', description: 'Blur the editable area.' },
          {
            name: 'insertChip()',
            type: "(chip: Omit<ChipSegment, 'type'>) => void",
            description: 'Insert a chip at the cursor.',
          },
          { name: 'getPlainText()', type: '() => string', description: 'Current plain text.' },
          { name: 'clear()', type: '() => void', description: 'Clear all content.' },
          {
            name: 'setText()',
            type: '(text: string) => void',
            description:
              'Replace all content with plain text. Chips are removed, the caret moves to the end, and undo works.',
          },
          {
            name: 'appendText()',
            type: '(text: string) => void',
            description:
              'Add plain text at the end and keep the chips. The caret moves to the end, and undo works.',
          },
          {
            name: 'replaceText()',
            type: '(start: number, end: number, text: string) => void',
            description:
              'Replace the text between two plain-text positions. A caret in the editor moves behind the new text, and undo works.',
          },
          {
            name: 'getElement()',
            type: '() => HTMLElement | null',
            description:
              'The editable element, to read or measure. Its content belongs to PromptArea, so do not change it.',
          },
          {
            name: 'getCursorPosition()',
            type: '() => number | null',
            description: 'Caret position in plain-text characters, or null when there is none.',
          },
          {
            name: 'setCursorPosition()',
            type: '(offset: number) => void',
            description: 'Move the caret to a plain-text position.',
          },
          {
            name: 'setCursorToEnd()',
            type: '() => void',
            description: 'Move the caret to the end.',
          },
          {
            name: 'getSelection()',
            type: '() => { start: number; end: number } | null',
            description: 'Selection as plain-text positions, or null when there is none.',
          },
          {
            name: 'setSelection()',
            type: '(start: number, end: number) => void',
            description: 'Select the text between two plain-text positions.',
          },
        ]}
      />
    </>
  )
}
