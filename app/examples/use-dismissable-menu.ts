import { useEffect, useEffectEvent, useRef } from 'react'

/**
 * Closes the open menu of an example on Escape, or on a press outside of the
 * element that gets the returned ref. One ref can wrap several menus.
 */
export function useDismissableMenu(isOpen: boolean, close: () => void) {
  const rootRef = useRef<HTMLDivElement>(null)
  const onClose = useEffectEvent(close)

  useEffect(() => {
    if (!isOpen) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [isOpen])

  return rootRef
}
