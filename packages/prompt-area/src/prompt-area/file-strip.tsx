'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { AttachmentState } from './attachment-state'
import { RemoveButton } from './remove-button'
import type { PromptAreaFile } from './types'

/** Outline of the document that every file icon except the image one starts from. */
const FILE_OUTLINE =
  'M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5'

/** Path data of the lucide icon for a MIME type (no icon dependency). */
function getFileIconPath(type?: string): string {
  if (!type) return FILE_OUTLINE
  if (type === 'application/pdf' || type.includes('word'))
    return FILE_OUTLINE + 'M10 9H8M16 13H8M16 17H8'
  if (type.includes('spreadsheet') || type === 'text/csv')
    return FILE_OUTLINE + 'M8 13h2M14 13h2M8 17h2M14 17h2'
  if (type.startsWith('text/') || /javascript|json|xml$/.test(type))
    return FILE_OUTLINE + 'M10 12.5 8 15l2 2.5M14 12.5l2 2.5-2 2.5'
  if (type.startsWith('image/'))
    return 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM7 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21'
  return FILE_OUTLINE
}

type FileStripProps = {
  files: PromptAreaFile[]
  onRemove?: (file: PromptAreaFile) => void
  onClick?: (file: PromptAreaFile) => void
  className?: string
}

/** Threshold above which collapse activates automatically. */
const COLLAPSE_THRESHOLD = 3

/** Format bytes into a human-readable string. */
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

/** Extract a short extension label from a filename (e.g., "PDF", "CSV"). */
function getExtensionLabel(name: string): string | null {
  const dot = name.lastIndexOf('.')
  if (dot === -1 || dot === name.length - 1) return null
  return name.slice(dot + 1).toUpperCase()
}

function FileCard({
  file,
  compact,
  onRemove,
  onClick,
}: {
  file: PromptAreaFile
  compact: boolean
  onRemove?: (file: PromptAreaFile) => void
  onClick?: (file: PromptAreaFile) => void
}) {
  const ext = getExtensionLabel(file.name)
  const sizeStr = file.size != null ? formatFileSize(file.size) : null
  const { error } = file
  const meta = error || [ext, sizeStr].filter(Boolean).join(' · ')

  return (
    <div
      role="listitem"
      className={cn(
        'border-border relative flex flex-shrink-0 items-center gap-2 overflow-hidden rounded-lg border transition-colors',
        'hover:bg-accent',
        error && 'border-destructive',
        compact ? 'h-10 w-36 px-2' : 'h-14 w-48 px-3',
        onClick && 'cursor-pointer',
      )}
      title={error}
      onClick={() => onClick?.(file)}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={cn(
          'flex-shrink-0',
          error ? 'text-destructive' : 'text-muted-foreground',
          compact ? 'h-4 w-4' : 'h-5 w-5',
        )}>
        <path d={getFileIconPath(file.type)} />
      </svg>
      <div className="min-w-0 flex-1">
        <div
          className={cn('truncate font-medium', compact ? 'text-xs' : 'text-sm')}
          title={error ? undefined : file.name}>
          {file.name}
        </div>
        {meta && (error || !compact) && (
          <div
            className={cn(
              error ? 'text-destructive' : 'text-muted-foreground',
              compact ? 'sr-only' : 'truncate text-xs',
            )}>
            {meta}
          </div>
        )}
      </div>

      {!error && (
        <AttachmentState name={file.name} loading={file.loading} progress={file.progress} />
      )}

      {onRemove && <RemoveButton onClick={() => onRemove(file)} label={`Remove ${file.name}`} />}
    </div>
  )
}

export function FileStrip({ files, onRemove, onClick, className }: FileStripProps) {
  const [expanded, setExpanded] = useState(false)
  const popoverRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!expanded) return
    const handleClick = (e: MouseEvent) => {
      const target = e.target
      if (!(target instanceof Node)) return
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        !toggleRef.current?.contains(target)
      ) {
        setExpanded(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [expanded])

  if (files.length === 0) return null

  const collapsible = files.length > COLLAPSE_THRESHOLD
  const compact = collapsible
  const hiddenCount = files.length - COLLAPSE_THRESHOLD
  const visibleFiles = files.slice(0, COLLAPSE_THRESHOLD)

  return (
    <div className={cn('relative', className)}>
      <div className="flex flex-wrap gap-2" role="list" aria-label="Attached files">
        {(collapsible ? visibleFiles : files).map((file) => (
          <FileCard
            key={file.id}
            file={file}
            compact={compact}
            onRemove={onRemove}
            onClick={onClick}
          />
        ))}
        {collapsible && (
          <div role="listitem">
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className={cn(
                'prompt-area-button border-border text-muted-foreground hover:bg-accent flex flex-shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors',
                compact ? 'h-10 px-3 text-xs' : 'h-14 px-4 text-sm',
              )}>
              {expanded ? 'Show less' : `+${hiddenCount} more`}
            </button>
          </div>
        )}
      </div>

      {expanded && (
        <div
          ref={popoverRef}
          className={cn(
            'bg-popover border-border absolute bottom-full left-0 z-10 mb-2 max-h-48 overflow-y-auto rounded-lg border p-2 shadow-lg',
          )}>
          <div className="flex flex-wrap gap-2" role="list" aria-label="More attached files">
            {files.slice(COLLAPSE_THRESHOLD).map((file) => (
              <FileCard
                key={file.id}
                file={file}
                compact={compact}
                onRemove={onRemove}
                onClick={onClick}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
