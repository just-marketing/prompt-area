'use client'

import { cn } from '@/lib/utils'
import { AttachmentState, OpenButton } from './attachment-state'
import { RemoveButton } from './remove-button'
import type { PromptAreaImage } from './types'

type ImageStripProps = {
  images: PromptAreaImage[]
  onRemove?: (image: PromptAreaImage) => void
  onClick?: (image: PromptAreaImage) => void
  className?: string
}

export function ImageStrip({ images, onRemove, onClick, className }: ImageStripProps) {
  if (images.length === 0) return null

  return (
    <div className={cn('flex flex-wrap gap-2', className)} role="list" aria-label="Attached images">
      {images.map((image) => (
        <div
          key={image.id}
          role="listitem"
          className={cn(
            'border-border relative box-border h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg border',
            image.error && 'border-destructive',
            onClick && 'cursor-pointer',
          )}
          title={image.error}
          onClick={() => onClick?.(image)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- registry component used outside Next.js */}
          <img
            src={image.url}
            alt={image.alt ?? 'Attached image'}
            // Dragging the thumbnail would offer it back to the prompt area as a new file.
            draggable={false}
            className="h-full w-full object-cover"
          />
          {image.error ? (
            <div className="text-destructive bg-background/80 absolute inset-0 flex items-center justify-center text-xl font-bold">
              <span aria-hidden="true">!</span>
              <span className="sr-only">{image.error}</span>
            </div>
          ) : (
            <AttachmentState
              name={image.alt ?? 'image'}
              loading={image.loading}
              progress={image.progress}
            />
          )}
          {onClick && <OpenButton name={image.alt ?? 'image'} />}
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
