export type FileLimits = {
  /** Allowed types, written as for `<input accept>`: `'image/*,.pdf,text/csv'`. */
  accept?: string
  /** Largest allowed size of one file, in bytes. */
  maxSize?: number
  /** How many files may be attached in total. */
  maxFiles?: number
}

export type RejectedFile = {
  file: File
  /** The limit it breaks: `accept`, `maxSize` or `maxFiles`. */
  reason: keyof FileLimits
}

export function matchesAccept(
  { name, type }: { name: string; type: string },
  accept: string,
): boolean {
  const rules = accept.split(',').flatMap((rule) => rule.trim().toLowerCase() || [])
  if (rules.length === 0) return true
  return rules.some((rule) => {
    if (rule.startsWith('.')) return name.toLowerCase().endsWith(rule)
    if (rule === '*/*') return true
    if (rule.endsWith('/*')) return type.toLowerCase().startsWith(rule.slice(0, -1))
    return type.toLowerCase() === rule
  })
}

/**
 * Splits the files from `onFilesAdd` into those within the limits and those to
 * tell the user about. It reads the name, type and size that the browser
 * reports, so check uploads on the server as well.
 *
 * @param attached How many files are attached already, counted for `maxFiles`.
 *
 * @example
 * ```tsx
 * onFilesAdd={(added) => {
 *   const { accepted, rejected } = checkFiles(added, { accept: 'image/*,.pdf', maxFiles: 5 }, files.length)
 *   upload(accepted)
 *   if (rejected.length > 0) toast(`${rejected[0].file.name} can't be attached`)
 * }}
 * ```
 */
export function checkFiles(
  files: File[],
  { accept, maxSize, maxFiles }: FileLimits,
  attached = 0,
): { accepted: File[]; rejected: RejectedFile[] } {
  const accepted: File[] = []
  const rejected: RejectedFile[] = []
  for (const file of files) {
    if (accept !== undefined && !matchesAccept(file, accept)) {
      rejected.push({ file, reason: 'accept' })
    } else if (maxSize !== undefined && file.size > maxSize) {
      rejected.push({ file, reason: 'maxSize' })
    } else if (maxFiles !== undefined && attached + accepted.length >= maxFiles) {
      rejected.push({ file, reason: 'maxFiles' })
    } else {
      accepted.push(file)
    }
  }
  return { accepted, rejected }
}
