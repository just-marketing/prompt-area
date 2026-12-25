import { useEffect, useRef } from 'react'
import { useScrollLock } from '@/lib/use-scroll-lock'
import type { Attachment } from './prompt-request'
import { useImageZoom } from './use-image-zoom'

type ViewerProps = { attachment: Attachment; onClose: () => void }

const BUTTON = 'hover:bg-accent shrink-0 cursor-pointer rounded-md border px-3 py-1.5'

/** Shows an image or a video over the whole screen. */
export function AttachmentViewer({
  attachment,
  onClose,
}: {
  attachment: Attachment | null
  onClose: () => void
}) {
  return attachment && <Viewer key={attachment.id} attachment={attachment} onClose={onClose} />
}

function Viewer({ attachment: { url, name, type }, onClose }: ViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { stageProps, imageRef, isZoomed, toggle, isOutside } = useImageZoom()
  const isVideo = type?.startsWith('video/')
  useScrollLock(dialogRef)

  // The browser closes it on Escape, and gives the focus back.
  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const close = () => dialogRef.current?.close()

  return (
    <dialog
      ref={dialogRef}
      aria-label={name}
      onClose={onClose}
      className="bg-background text-foreground fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none touch-none overflow-hidden">
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 border-b p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
          {!isVideo && (
            <button type="button" onClick={() => toggle()} className={BUTTON}>
              {isZoomed ? 'Zoom out' : 'Zoom in'}
            </button>
          )}
          <button type="button" onClick={close} className={BUTTON}>
            Close
          </button>
        </div>
        {isVideo ? (
          <div
            className="flex min-h-0 flex-1 items-center justify-center p-3"
            onClick={(e) => e.target === e.currentTarget && close()}>
            <video src={url} controls playsInline className="max-h-full max-w-full rounded-lg" />
          </div>
        ) : (
          <div
            {...stageProps}
            data-zoom-stage
            className="flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden select-none"
            onClick={(e) => isOutside(e) && close()}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local file */}
            <img
              ref={imageRef}
              src={url}
              alt={name}
              draggable={false}
              className="max-h-full max-w-full object-contain"
            />
          </div>
        )}
      </div>
    </dialog>
  )
}
