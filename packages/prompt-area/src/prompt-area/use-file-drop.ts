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

function hasFiles(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer.types).includes('Files')
}

/** Drag events a wrapping drop target already handles, so nested ones skip them. */
const claimed = new WeakSet<Event>()

type UseFileDropOptions = {
  onFilesAdd?: OnFilesAdd
  disabled: boolean
  /** Called after dropped files were handed over. */
  onDropped: () => void
  /** Handle drags before any drop target nested inside, in place of it. */
  capture?: boolean
}

/**
 * Makes an element a drop target for files. Drags that carry no files are left
 * alone, and without `onFilesAdd` the element gets no handlers at all.
 */
export function useFileDrop({ onFilesAdd, disabled, onDropped, capture }: UseFileDropOptions) {
  const [isDragging, setIsDragging] = useState(false)

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!hasFiles(e) || claimed.has(e.nativeEvent)) return
      claimed.add(e.nativeEvent)
      // Also when disabled: otherwise the browser navigates to the dropped file.
      e.preventDefault()
      e.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
      setIsDragging(!disabled)
    },
    [disabled],
  )

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    // Moving between children fires dragleave too.
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      setIsDragging(false)
      if (!hasFiles(e) || claimed.has(e.nativeEvent)) return
      claimed.add(e.nativeEvent)
      e.preventDefault()
      if (disabled) return
      const files = getTransferFiles(e.dataTransfer)
      if (files.length === 0) return
      onFilesAdd?.(files, 'drop')
      onDropped()
    },
    [disabled, onFilesAdd, onDropped],
  )

  const dropProps = capture
    ? {
        onDragOverCapture: handleDragOver,
        onDragLeave: handleDragLeave,
        onDropCapture: handleDrop,
      }
    : { onDragOver: handleDragOver, onDragLeave: handleDragLeave, onDrop: handleDrop }

  return {
    isDragging: isDragging && !disabled,
    dropProps: onFilesAdd ? dropProps : undefined,
  }
}
