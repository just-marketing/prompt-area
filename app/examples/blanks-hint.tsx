import type { PromptBlanks } from 'prompt-area'

const Tab = () => <kbd className="rounded border px-1 font-sans">Tab</kbd>

/** Says what to do next with the blanks. Goes into an element with the class `group/composer`. */
export function BlanksHint({ blanks: { names, active } }: { blanks: PromptBlanks }) {
  if (names.length === 0) return null
  return (
    <span className="text-foreground/70 text-xs">
      {active === null ? (
        <>
          {names.length} {names.length === 1 ? 'blank' : 'blanks'} to fill in
          <span className="pointer-fine:group-focus-within/composer:hidden">
            : pick one and type
          </span>
          <span className="hidden pointer-fine:group-focus-within/composer:inline">
            , <Tab /> for the next
          </span>
        </>
      ) : (
        <>
          Type to fill in <strong className="text-foreground font-medium">{active}</strong>
          {names.length === 1 ? (
            ', then send'
          ) : (
            <span className="pointer-coarse:hidden">
              , <Tab /> for the next
            </span>
          )}
        </>
      )}
    </span>
  )
}
