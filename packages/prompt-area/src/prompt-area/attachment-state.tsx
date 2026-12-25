'use client'

type AttachmentStateProps = {
  /** Name of the file or image, for screen readers. */
  name: string
  /** Whether to cover it with a spinner. */
  loading?: boolean
  progress?: number
}

/** Shows the upload progress of an attachment, and covers it with a spinner while it loads. */
export function AttachmentState({ name, loading, progress }: AttachmentStateProps) {
  const percent =
    progress === undefined ? undefined : Math.round(Math.min(1, Math.max(0, progress || 0)) * 100)
  return (
    <>
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
        </div>
      )}
      {percent !== undefined && (
        <div
          role="progressbar"
          aria-label={`Uploading ${name}`}
          aria-valuenow={percent}
          className="bg-muted absolute inset-x-0 bottom-0 h-1">
          <div className="bg-primary h-full transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      )}
    </>
  )
}

/**
 * Covers an attachment to open it. The attachment around it handles the click.
 * Without a button there, phones give a tap on a thumbnail to its remove button.
 */
export function OpenButton({ name, title }: { name: string; title?: string }) {
  return (
    <button
      type="button"
      aria-label={`Open ${name}`}
      title={title}
      className="prompt-area-button absolute inset-0 cursor-pointer rounded-[inherit] -outline-offset-2"
    />
  )
}
