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
import { isInsideCodeBlock, toggleMarkdownWrap } from './prompt-area-engine'
import {
  autoFormatListPrefix,
  hasOrderedListRun,
  insertListContinuation,
  isPlainLineEdit,
  normalizeListPrefixes,
  normalizePastedLists,
  remapOffset,
  removeListPrefix,
  renumberEdit,
  renumberOrderedListSegments,
  shiftListItem,
} from './prompt-area-list-ops'
import { TriggerPopover } from './trigger-popover'
import { getTransferFiles } from './use-file-drop'
import { useTriggerSearch } from './use-trigger-search'

/** Styles markdown while typing, continues and numbers lists, and adds the bold and italic shortcuts. */
export const markdown = {
  decorateBlocks: decorateMarkdownBlocks,
  decorateText: decorateMarkdownText,
  restyleCodeBelow,
  isInsideCodeBlock,
  toggleMarkdownWrap,
  autoFormatListPrefix,
  insertListContinuation,
  shiftListItem,
  removeListPrefix,
  normalizeListPrefixes,
  normalizePastedLists,
  renumberOrderedListSegments,
  renumberEdit,
  hasOrderedListRun,
  isPlainLineEdit,
  remapOffset,
}

/** Styles URLs, which open with Cmd/Ctrl+Click. */
export const links = { decorate: decorateURLsInEditor }

/** Converts content copied from web pages and documents to markdown. Needs `markdown`. */
export const richPaste = { htmlToMarkdown }

/** The list that opens for triggers in `dropdown` mode. */
export const suggestions = { Popover: TriggerPopover, useSearch: useTriggerSearch }

/** File and image strips, dropping files, and pasting files other than images. */
export const attachments = { ImageStrip, FileStrip, DropArea, getTransferFiles }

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
