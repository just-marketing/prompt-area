/** Icon in the lucide defaults (no dependency), drawn as a single path. */
export function Icon({ path, fill = 'none' }: { path: string; fill?: string }) {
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
      className="size-4">
      <path d={path} />
    </svg>
  )
}
