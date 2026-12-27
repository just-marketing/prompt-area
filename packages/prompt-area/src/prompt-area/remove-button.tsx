import { joinClasses } from './join-classes'

type RemoveButtonProps = {
  onClick: () => void
  label: string
  className?: string
}

export function RemoveButton({ onClick, label, className }: RemoveButtonProps) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className={joinClasses(
        'prompt-area-button absolute top-1 right-1 grid h-4.5 w-4.5 cursor-pointer place-items-center',
        // Takes clicks a little outside the circle too.
        'before:absolute before:-inset-1',
        'rounded-full bg-black/60 text-white hover:bg-black/80 dark:bg-white/60 dark:text-black dark:hover:bg-white/80',
        'transition-colors',
        className,
      )}
      aria-label={label}>
      <svg
        width="10"
        height="10"
        viewBox="0 0 10 10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round">
        <line x1="2.75" y1="2.75" x2="7.25" y2="7.25" />
        <line x1="7.25" y1="2.75" x2="2.75" y2="7.25" />
      </svg>
    </button>
  )
}
