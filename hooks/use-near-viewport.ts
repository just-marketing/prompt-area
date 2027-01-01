import { useEffect, useRef, useState } from 'react'

/**
 * Says when an element is about to scroll into view, and stays true from then on.
 * Mount a heavy example only then: its code stays off the critical path and its
 * markup out of the initial HTML. The margin is wide enough that the example is
 * usually interactive by the time it is on the screen.
 */
export function useNearViewport<T extends Element>() {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: '600px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return [ref, near] as const
}
