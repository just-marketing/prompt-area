'use client'

/**
 * Covers an attachment to open it. The attachment around it handles the click.
 * Without a button there, phones give a tap on a thumbnail to its remove button.
 */
export function OpenButton({ name, title }: { name: string; title?: string }) {
  return (
    <button
      type="button"
      aria-label={`Open ${name}`}
      title={title}
      className="prompt-area-button absolute inset-0 cursor-pointer rounded-[inherit] -outline-offset-2"
    />
  )
}
