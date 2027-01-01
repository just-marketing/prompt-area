import { useEffect, type RefObject } from 'react'

/** Whether something between the touched element and the dialog can scroll by itself. */
function canScroll(target: EventTarget | null, dialog: HTMLElement) {
  for (
    let el = target instanceof Element ? target : null;
    el && dialog.contains(el);
    el = el.parentElement
  ) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
      return true
    }
  }
  return false
}

/**
 * Keeps the page still while a dialog is open. Hiding the overflow is not
 * enough on iOS, where a drag on a dialog can still move the page behind it.
 * Give scrolling parts of the dialog `overscroll-contain`.
 */
export function useScrollLock(dialogRef: RefObject<HTMLElement | null>, isOpen = true) {
  useEffect(() => {
    const dialog = dialogRef.current
    if (!isOpen || !dialog) return
    const { style, clientWidth } = document.documentElement
    const { overflow, scrollbarGutter } = style
    // Keeps the space of the scrollbar, so the page does not jump sideways.
    if (window.innerWidth > clientWidth) style.scrollbarGutter = 'stable'
    style.overflow = 'hidden'

    const onTouchMove = (e: TouchEvent) => {
      // Zooming the page, and moving around in it once zoomed, stays possible.
      if (e.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1) return
      // The controls of a video need their drags.
      if (e.target instanceof HTMLVideoElement || canScroll(e.target, dialog)) return
      if (e.cancelable) e.preventDefault()
    }
    dialog.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      dialog.removeEventListener('touchmove', onTouchMove)
      style.overflow = overflow
      style.scrollbarGutter = scrollbarGutter
    }
  }, [dialogRef, isOpen])
}
