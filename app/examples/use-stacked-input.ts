import { useEffect, useRef, useState } from 'react'

/**
 * Lets a one-row composer move its buttons to a row below the text. `stacked`
 * turns on when the text wraps to a second line, and off when the input is
 * empty again. It doesn't turn off when the text fits on one line, because the
 * wider input can fit text that the one-row layout can't.
 */
export function useStackedInput(isEmpty: boolean, lineHeight: number) {
  const inputRef = useRef<HTMLDivElement>(null)
  const [wrapped, setWrapped] = useState(false)
  if (isEmpty && wrapped) setWrapped(false)

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    const observer = new ResizeObserver(() => {
      if (input.clientHeight > lineHeight * 1.5) setWrapped(true)
    })
    observer.observe(input)
    return () => observer.disconnect()
  }, [lineHeight])

  return { inputRef, stacked: wrapped && !isEmpty }
}
