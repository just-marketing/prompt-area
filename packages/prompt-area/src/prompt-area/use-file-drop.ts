'use client'

import { useCallback, useState } from 'react'

export type FilesAddSource = 'drop' | 'paste'

export type OnFilesAdd = (files: File[], source: FilesAddSource) => void

/**
 * The files carried by a paste or a drop. Prefers `items`, the only place a
 * folder can be told apart from a file: `files` lists a dropped folder as an
 * unreadable File. Folders are skipped.
 */
export function getTransferFiles(data: DataTransfer): File[] {
  const items = Array.from(data.items ?? []).filter((item) => item.kind === 'file')
  if (items.length === 0) return Array.from(data.files ?? [])
  return items.flatMap((item) => {
    if (item.webkitGetAsEntry?.()?.isDirectory) return []
    return item.getAsFile() ?? []
  })
}

/**
 * Whether files are dragged over the element itself. React also sends events
 * from portals, such as a dialog opened inside it, which are somewhere else.
 */
function hasFiles(e: React.DragEvent): boolean {
  return (
    Array.from(e.dataTransfer.types).includes('Files') && e.currentTarget.contains(e.target as Node)
  )
}

/** Drag events that a wrapping drop target will handle, so nested ones skip them. */
const claimed = new WeakSet<Event>()

type UseFileDropOptions = {
  onFilesAdd?: OnFilesAdd
  disabled: boolean
  /** Called after dropped files were handed over. */
  onDropped: () => void
  /** Take over from a PromptArea nested inside. Other nested targets can stop propagation. */
  wrapper?: boolean
}

/**
 * Makes an element a drop target for files. Drags that carry no files are left
 * alone, and without `onFilesAdd` the element gets no handlers at all.
 */
export function useFileDrop({ onFilesAdd, disabled, onDropped, wrapper }: UseFileDropOptions) {
  const [isDragging, setIsDragging] = useState(false)

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!hasFiles(e) || (!wrapper && claimed.has(e.nativeEvent))) return
      // Also when disabled: otherwise the browser navigates to the dropped file.
      e.preventDefault()
      e.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
      setIsDragging(!disabled)
    },
    [disabled, wrapper],
  )

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    // Moving between children fires dragleave too.
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      setIsDragging(false)
      if (!hasFiles(e) || (!wrapper && claimed.has(e.nativeEvent))) return
      e.preventDefault()
      if (disabled) return
      const files = getTransferFiles(e.dataTransfer)
      if (files.length === 0) return
      onFilesAdd?.(files, 'drop')
      onDropped()
    },
    [disabled, wrapper, onFilesAdd, onDropped],
  )

  const claim = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    // A nested target may stop the drop from bubbling up to handleDrop.
    if (e.type === 'drop') setIsDragging(false)
    if (hasFiles(e)) claimed.add(e.nativeEvent)
  }, [])

  const dropProps = {
    onDragOver: handleDragOver,
    onDragLeaveCapture: handleDragLeave,
    onDrop: handleDrop,
    // No pointer moves during a drag, so this one ended without a dragleave.
    ...(isDragging && { onPointerMove: () => setIsDragging(false) }),
    ...(wrapper && { onDragOverCapture: claim, onDropCapture: claim }),
  }

  return {
    isDragging: isDragging && !disabled,
    dropProps: onFilesAdd ? dropProps : undefined,
  }
}
