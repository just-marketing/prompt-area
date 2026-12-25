'use client'

type AttachmentStateProps = {
  /** Name of the file or image, for screen readers. */
  name: string
  loading?: boolean
  progress?: number
}

/** Covers an attachment with a spinner while it loads, and shows its upload progress. */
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
