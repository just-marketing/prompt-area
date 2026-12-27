/**
 * Joins class names without looking for conflicts, which `cn` does at 1 kB for the npm
 * package. An app's `className` still wins where the component writes its own classes
 * with `[:where(&)]:`, because those have no specificity. States such as `hover:` can't
 * be written that way, so an optional part that has them on its root uses `cn`.
 * Everything that `PromptArea` loads uses this function.
 */
export const joinClasses = (...names: (string | false | null | undefined)[]): string =>
  names.filter(Boolean).join(' ')

/** Whether a `className` sets the text size. The line height has to go with it. */
export const setsTextSize = (className?: string): boolean =>
  /(^|\s)text-((base|lg|\w?(xs|sm|xl))\b|[[(](\d|\.|length|calc|clamp|m[ia][nx]\())/.test(
    className!,
  )
