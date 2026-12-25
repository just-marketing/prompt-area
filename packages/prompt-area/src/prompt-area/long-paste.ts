import { recallCopiedSegments, SEGMENTS_CLIPBOARD_TYPE } from './clipboard-helpers'
import { isOfficeHtml } from './html-to-markdown'
import type { OnFilesAdd } from './use-file-drop'

export type LongPasteOptions = {
  /** Receives the text as one file, with the source `'paste'`. */
  onFilesAdd: OnFilesAdd
  /** Texts longer than this many characters become a file. Defaults to `10000`. */
  maxLength?: number
  /** Defaults to `'pasted-text.txt'`. */
  fileName?: string
}

/**
 * Turns a long paste into a text file instead of filling the input with it.
 * Pass the result to `<PromptArea onRawPaste={...} />`. Shorter texts, files, and
 * text with chips copied on the same page are pasted as usual.
 *
 * To put the text back into the input, use `ref.current.appendText(await file.text())`.
 *
 * @example
 * ```tsx
 * <PromptArea
 *   {...bind}
 *   files={files}
 *   onFilesAdd={addFiles}
 *   onRawPaste={pasteLongTextAsFile({ onFilesAdd: addFiles })}
 * />
 * ```
 */
export function pasteLongTextAsFile({
  onFilesAdd,
  maxLength = 10000,
  fileName = 'pasted-text.txt',
}: LongPasteOptions): (e: React.ClipboardEvent) => void {
  return (e) => {
    const { clipboardData } = e
    const text = clipboardData.getData('text/plain')
    if (e.defaultPrevented || text.length <= maxLength) return
    if (recallCopiedSegments(clipboardData.getData(SEGMENTS_CLIPBOARD_TYPE), text)) return
    // Office apps add a picture of the copied text, which is no file to attach.
    const hasFiles = Array.from(clipboardData.types).includes('Files')
    if (hasFiles && !isOfficeHtml(clipboardData.getData('text/html'))) return
    e.preventDefault()
    onFilesAdd([new File([text], fileName, { type: 'text/plain' })], 'paste')
  }
}
