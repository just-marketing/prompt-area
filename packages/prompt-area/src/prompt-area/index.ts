export { PromptArea } from './prompt-area'
export type {
  TextSegment,
  ChipSegment,
  Segment,
  TriggerPosition,
  TriggerMode,
  ChipStyle,
  TriggerSuggestion,
  TriggerConfig,
  TriggerActivateContext,
  ActiveTrigger,
  PromptAreaImage,
  PromptAreaFile,
  PromptAreaProps,
  PromptAreaHandle,
} from './types'

export { usePromptArea } from './use-prompt-area'
export type { OnFilesAdd } from './use-file-drop'
export { usePromptAreaState } from './use-prompt-area-state'
export type {
  UsePromptAreaStateOptions,
  PromptAreaBind,
  PromptAreaState,
} from './use-prompt-area-state'

export { usePromptHistory } from './use-prompt-history'
export type { UsePromptHistoryOptions, PromptHistory } from './use-prompt-history'

export { usePromptDraft } from './use-prompt-draft'
export type { UsePromptDraftOptions } from './use-prompt-draft'

export { pasteLongTextAsFile } from './long-paste'
export type { LongPasteOptions } from './long-paste'

export { checkFiles } from './file-limits'
export type { FileLimits, RejectedFile } from './file-limits'

export { useMarkdownMode, oppositeMode } from './use-markdown-mode'
export type { PromptAreaMode, UseMarkdownModeOptions, MarkdownModeState } from './use-markdown-mode'

export {
  text,
  chip,
  isSegmentsEmpty,
  hasChips,
  getChips,
  getChipsByTrigger,
} from './segment-helpers'

export {
  segmentsToPlainText,
  plainTextToSegments,
  isValidTriggerPosition,
  detectActiveTrigger,
  resolveChip,
  resolveTriggersInSegments,
  parseInlineMarkdown,
  segmentsEqual,
  mergeAdjacentTextSegments,
} from './prompt-area-engine'
export type { MarkdownToken } from './prompt-area-engine'

export { mentionTrigger, commandTrigger, hashtagTrigger, callbackTrigger } from './trigger-presets'
export type {
  MentionTriggerOptions,
  CommandTriggerOptions,
  HashtagTriggerOptions,
  CallbackTriggerOptions,
} from './trigger-presets'
