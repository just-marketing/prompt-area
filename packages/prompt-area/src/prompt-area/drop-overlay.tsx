import { joinClasses } from './join-classes'
import { Icon } from './prompt-icon'

type DropOverlayProps = {
  label?: string
  className?: string
}

/** Covers a drop target while files are dragged over it. Never takes the drop itself. */
export function DropOverlay({ label = 'Drop files to attach', className }: DropOverlayProps) {
  return (
    <div
      aria-hidden="true"
      className={joinClasses(
        'pointer-events-none absolute z-20 flex items-center justify-center gap-2 overflow-hidden px-3',
        'border-primary/50 text-foreground border [border-style:dashed] text-sm font-medium [backdrop-filter:blur(4px)]',
        'transition-opacity motion-reduce:transition-none starting:opacity-0',
        className,
      )}
      style={{
        background:
          'color-mix(in srgb, color-mix(in srgb, var(--primary) 6%, var(--prompt-area-surface, var(--background))) 94%, transparent)',
      }}>
      <Icon
        path="M12 3v12M17 8l-5-5-5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"
        className="size-4 shrink-0"
      />
      <span className="truncate">{label}</span>
    </div>
  )
}
