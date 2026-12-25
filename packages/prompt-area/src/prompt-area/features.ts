import {
  decorateMarkdownBlocks,
  decorateMarkdownText,
  decorateURLsInEditor,
  restyleCodeBelow,
} from './dom-helpers'
import { AnimatedPlaceholder } from './animated-placeholder'
import { DropArea } from './drop-area'
import { FileStrip } from './file-strip'
import { htmlToMarkdown } from './html-to-markdown'
import { ImageStrip } from './image-strip'
import {
  findCodeRanges,
  isInsideCode,
  isInsideCodeBlock,
  toggleMarkdownWrap,
} from './prompt-area-engine'
import {
  autoFormatListPrefix,
  hasOrderedListRun,
  insertListContinuation,
  isPlainLineEdit,
  normalizeListPrefixes,
  normalizePastedLists,
  removeListPrefix,
  renumberEdit,
  shiftListItem,
  type ListEdit,
} from './prompt-area-list-ops'
import { TriggerPopover } from './trigger-popover'
import { getTransferFiles } from './use-file-drop'
import { useTriggerSearch } from './use-trigger-search'

/**
 * {@link renumberEdit} for typed input, or null when no number changes.
 *
 * Only a genuine ordered-list run is renumbered (1,2,4 → 1,2,3); incidental
 * numeric prose ("1985. Born / 2020. Died") stays. `settledText` is the text
 * before this input if its lists were checked: a keystroke on a plain line of
 * it cannot have changed the list structure, so the per-line scan of the whole
 * document is skipped.
 */
function renumberInput(edit: ListEdit, plainText: string, settledText?: string): ListEdit | null {
  if (
    (settledText !== undefined && isPlainLineEdit(settledText, plainText, edit.cursorOffset)) ||
    !hasOrderedListRun(plainText)
  ) {
    return null
  }
  const renumbered = renumberEdit(edit, plainText)
  return renumbered.segments === edit.segments ? null : renumbered
}

const markdownFeature = {
  decorateBlocks: decorateMarkdownBlocks,
  decorateText: decorateMarkdownText,
  restyleCodeBelow,
  findCodeRanges,
  isInsideCode,
  isInsideCodeBlock,
  toggleMarkdownWrap,
  autoFormatListPrefix,
  insertListContinuation,
  shiftListItem,
  removeListPrefix,
  normalizeListPrefixes,
  normalizePastedLists,
  renumberEdit,
  renumberInput,
}

// Named interfaces, so an app that exports its editor can emit declarations
// without reaching for types this package keeps private.
type MarkdownParts = typeof markdownFeature
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the name is the point
export interface MarkdownFeature extends MarkdownParts {}

/** Styles markdown while typing, continues and numbers lists, and adds the bold and italic shortcuts. */
export const markdown: MarkdownFeature = markdownFeature

/** Styles URLs, which open with Cmd/Ctrl+Click. */
export const links = { decorate: decorateURLsInEditor }

/** Converts content copied from web pages and documents to markdown. Needs `markdown`. */
export const richPaste = { htmlToMarkdown }

/** The list that opens for triggers in `dropdown` mode. */
export const suggestions = { Popover: TriggerPopover, useSearch: useTriggerSearch }

const attachmentsFeature = { ImageStrip, FileStrip, DropArea, getTransferFiles }
type AttachmentsParts = typeof attachmentsFeature
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the name is the point
export interface AttachmentsFeature extends AttachmentsParts {}

/** File and image strips, dropping files, and pasting files other than images. */
export const attachments: AttachmentsFeature = attachmentsFeature

/** Rotates through the texts when `placeholder` is an array. */
export const animatedPlaceholder = { Placeholder: AnimatedPlaceholder }

export const allFeatures = {
  animatedPlaceholder,
  markdown,
  links,
  richPaste,
  suggestions,
  attachments,
}

/** The optional parts an editor is built with. A part that is left out is not downloaded. */
export type PromptAreaFeatures = Partial<typeof allFeatures>
