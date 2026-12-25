'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { OpenButton } from './open-button'
import { RemoveButton } from './remove-button'
import type { PromptAreaFile, UploadStatusProps } from './types'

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
  uploadStatus?: React.ComponentType<UploadStatusProps>
  className?: string
}

/** Threshold above which collapse activates automatically. */
const COLLAPSE_THRESHOLD = 3

/** Format bytes into a human-readable string. */
function formatFileSize(bytes: number): string {
  let unit = 0
  while (bytes >= 1024 && unit < 3) {
    bytes /= 1024
    unit++
  }
  return `${unit ? bytes.toFixed(1) : bytes} ${['B', 'KB', 'MB', 'GB'][unit]}`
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
  uploadStatus: UploadStatus,
}: {
  file: PromptAreaFile
  compact: boolean
  onRemove?: (file: PromptAreaFile) => void
  onClick?: (file: PromptAreaFile) => void
  uploadStatus?: React.ComponentType<UploadStatusProps>
}) {
  const ext = getExtensionLabel(file.name)
  const sizeStr = file.size != null ? formatFileSize(file.size) : null
  const meta = [ext, sizeStr].filter(Boolean).join(' · ')
  const iconClass = cn('text-muted-foreground flex-shrink-0', compact ? 'h-4 w-4' : 'h-5 w-5')
  const details = !compact && meta && (
    <div className="text-muted-foreground truncate text-xs">{meta}</div>
  )

  return (
    <div
      role="listitem"
      className={cn(
        'border-border relative box-border flex flex-shrink-0 items-center gap-2 overflow-hidden rounded-lg border transition-colors',
        'hover:bg-accent',
        compact ? 'h-10 w-40 px-2' : 'h-14 w-52 px-3',
        onRemove && 'pr-6',
        onClick && 'cursor-pointer',
      )}
      onClick={() => onClick?.(file)}>
      {file.loading && !file.error ? (
        <div
          className={cn(
            iconClass,
            'box-border animate-spin rounded-full border-2 border-current border-t-transparent',
          )}
        />
      ) : (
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
          className={iconClass}>
          <path d={getFileIconPath(file.type)} />
        </svg>
      )}
      <div className="min-w-0 flex-1">
        <div
          className={cn('truncate font-medium', compact ? 'text-xs' : 'text-sm')}
          title={file.name}>
          {file.name}
        </div>
        {UploadStatus ? (
          <UploadStatus kind="file" name={file.name} progress={file.progress} error={file.error}>
            {details}
          </UploadStatus>
        ) : (
          details
        )}
      </div>

      {onClick && <OpenButton name={file.name} title={file.error || file.name} />}
      {onRemove && <RemoveButton onClick={() => onRemove(file)} label={`Remove ${file.name}`} />}
    </div>
  )
}

export function FileStrip({ files, onRemove, onClick, uploadStatus, className }: FileStripProps) {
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
  const renderCards = (shown: PromptAreaFile[]) =>
    shown.map((file) => (
      <FileCard
        key={file.id}
        file={file}
        compact={collapsible}
        onRemove={onRemove}
        onClick={onClick}
        uploadStatus={uploadStatus}
      />
    ))

  return (
    <div className={cn('relative', className)}>
      <div className="flex flex-wrap gap-2" role="list" aria-label="Attached files">
        {renderCards(files.slice(0, COLLAPSE_THRESHOLD))}
        {collapsible && (
          <div role="listitem">
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="prompt-area-button border-border text-muted-foreground hover:bg-accent flex h-10 flex-shrink-0 cursor-pointer items-center justify-center rounded-lg border px-3 text-xs transition-colors">
              {expanded ? 'Show less' : `+${files.length - COLLAPSE_THRESHOLD} more`}
            </button>
          </div>
        )}
      </div>

      {expanded && (
        <div
          ref={popoverRef}
          className="bg-popover border-border absolute bottom-full left-0 z-10 mb-2 max-h-48 overflow-y-auto rounded-lg border p-2 shadow-lg">
          <div className="flex flex-wrap gap-2" role="list" aria-label="More attached files">
            {renderCards(files.slice(COLLAPSE_THRESHOLD))}
          </div>
        </div>
      )}
    </div>
  )
}
