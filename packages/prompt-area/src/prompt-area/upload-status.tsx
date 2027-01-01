import { joinClasses } from './join-classes'
import type { UploadStatusProps } from './types'

/**
 * Shows the `progress` or the `error` of attached files and images. Turn it on
 * with `<PromptArea uploadStatus={UploadStatus} />`; without it, neither is shown.
 */
export function UploadStatus({ kind, name, progress, error, children }: UploadStatusProps) {
  if (error) {
    return (
      <>
        {kind === 'file' && <div className="text-destructive truncate text-xs">{error}</div>}
        <div
          title={error}
          className={joinClasses(
            // One pixel less than the card's `rounded-lg`, to fit inside its border.
            'border-destructive absolute inset-0 rounded-[calc(var(--radius)-1px)] border',
            kind === 'image' &&
              'text-destructive bg-background/80 flex items-center justify-center text-xl font-bold',
          )}>
          {kind === 'image' && (
            <>
              <span aria-hidden="true">!</span>
              <span className="sr-only">{error}</span>
            </>
          )}
        </div>
      </>
    )
  }
  const percent = Math.round(Math.min(1, Math.max(0, progress || 0)) * 100)
  return (
    <>
      {children}
      {progress !== undefined && (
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
