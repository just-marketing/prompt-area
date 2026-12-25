'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, Maximize2, Sparkles, X } from 'lucide-react'
import { INSTALL_PROMPT } from '@/lib/install-prompt'
import { useScrollLock } from '@/lib/use-scroll-lock'
import { track, type AnalyticsEventMap } from '@/lib/analytics'
import { cn } from '@/lib/utils'

type PromptLocation = AnalyticsEventMap['install_prompt_copied']['location']

const TOOLBAR_BTN =
  'text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors'

const ICON_BTN =
  'text-muted-foreground hover:text-foreground hover:bg-muted inline-flex size-7 shrink-0 items-center justify-center rounded-md transition-colors'

// Bare icon button for the compact row — no padding box, so the row height is
// governed by its 20px text line and matches the npm / shadcn command boxes
// (no layout shift when switching tabs).
const COMPACT_ICON_BTN = 'text-muted-foreground hover:text-foreground shrink-0 transition-colors'

/** Copy the canonical install prompt to the clipboard, with copied-state feedback. */
function useCopyPrompt(location: PromptLocation) {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(() => {
    navigator.clipboard?.writeText(INSTALL_PROMPT).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
      track('install_prompt_copied', { location })
    })
  }, [location])
  return { copied, copy }
}

/** Text Copy button (icon + label) for the full preview toolbar and the dialog. */
function CopyButton({
  className = TOOLBAR_BTN,
  location,
}: {
  className?: string
  location: PromptLocation
}) {
  const { copied, copy } = useCopyPrompt(location)
  return (
    <button type="button" onClick={copy} className={className} aria-label="Copy the install prompt">
      {copied ? (
        <>
          <Check className="size-3.5 text-green-600 dark:text-green-400" />
          Copied
        </>
      ) : (
        <>
          <Copy className="size-3.5" />
          Copy
        </>
      )}
    </button>
  )
}

/**
 * Copyable "install with an AI agent" prompt. Expand opens the full canonical
 * INSTALL_PROMPT in a centered modal (rendered through a portal so it isn't
 * clipped by the box or anchored to a transformed ancestor, and the page layout
 * stays put). Closes on Escape, backdrop click, or the close button.
 *
 * `compact` renders a single row sized to match the npm / shadcn command boxes,
 * so the three install tabs line up; the default renders a scrollable preview
 * (used on the docs Installation page, where there's room). Used by the install
 * tabs and the docs Installation page.
 */
export function InstallPromptBox({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const overlayRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  useScrollLock(overlayRef, open)
  const { copied, copy } = useCopyPrompt('compact')

  // The full-preview variant lives in the docs; the compact variant in the
  // install tabs. Track which surface an expand came from.
  const expandLocation: 'compact' | 'preview' = compact ? 'compact' : 'preview'
  const expand = () => {
    track('install_prompt_expanded', { location: expandLocation })
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    dialogRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <>
      {compact ? (
        <div
          className={cn(
            'bg-muted/50 flex items-center gap-3 rounded-lg border px-4 py-3',
            className,
          )}>
          <Sparkles className="text-muted-foreground size-4 shrink-0" />
          <span className="text-foreground min-w-0 flex-1 truncate text-xs leading-5">
            Prompt for Claude Code, Cursor &amp; Codex
          </span>
          <button
            type="button"
            onClick={expand}
            className={COMPACT_ICON_BTN}
            aria-haspopup="dialog"
            aria-label="Expand the install prompt">
            <Maximize2 className="size-4" />
          </button>
          <button
            type="button"
            onClick={copy}
            className={COMPACT_ICON_BTN}
            aria-label="Copy the install prompt">
            {copied ? (
              <Check className="size-4 text-green-600 dark:text-green-400" />
            ) : (
              <Copy className="size-4" />
            )}
          </button>
        </div>
      ) : (
        <div className={cn('bg-muted/50 overflow-hidden rounded-lg border', className)}>
          <div className="flex items-center justify-end gap-1 border-b px-2 py-1.5">
            <button
              type="button"
              onClick={expand}
              className={TOOLBAR_BTN}
              aria-haspopup="dialog"
              aria-label="Expand the install prompt">
              <Maximize2 className="size-3.5" />
              Expand
            </button>
            <CopyButton location="preview" />
          </div>
          <pre className="text-foreground max-h-24 [scrollbar-width:thin] overflow-auto px-4 py-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
            {INSTALL_PROMPT}
          </pre>
        </div>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={overlayRef}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="presentation"
            onClick={() => setOpen(false)}>
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" aria-hidden="true" />
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Install Prompt Area with an AI agent"
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              className="bg-background relative z-10 flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border shadow-2xl outline-none">
              <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                <h2 className="text-sm font-semibold">Install with an AI agent</h2>
                <div className="flex items-center gap-1">
                  <CopyButton location="dialog" />
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className={ICON_BTN}
                    aria-label="Close">
                    <X className="size-4" />
                  </button>
                </div>
              </div>
              <pre className="text-foreground flex-1 [scrollbar-width:thin] overflow-auto overscroll-contain px-5 py-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {INSTALL_PROMPT}
              </pre>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
