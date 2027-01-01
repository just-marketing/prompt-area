'use client'

import { joinClasses } from './join-classes'
import { OpenButton } from './open-button'
import { RemoveButton } from './remove-button'
import type { PromptAreaImage, UploadStatusProps } from './types'

type ImageStripProps = {
  images: PromptAreaImage[]
  onRemove?: (image: PromptAreaImage) => void
  onClick?: (image: PromptAreaImage) => void
  uploadStatus?: React.ComponentType<UploadStatusProps>
  className?: string
}

export function ImageStrip({
  images,
  onRemove,
  onClick,
  uploadStatus: UploadStatus,
  className,
}: ImageStripProps) {
  if (images.length === 0) return null

  return (
    <div
      className={joinClasses('flex flex-wrap gap-2', className)}
      role="list"
      aria-label="Attached images">
      {images.map((image) => (
        <div
          key={image.id}
          role="listitem"
          className={joinClasses(
            'border-border relative box-border h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg border',
            onClick && 'cursor-pointer',
          )}
          onClick={() => onClick?.(image)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- registry component used outside Next.js */}
          <img
            src={image.url}
            alt={image.alt ?? 'Attached image'}
            // Dragging the thumbnail would offer it back to the prompt area as a new file.
            draggable={false}
            className="h-full w-full object-cover"
          />
          {image.loading && !image.error && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            </div>
          )}
          {UploadStatus && (
            <UploadStatus
              kind="image"
              name={image.alt ?? 'image'}
              progress={image.progress}
              error={image.error}
            />
          )}
          {onClick && <OpenButton name={image.alt ?? 'image'} title={image.error} />}
          {onRemove && (
            <RemoveButton
              onClick={() => onRemove(image)}
              label={`Remove ${image.alt ?? 'image'}`}
            />
          )}
        </div>
      ))}
    </div>
  )
}
