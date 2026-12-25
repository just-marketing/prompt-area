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
  UploadStatusProps,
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

export { usePromptQueue } from './use-prompt-queue'
export type { QueuedPrompt, UsePromptQueueOptions, PromptQueueState } from './use-prompt-queue'
export { PromptQueue } from './prompt-queue'
export type { PromptQueueProps } from './prompt-queue'
export { SendButton } from './send-button'
export type { SendButtonProps } from './send-button'

export { usePromptBlanks } from './use-prompt-blanks'
export type { PromptBlanks } from './use-prompt-blanks'

export { usePromptQuestion, PromptQuestion } from './prompt-question'
export type {
  QuestionOption,
  UsePromptQuestionOptions,
  PromptQuestionState,
  PromptQuestionProps,
} from './prompt-question'

export { usePromptRequest, PromptRequest } from './prompt-request'
export type {
  InputRequest,
  InputRequestType,
  InputAnswer,
  RequestAttachment,
  RequestProblem,
  UsePromptRequestOptions,
  PromptRequestState,
  PromptRequestProps,
} from './prompt-request'

export { PromptRequestInput } from './prompt-request-input'
export type { PromptRequestInputProps } from './prompt-request-input'

export { usePromptDictation } from './use-prompt-dictation'
export type { UsePromptDictationOptions, PromptDictation } from './use-prompt-dictation'
export type { DictationEngine, DictationEvents } from './browser-dictation'
export { DictationControls } from './dictation-controls'
export type { DictationControlsProps } from './dictation-controls'

export { pasteLongTextAsFile } from './long-paste'
export type { LongPasteOptions } from './long-paste'

export { UploadStatus } from './upload-status'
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
