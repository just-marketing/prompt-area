import { cn } from '@/lib/utils'

type DropOverlayProps = {
  label?: string
  className?: string
}

/** Covers a drop target while files are dragged over it. Never takes the drop itself. */
export function DropOverlay({ label = 'Drop files to attach', className }: DropOverlayProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute z-20 flex items-center justify-center gap-2 overflow-hidden px-3',
        'border-primary/50 text-foreground border border-dashed text-sm font-medium backdrop-blur-xs',
        'transition-opacity duration-150 motion-reduce:transition-none starting:opacity-0',
        className,
      )}
      style={{
        background:
          'color-mix(in srgb, color-mix(in srgb, var(--primary) 6%, var(--prompt-area-surface, var(--background))) 94%, transparent)',
      }}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4 shrink-0">
        <path d="M12 3v12M17 8l-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      </svg>
      <span className="truncate">{label}</span>
    </div>
  )
}
