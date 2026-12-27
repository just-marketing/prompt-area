# Changelog

All notable changes to the `prompt-area` package are documented here. This
project adheres to [Semantic Versioning](https://semver.org/).

## Unreleased

Everything under "Added" is off until your app uses it. An app that only upgrades keeps
working as before, and doesn't download the code of the new parts. `styles.css` is one
file for every app, so it includes their styles: it grows from 4.0 to 4.4 kB compressed.

### Added

- **Attach a long paste as a file.** Pass `pasteLongTextAsFile({ onFilesAdd })` to
  `onRawPaste`, and a pasted text over 10,000 characters becomes a text file instead
  of filling the input. `CompactPromptArea` now has `onRawPaste` too.
- **Upload progress and errors.** Files and images can have a `progress` from 0 to
  1, shown as a bar, and an `error`, shown in place of the file's details. Turn it on
  with `uploadStatus={UploadStatus}`.
- **File limits.** `checkFiles` splits the files from `onFilesAdd` by type, size and
  count, and says which limit a rejected file breaks.
- **Saved drafts.** The new `usePromptDraft` hook keeps an unsent prompt across
  reloads, chips included, with one draft per key.
- **Queue messages while the AI answers.** `usePromptQueue` lines up messages and
  sends them one at a time. `PromptQueue` shows how many wait and keeps the next one
  in view, and `SendButton` turns into a stop button. `CompactPromptArea` takes it as
  `submitButton`.
- **Prompts with blanks.** `usePromptBlanks` turns `{{name}}` in a prompt into a blank
  to fill in. It works like an empty input: the active blank has a caret, typing fills it
  in, erasing the words brings it back, and Tab goes to the next one. `active` is the name
  of that blank, for a hint next to the input.
- **Questions from the AI.** `usePromptQuestion` and `PromptQuestion` show a question
  above the input, answered with a number key, the arrow keys, a click or other text.
  With `onSkip`, people can close it with an X button or Escape.
- **Requests for input.** `usePromptRequest` and `PromptRequest` let the AI ask for words,
  a link, one or more choices, images, videos, audio or other files. The person answers in
  the input, and only what fits the request is accepted. `usePromptQuestion` takes `picked`
  for questions with several answers.
- **Requests in place of the input.** `PromptRequestInput` swaps the input for the AI's
  request, and brings it back with the text, caret and undo history once it is answered
  or skipped, with the X or Escape. This is the recommended way; `PromptRequest` shows it
  above the input.
- **Dictation.** `usePromptDictation` and `DictationControls` type speech at the caret,
  with the browser's speech recognition or your own `engine`.
- `CompactPromptArea` has `onKeyDown`, so `usePromptHistory` works with it.
- The ref has `replaceText()` and `getElement()`.

If you installed with shadcn, add the `prompt-area-blank` and `::highlight` rules
from the README to your `globals.css`.

### Changed

- **The package needs only React.** The `cn` package is no longer a peer dependency. An app
  that doesn't use `cn` itself downloads about 9 kB less JavaScript (compressed), and can
  uninstall it.
- A `className` on `PromptArea`, `CompactPromptArea`, `ActionBar`, `StatusBar` and
  `ChatPromptLayout` wins over the component's own styles in more cases: when `styles.css`
  is imported after your own CSS, and for utilities such as `ps-2` or `place-items-start`.
  When you pass two classes that set the same thing, such as `mt-2 mt-4`, your CSS now
  decides which one counts. The component no longer drops the first.

### Fixed

- Suggestions stay at the edge of the editor when their trigger is scrolled out of view.
  Before, the list moved on over the rest of the page.
- `focus()` on the ref puts the caret back where it was. Before, it went to the start
  after `blur()` in Safari, and after another field had the focus in every browser.
- In Safari, the up and down arrows reach a line that holds only chips.
- The description of the selected suggestion is easier to read.
- On a page with CSS `zoom`, the suggestions open at the trigger.
- With `maxLength`, typing no longer removes a chip that is past the limit, such as one just
  picked. The typed text is refused instead, and deleting works.
- When the browser's Edit menu offers Undo or Redo, it takes the same steps as Ctrl+Z, with
  chips, pastes and lists. Before, it knew only the typing and could scramble the text.
- Home goes to the start of a line that ends with a chip.
- In Firefox, Ctrl+Delete right after a new line deletes the word, not the line break.
- `CompactPromptArea` gives its `aria-label` to the text field, where screen readers use it.
- With `onImageClick` and `onFileClick`, attachments can be opened with the keyboard too,
  and on phones a tap in the middle of a thumbnail no longer removes it.

## 0.8.1

### Fixed

- **Refs work in React 18.** `focus()`, `clear()`, `insertChip()` and the other
  methods of the `PromptArea` ref did nothing in React 18, also through
  `usePromptAreaState`. The refs of the other components work there too.
- **Suggestions open next to the text in dialogs.** Inside a dialog that is
  centered with a CSS transform, the list could open far from the trigger or be
  cut off.
- Without Tailwind, the suggestion list has the theme's `--border` color, not a black
  or white outline.
- Suggestions stay at the trigger while the page or the editor scrolls.
- Undo and redo close the suggestions. Before, they could stay open for a trigger that
  was no longer there.
- **`#`, `@` and other triggers are plain text in code.** With `markdown` on, typing
  or pasting `#include` in a fenced code block no longer makes a chip or opens
  suggestions. Pasted `` `inline code` `` is left alone too.
- An `onSearch` that throws now shows its error and calls `onSearchError`, like one
  that rejects. Before, the list kept saying "Loading suggestions...".
- Deleting the only character on the last line no longer adds a second line break to
  the value.
- In Firefox, typing over the selected last line keeps it on its own line. Before, it
  joined the line above.
- With `autoGrow`, the editor refits its text when its width changes while you type,
  for example when a phone is turned.
- With `autoGrow`, the editor no longer stays open now and then after the focus leaves it
  right as it changes size.
- Without Tailwind, `CompactPromptArea` has the theme's `--border` color, not a black or
  white outline, and file cards and thumbnails have the same size as with Tailwind.
- A file that is loading shows a spinner in place of its icon. Before, a grey cover made
  its name hard to read.

### Changed

- Chips take the size of the text around them, so they match when `className` makes the
  text larger or smaller. Nothing changes at the default size.
- Chips with `chipStyle: 'inline'` show their background only while pointed at.
- The remove buttons of files and images are larger, easier to press, and no longer
  cover the end of a long file name.
- The buttons of `CompactPromptArea` are round, and the corners of images and of the
  suggestion list match the parts around them.

## 0.8.0

### Added

- **Drop and paste any file.** The new `onFilesAdd` prop of `PromptArea` and
  `CompactPromptArea` receives every dropped or pasted file, images included,
  and shows "Drop files to attach" over the prompt area while files are dragged
  over it (`dropLabel` changes the text). When it is set, `onImagePaste` is not
  called.
- **Grouped suggestions.** Give a `TriggerSuggestion` a `group` to list it under
  a heading, such as "People" and "Files" under one `@`.
- **Recall earlier prompts.** The new `usePromptHistory` hook brings back
  earlier prompts with the up arrow in an empty input, chips included.
- **Code looks like code while you type.** With `markdown` on, `` `code` `` and
  fenced code blocks are shown in a monospace font. Text in code stays as
  typed: no emphasis, links, headings, bullets or list renumbering. Lists after
  a code block that isn't closed yet are renumbered once it is.
- **Download only the features you use.** `createPromptArea` from the new
  `prompt-area/core` builds an editor with the features you pass from
  `prompt-area/features`, and is up to 39% smaller than the full one. Code that
  uses `import { PromptArea } from 'prompt-area'` keeps working as it is.

### Changed

- `parseInlineMarkdown` returns `` `code` `` as a new `code` token, without its
  backticks. Before, it was part of the plain text.
- **Copied chips are restored on the same page only.** Copying between Prompt
  Areas on one page keeps chips and their `data`. In another tab, after a
  reload or in another app they paste as plain text. The
  `text/prompt-area-segments` clipboard type now holds a reference, not JSON.
- Selections with chips that are dragged out, or copied from outside the editor,
  leave as plain text.
- A `disabled` editor ignores paste and editing keys, treats cut as copy, and no
  longer submits on Enter.
- Pasted HTML with nested tables, such as an email, keeps each piece of text
  once and turns layout tables into paragraphs. Nested lists and quotes are
  indented up to 32 levels, and Word lists up to 9.

### Fixed

- **Word files show the document icon** in the file strip, not the code icon.
- **Pasted text keeps its line breaks** when the caret is inside bold or italic
  text, a heading or a link.
- **Typed text stays in order in long prompts.** With `autoGrow` on, a line
  wrap could redraw the prompt with the previous value and put the next letters
  in the wrong place.
- Changing only a chip's `data` from outside now updates the editor. A chip
  passed back without its `data` now drops it.
- When a parent declines the "- " to "•" conversion, its value is now rendered
  as given.
- **Buttons look right without Tailwind.** With only `styles.css` imported, the
  browser's default button border, padding, background and font showed through:
  remove buttons on files and images were off-center ovals, and suggestions were
  hard to read in dark mode. This covers every button the components render.
- **Typing next to a chip works in every browser.** In Firefox, Home or End
  could put the caret inside a chip, where typing did nothing. In Firefox and
  Safari, the left and right arrow keys can now reach the place before a chip
  that starts the prompt and between two chips, and in Safari, End reaches the
  place after a chip.
- Deleting a chip keeps the caret where the chip was. Before, it could jump
  ahead into the text after it.
- Suggestions no longer open for a chip when the caret is right after it.
- Space no longer turns a `#tag` into a chip after a click elsewhere in the text.
- After pasting chips, undo or redo, the caret is after the text that changed.
- In a prompt that scrolls, an edit that redraws the text, such as pressing Enter
  over a selection, no longer scrolls when the caret is already in view, and
  otherwise scrolls only as far as needed to show it.
- Pasting a heading such as "## Title" no longer turns "##" into a chip when "#"
  is a trigger.
- Very long documents load and paste reliably.

### Performance

- Typing on a line with bold text, a link or a bullet now costs about the same
  as typing on a plain line. In a 2,500-line prompt it is about three times
  faster.
- With `autoGrow`, the editor no longer re-measures the whole prompt on every
  key once it reaches its maximum height.
- Pasted and cut content is drawn once instead of twice.
- `styles.css` no longer includes utility classes that the components don't use,
  such as `.container` and `.table`, which could also affect the rest of a page.
- `PromptArea` is now 19.4 kB of JavaScript (brotli, without React), 2.2 kB more
  than in 0.7.3 because of the new features. Built with `createPromptArea`, it
  starts at 11.9 kB.

## 0.7.3

### Fixed

- **Undo no longer skips structural edits.** Adding or removing a chip and
  changing a list (continuing it on Enter, removing its prefix, indenting or
  outdenting) are now separate undo steps. Before, one Ctrl+Z could jump past
  them, take the text typed before them too, and sometimes clear the draft.
- **Undo and redo shortcuts work on more keyboards.** Ctrl+Shift+Z now redoes
  in Chrome on Windows, Ctrl+Y redoes too, and both work on non-Latin layouts
  such as Cyrillic, Greek, Hebrew and Arabic. Ctrl+Alt+Z (AltGr+Z on Windows)
  no longer triggers undo.
- Ctrl+Z no longer appears to do nothing after typing that left the text
  unchanged.
- `onChange` no longer reports a value longer than `maxLength` while an IME
  composition is in progress.

## 0.7.2

### Fixed

- **Return adds a line on phones and tablets instead of sending the prompt.**
  `submitOnEnter` defaulted to `true` on every device. A touch keyboard has no
  usable Shift+Enter, so there was no way to type a line break. When
  `submitOnEnter` is not set, Enter now submits on a device whose primary
  pointer is fine (a mouse or a trackpad) and inserts a newline on a device
  whose primary pointer is coarse (`(pointer: coarse)`), where the send button
  submits. An explicit `submitOnEnter={true}` or `submitOnEnter={false}`
  behaves as before.

  If you render `PromptArea` with no send button, pass `submitOnEnter={true}`
  to keep Enter-to-submit on touch devices.

## 0.7.1

### Fixed

- **Editing a long prompt no longer slows down as the prompt grows.** Every
  keystroke walked the whole editor three times — once to read the segment
  model, once to measure the caret, and once more to put the caret back — so
  per-keystroke cost rose with the document and typing started to drag well
  before the prompt got unusual. The three walks are now one: the model scan
  resolves the caret offset in the same pass, and the caret is only re-placed
  when the decoration cycle actually moved the nodes it was anchored in (on a
  plain keystroke it leaves the caret exactly where the browser put it). The
  per-node checks on that pass also stopped reading `dataset` and
  `textContent`, which allocate, in favour of `hasAttribute` and
  `CharacterData.length`, which do not.

  Measured in Chromium on a production build, median handler time per key
  with the caret mid-document:

  | prompt size | typing       | Enter        | Backspace    |
  | ----------- | ------------ | ------------ | ------------ |
  | 5k chars    | 0.8 → 0.4 ms | 0.2 → 0.3 ms | 0.6 → 0.4 ms |
  | 50k chars   | 2.5 → 0.7 ms | 1.0 → 0.8 ms | 2.0 → 0.8 ms |
  | 200k chars  | 6.9 → 2.0 ms | 3.6 → 2.7 ms | 6.5 → 2.0 ms |

  Caret navigation (arrows, Home/End) was already off this path and is
  unchanged at ~0.1 ms. The remaining tail is not ours: a keystroke that
  merges two lines forces the engine to re-lay-out the whole contenteditable
  block, which costs ~12 ms at 200k characters both before and after this
  change.

- The ordered-list renumber gate no longer scans every line on every
  keystroke. `hasOrderedListRun` short-circuits on a cheap regex when the
  prompt has no numbered line at all, and once a prompt is renumbered, a
  keystroke on a plain (non-list) line is proven not to have changed the list
  structure and skips the per-line scan entirely. Editing a list line, undo,
  drag and drop, or an external value still run the full check.

## 0.7.0

### Changed

- **BREAKING: the `cn` package replaces `clsx` + `tailwind-merge` as the
  peer dependency.** The class-merging helper is now re-exported from
  [`cn`](https://www.npmjs.com/package/cn), shadcn's compiled, zero-dependency
  engine with the same API and full parity with `clsx` + `tailwind-merge`.
  prompt-area still bundles zero runtime dependencies; `cn` is a peer so it
  dedupes with the copy your project already ships. npm, pnpm and bun install
  it automatically; on yarn, or in setups that skip peers, run `pnpm add cn`.
  `clsx` and `tailwind-merge` are no longer required by prompt-area — keep
  them only if something else in your project still imports them
  (`npx shadcn@latest migrate cn` switches a shadcn project over).
- **BREAKING: Node 20+ is now required**, matching the `cn` package's engine
  range. Node 18 reached end of life in April 2025.

## 0.6.8

### Fixed

- **Enter no longer submits the prompt while an IME candidate is open.**
  Confirming a Japanese, Chinese or Korean candidate with Enter sent the
  prompt instead of committing the text, so the composition was lost and a
  half-finished message went out. Key handling is now skipped for the whole
  duration of a composition, including on legacy IMEs that report `keyCode`
  229 without setting `isComposing`.
- **An interrupted composition no longer disables the keyboard.** The
  composing flag was cleared only by `compositionend`, so a composition that
  never delivered one left the editor with no Enter, no undo/redo, no Escape
  and no chip-aware Backspace, and no way for the user to recover short of
  starting and finishing another composition. Blur now resets the flag: a
  blurred editor cannot still be composing.
- **A completed composition is a single undo step.** Committing a candidate
  could push two entries, one at `compositionend` and another opened by the
  input event carrying the commit, so undoing one composition took two Ctrl+Z
  presses. Both browser orderings of `compositionend` and the trailing input
  now fold into one entry.
- **`maxLength` is enforced when a composition completes.** An IME commit
  could carry the content past the cap. The committed value is now truncated
  the way typed input is. The `onChange` calls emitted DURING a composition
  are still uncapped, so a host forwarding them straight to a backend sees
  over-cap content until the composition ends.
- **The caret at the start of chip-leading content lands before the chip.**
  Not IME specific, and it affects every caret path in the package. When the
  editor's first child was atomic (a chip, or a `<br>` on an empty line),
  offset 0 resolved to the position AFTER it, so `setCursorAtOffset` and
  `setSelectionAtOffsets` both placed the caret one position too far. Typing
  at the start of `@alice hello` produced `@aliceX hello` rather than
  `X@alice hello`, and a caret parked at offset 0 jumped past the chip on any
  controlled value update.

### Changed

- **`onChange` no longer fires for input events that leave the content
  unchanged.** The prop is documented as "called when the content changes",
  but every input event notified, including the duplicate echo a browser emits
  after a composition. Hosts that counted keystrokes, drove a "user is typing"
  indicator, or set a dirty flag from `onChange` will see fewer calls. Calls
  emitted during a composition are unaffected and still fire on every event.
- **Key handling is fully suspended during a composition.** Trigger dropdown
  navigation (arrows, Tab), Escape, undo/redo and the markdown shortcuts still
  ran mid-composition; they now wait for the commit, as Enter, Backspace and
  Delete already did.

## 0.6.7

### Fixed

- **The caret lands at the end of a pasted document.** Pasting several pages
  from Word or Google Docs left the cursor partway up the document — on an
  11k-character contract, 1679 characters short of the end, roughly 85% in.
  The paste itself collapsed the caret correctly; the re-render that follows
  it (the pass that decorates the pasted text) preserved the caret as a
  child-node INDEX, and decoration replaces one text node with a
  text/`<span>`/text run, so the editor ends up holding more direct children
  than when the index was captured and the restore lands proportionally
  short. The drift scaled with the document, because a word-processor paste
  turns every bold heading into `**…**`. The caret is now preserved as a
  plain-text offset, which survives decoration.
- **A pasted ordered list keeps the numbering its author wrote.** Ordered-list
  renumbering restarted every run at 1 — right for typing, where Tab-indenting
  restarts a sublist, but wrong for a paste, whose numbering was authored
  somewhere else. A contract's section 7 arrived as 1, and every section
  resuming after a paragraph of prose dropped back to 1 again. A pasted run
  now continues from its own first number; contiguity is still rebuilt, so a
  stale `7. 7. 7.` lands `7. 8. 9.` Typing is unchanged.
- **Sublists emitted as a sibling of their parent item are no longer dropped.**
  Word, Outlook and Apple Notes put a nested list NEXT TO the `<li>` it belongs
  to rather than inside it. The HTML→markdown converter skipped every child
  that was not an `<li>`, so every nested item vanished from such a paste —
  silent content loss. Both shapes are handled now, and a sibling sublist does
  not advance the parent list's counter.

### Changed

- **A pasted Word list keeps the numbers Word rendered.** A list fragment
  whose markers read `3.` `4.` now pastes as `3. 4.` rather than being
  normalized to `1. 2.` (the behaviour 0.6.5 shipped). The numbers a word
  processor renders are the author's, and rewriting them is what corrupted
  real documents.

## 0.6.6

### Fixed

- **Typing stays fast when the editor holds pages of text.** Every keystroke
  used to do work proportional to the whole document: the caret offset was
  measured by deep-cloning everything before it (`Range.cloneContents`, two to
  three times per keystroke), the DOM was read and serialized to plain text up
  to four separate times, all decorations (bold/italic, URLs, bullets,
  indents, headings) were stripped and rebuilt across every line, autoGrow
  forced two full layout reflows, and a fresh empty suggestions array forced a
  React re-render even when nothing changed. On a multi-page document a single
  keystroke blocked the frame for 40–80 ms. Offsets are now computed by
  walking the live tree without cloning, one scan produces the segments and
  plain text for the whole keystroke, the decoration cycle runs only on the
  caret's `<br>`-delimited line (decorations are line-local; anything
  ambiguous — foreign elements, literal newlines in text nodes, no collapsed
  caret — still takes the full pass), height syncs coalesce into one
  pre-paint `requestAnimationFrame`, and idle keystrokes no longer re-render.
  Measured at 600 seeded lines with markdown and autoGrow: median keystroke
  handler time dropped from 39.8 ms to 7.5 ms and input-to-frame latency from
  45 ms to 8 ms, with p95 under one 60 Hz frame.
- **Newlines insert without rebuilding the document.** Shift+Enter (and Enter
  with `submitOnEnter` off) re-rendered and re-decorated the entire editor to
  insert one `\n`, a ~37 ms stutter at 600 lines. When the caret is collapsed
  in a clean flat DOM and ordered-list renumbering is provably a no-op, the
  newline is now inserted surgically — split the caret's text node, insert one
  `<br>`, re-decorate just that line — halving the cost; every other case
  keeps the full re-render.
- **URLs keep their commas.** The URL matcher excluded commas outright, so a
  link like
  `https://en.wikipedia.org/wiki/Dominic_Johnson,_Baron_Johnson_of_Lainston`
  was cut short at the first comma. Commas now count as part of a URL, and a
  trailing one is trimmed along with the other trailing punctuation, in both
  the editor decoration pass and inline markdown parsing.

## 0.6.5

### Fixed

- **Pasting from Microsoft Word inserts the text instead of silently dropping
  it.** Word (macOS especially) puts a bitmap rendering of the copied selection
  on the clipboard next to its HTML; the image branch of the paste handler
  consumed it and returned before any text flavor was read, so with no
  `onImagePaste` consumer wired nothing happened at all. Office clipboards
  (detected via their `mso-`/`Mso`/ProgId/office-xmlns fingerprints) now let
  the text path win; the bitmap is only delivered to `onImagePaste` when the
  clipboard yields no text — e.g. an image or drawing object copied inside
  Word. Non-Office pastes are unchanged: a copied image still takes precedence
  over incidental `<img>` HTML.
- **Word lists convert to real markdown lists.** Word's clipboard HTML has no
  `<ul>`/`<ol>` — each item is an `mso-list` paragraph carrying its marker
  glyph (`·`, `o`, `1.`, `a.`, …) in a hidden `mso-list:Ignore` span behind
  conditional comments. Runs of those paragraphs now become nested markdown
  lists (2-space indent per level, per-level numbering seeded from Word's own
  digits, bullets normalizing to `•`) instead of literal `·` lines separated by
  blank lines, and Word's `<o:p>` placeholders and `<xml>` data islands no
  longer leak junk text into the paste.

## 0.6.4

### Added

- **`markdownHeadings` renders ATX headings at their real size.** With
  `markdown` on, `## Risks` showed its hashes and sat at body size, so an
  editor holding a document looked like a textarea with syntax in it. The new
  opt-in `markdownHeadings` prop renders `# ` through `###### ` as headings
  with the hashes collapsed, the same way `**bold**` already works. It is
  display-only: the `#` characters stay in the DOM inside a zero-size
  `.prompt-area-md-marker`, so `textContent`, the segment model and every caret
  offset are unchanged, and the markdown stays the source of truth. A heading
  is only recognised at a real line start, so `see #4` stays prose, and inline
  decoration still applies inside the heading text. Scale is retunable via
  `--prompt-area-heading-1` through `--prompt-area-heading-6`. Off by default,
  because a comment box is prose and silently turning a typed `## ` into a
  display heading there would surprise rather than help.

## 0.6.3

### Fixed

- **Caret stays visible when content overflows the editor.** Once content grew
  past `maxHeight` (e.g. after pasting long text), Shift+Enter newlines — and
  the caret itself right after the paste — landed below the visible box,
  forcing a manual scroll. Browsers only auto-scroll the caret into view for
  native editing, never for selections placed via the Selection API, and the
  editor's model→DOM re-render additionally reset `scrollTop` to 0. Every
  programmatic caret placement in a focused editor (paste, newlines, list
  edits, chip insertion, undo/redo, imperative moves) now commits through a
  single primitive that ends by scrolling the editor's own scroll box so the
  caret is visible. Only the editor's `scrollTop` is adjusted — ancestor
  scroll containers and the page never move — and blurred editors are left
  alone, so imperative `setText`/`appendText` from a toolbar button can't pan
  a collapsed auto-grow preview. The correction is transform-aware, so it
  scrolls correctly inside scaled ancestors (zoomed canvases, animated
  dialogs).
- **Scroll position survives re-renders.** The model→DOM re-render clears the
  editor, which collapsed `scrollHeight` and clamped `scrollTop` to 0 — so any
  re-render of an overflowing editor (external value updates, undo/redo,
  markdown toggling, formatting) silently jumped the view to the top, and
  mid-document edits re-anchored the caret line to the box edge. The viewport
  is now preserved across the rebuild and the caret correction only nudges
  when the caret genuinely left the visible box. Restored range selections
  (Cmd+B/Cmd+I) keep the viewport instead of jumping to the selection's end.
- **Trigger popover anchors correctly after chips and line breaks.** A trigger
  character typed at an element boundary (right after a chip or `<br>`)
  reports no geometry, so the suggestion popover kept a stale anchor from a
  previous position. The caret measurement now falls back to a temporary
  zero-width-space probe — inserted and removed synchronously without
  disturbing the DOM or selection — and the popover anchors at the real
  trigger position.

## 0.6.2

### Added

- **`useMarkdownMode` hook.** Toggles a PromptArea between its markdown and
  plain-text variants by owning the `markdown` prop as a named mode
  (`'markdown' | 'plain'`). Switching is non-destructive: the segment value is
  kept and only the rendering changes, so inline decoration turns on and off and
  list bullets convert between `•` and `-` when `normalizeBullets` is on. Returns
  `markdown`, `mode`, `isPlainText`, `toggle` and `setMode`, and supports both
  uncontrolled use via `initialMode` and controlled use via `mode` /
  `onModeChange`. The pure `oppositeMode()` helper is exported for building
  custom toggles.

## 0.6.1

### Fixed

- **Placeholder reappears after the editor is cleared.** Typing into the editor
  and then deleting everything left a browser filler `<br>`, which was read as a
  `"\n"` text segment. That kept `value` from returning to empty, so the
  placeholder (including animated placeholders) stayed hidden permanently. The
  filler-only DOM is now detected as genuinely empty, restoring the placeholder
  once the field is cleared. A rendered trailing newline (a content `<br>` paired
  with a trailing sentinel `<br>`) still counts as real content.

## 0.6.0

### Added

- **Rich paste — markdown, HTML & Notion.** Pasting formatted content now
  converts it into the editor's own format instead of dropping it as plain
  text. The editor reads `text/markdown` when a source provides it (e.g. Slack
  nested lists) and otherwise converts `text/html` to markdown, so bold,
  italics, links, headings, code, and nested bullet/ordered lists survive a
  paste from Notion, Slack, Google Docs, and the web.
- **`reopenOnChipClick` trigger option.** For `'dropdown'` triggers, set
  `reopenOnChipClick: true` so clicking an existing chip reopens the suggestion
  dropdown anchored to that chip, with its current value preselected; picking a
  suggestion replaces the chip in place. `onChipClick` still fires, so existing
  side effects (analytics, etc.) keep working.

### Changed

- **Rebuilt list numbering, nesting & indentation.** Ordered- and unordered-list
  handling was reworked for correct numbering across nested levels and
  Notion-style Tab / Shift+Tab indentation. The `•` bullet is now drawn as a
  precise, vertically centered CSS dot.

### Fixed

- **Ordered lists renumber on native delete.** Deleting a list item with
  Backspace/Delete now renumbers the remaining items instead of leaving a gap.
- **Fence-aware bullet normalization is now balanced-only**, so `- ` inside an
  unterminated code fence is no longer rewritten to `• `.

## 0.5.0

### Added

- **Consumer control surface for embedding the editor.** New props to drive
  PromptArea from a host composer: `onKeyDown`, `onBlur` and `onRawPaste` (the
  consumer runs first; call `preventDefault()` to suppress the built-in
  handling), plus `maxLength`, `submitOnEnter`, `spellCheck` and
  `aria-describedby`.
- **Imperative handle methods** on the PromptArea ref — `setText`, `appendText`,
  `getCursorPosition`, `setCursorPosition`, `setCursorToEnd`, `getSelection` and
  `setSelection` — a textarea-shaped surface for programmatic control. Cursor
  offsets are plain-text character indices; `setText` / `appendText` are not
  capped by `maxLength`.
- **`maxLength` prop** — caps typed input at N plain-text characters (chips
  count as their `trigger + displayText` length). Paste is not capped; divert it
  via `onRawPaste`.
- **`normalizeBullets` prop** — set `false` to keep a typed `- ` as literal
  markdown instead of rewriting it to `• `.
- **`'launch'` trigger mode** — fires `onActivate` on keydown and suppresses the
  character, for opening an external surface (command palette, context picker)
  instead of the built-in dropdown.
- **Trigger popover flips above the trigger** when there isn't room below, so
  the suggestion list stays on-screen.
- **ActionBar `leftClassName` / `rightClassName`** for styling the left and
  right slot wrappers.

## 0.4.0

### Changed

- **`commandTrigger()` now fires anywhere in the input by default, and exposes a
  `position` option.** Previously the preset hardcoded `position: 'start'` and
  did not let you override it, so `/commands` only worked at the very start of a
  line — an artificial limitation. The default is now `position: 'any'` (a `/`
  after any whitespace opens the menu), and you can opt back into the classic
  line-start behavior with `commandTrigger({ position: 'start' })`. Consumers
  using the raw `TriggerConfig` are unaffected — they already set `position`
  explicitly.
- **BREAKING: `clsx` and `tailwind-merge` are now peer dependencies** instead of
  bundled runtime dependencies. The package no longer ships its own copies of
  the two `cn` helpers; they dedupe with the copies any shadcn/Tailwind project
  already has, so prompt-area now declares **zero bundled runtime dependencies**
  (`tailwind-merge` alone was ~17 KB gzipped — larger than the rest of the
  package combined). Both are tiny and present in essentially every shadcn
  project, but if your project doesn't already depend on them, install them
  explicitly: `pnpm add clsx tailwind-merge`.

### Fixed

- **`autoGrow` now respects the `maxHeight` prop.** Previously, enabling
  `autoGrow` ignored `maxHeight` and always capped the editor at `70dvh`, so a
  composer seeded with lots of content could grow to fill most of the screen.
  The explicit `maxHeight` is now honored (falling back to `70dvh` only when no
  cap is provided).

## 0.3.2

### Fixed

- **Installs cleanly alongside Tailwind v3 (or no Tailwind).** `tailwindcss` and
  `tw-animate-css` are no longer declared as (optional) peer dependencies — they
  are build-time tools, and an optional peer still triggers an npm `ERESOLVE`
  conflict when the consumer has a non-matching version (e.g. Tailwind v3)
  installed. The prebuilt `prompt-area/styles.css` is self-contained and works
  with any stack; the optional `prompt-area/tailwind.css` preset still requires
  Tailwind v4 in your own project (documented, not version-gated). No API or
  runtime changes.

## 0.3.1

### Changed

- **Smaller package** — the framework-agnostic engine is now emitted once as a
  shared chunk instead of being bundled into both the components and the
  `prompt-area/helpers` entry. The published tarball dropped from ~36 kB to
  ~33 kB (unpacked ~134 kB → ~117 kB), and the core `PromptArea` import is
  ~14 kB gzipped. No API changes.

## 0.3.0

First npm publish since `0.1.0`. `0.1.1` was tagged but never published, so
its packaging changes (listed below) reached npm as part of this release. No
`0.2.0` was ever released — the version jumped straight from `0.1.1` to `0.3.0`.

### Changed

- Install docs now show `pnpm` / `npm` / `yarn` side by side and clarify that
  `react` and `react-dom` are peer dependencies. No functional or API changes
  versus `0.1.1`.

## 0.1.1

### Changed

- **Much smaller package** — the published tarball dropped from ~109 kB to
  ~37 kB (unpacked 513 kB → 135 kB). The build is now minified and no longer
  ships source maps.
- `tailwindcss` (>= 4) is now declared as an **optional** peer dependency, for
  consumers who use the `prompt-area/tailwind.css` preset. The prebuilt
  `prompt-area/styles.css` still works with zero Tailwind setup.

## 0.1.0

Initial release.

- `PromptArea` contentEditable rich-text input with trigger-based chips
  (`@mentions`, `/commands`, `#tags`), inline markdown, undo/redo, URL
  detection, list auto-formatting, IME support, and file & image attachments.
- Companion components: `ActionBar`, `StatusBar`, `CompactPromptArea`,
  `ChatPromptLayout`.
- `usePromptAreaState` hook, trigger presets, and segment helpers.
- Server-safe helpers re-exported from `prompt-area/helpers`.
- Prebuilt `styles.css` (zero-config) and an optional Tailwind v4 preset.
- ESM, per-entry types, and tree-shakeable subpath exports.
- Zero runtime dependencies beyond `clsx` + `tailwind-merge`.
