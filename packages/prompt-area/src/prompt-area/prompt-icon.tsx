export const ARROW_UP = 'm5 12 7-7 7 7M12 19V5'
export const X = 'M18 6 6 18M6 6l12 12'
export const CHECK = 'M20 6 9 17l-5-5'

type IconProps = {
  path: string
  fill?: string
  className?: string
}

/** Icon in the lucide defaults (no dependency), drawn as a single path. */
export function Icon({ path, fill = 'none', className }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill={fill}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ?? 'size-4'}>
      <path d={path} />
    </svg>
  )
}
