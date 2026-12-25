'use client'

import { DropOverlay } from './drop-overlay'
import { useFileDrop, type OnFilesAdd } from './use-file-drop'

type DropAreaProps = {
  onFilesAdd?: OnFilesAdd
  disabled: boolean
  onDropped: () => void
  label?: string
  className: string
  children: React.ReactNode
}

/** The editor's container as a drop target, with an overlay while files are dragged over it. */
export function DropArea({
  onFilesAdd,
  disabled,
  onDropped,
  label,
  className,
  children,
}: DropAreaProps) {
  const { isDragging, dropProps } = useFileDrop({ onFilesAdd, disabled, onDropped })
  return (
    <div {...dropProps} data-dragging={isDragging || undefined} className={className}>
      {children}
      {isDragging && <DropOverlay label={label} className="-inset-2 rounded-lg" />}
    </div>
  )
}
