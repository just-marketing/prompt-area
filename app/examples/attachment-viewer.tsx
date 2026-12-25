import type { Attachment } from './prompt-request'

/** Shows an image or a video at full size. The browser closes it on Escape and restores the focus. */
export function AttachmentViewer({
  attachment,
  onClose,
}: {
  attachment: Attachment | null
  onClose: () => void
}) {
  if (!attachment) return null
  const { url, name, type } = attachment
  const media = 'max-h-[75dvh] max-w-full rounded-lg'
  return (
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      aria-label={name}
      onClose={onClose}
      // The backdrop belongs to the dialog, everything else is inside the div.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="bg-background text-foreground m-auto max-w-[min(56rem,calc(100vw-2rem))] rounded-2xl border shadow-lg backdrop:bg-black/60">
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-4 text-sm">
          <span className="min-w-0 truncate font-medium">{name}</span>
          <form method="dialog">
            <button className="hover:bg-accent cursor-pointer rounded-md border px-2.5 py-1">
              Close
            </button>
          </form>
        </div>
        {type?.startsWith('video/') ? (
          <video src={url} controls className={media} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- a local file
          <img src={url} alt={name} className={media} />
        )}
      </div>
    </dialog>
  )
}
