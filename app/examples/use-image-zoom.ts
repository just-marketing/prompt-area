import { useCallback, useEffect, useRef, useState } from 'react'

type Point = { x: number; y: number }

const MAX_SCALE = 6
const DOUBLE_TAP_SCALE = 2.5
const DOUBLE_TAP_MS = 300
/** Fingers and mice move a little during a tap. */
const TAP_SLOP = 8

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/**
 * Zooms an image with a pinch, a double tap or the wheel, and moves it with a
 * drag. The page itself does not zoom, so it works where a browser or an app
 * turns that off. The stage needs `touch-action: none`, with the image in its center.
 */
export function useImageZoom() {
  const stageRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const view = useRef({ scale: 1, x: 0, y: 0 })
  const pointers = useRef(new Map<number, Point>())
  const start = useRef<Point>({ x: 0, y: 0 })
  /** Whether the last press was more than a single tap or click. */
  const isGesture = useRef(false)
  const lastTap = useRef({ time: -Infinity, x: 0, y: 0 })
  const [isZoomed, setIsZoomed] = useState(false)

  /** Zooms to `scale`, and moves what is at `from` to `to`. Both are in client coordinates. */
  const zoom = useCallback((scale: number, from?: Point, to = from) => {
    const stage = stageRef.current
    const image = imageRef.current
    if (!stage || !image) return
    const box = stage.getBoundingClientRect()
    const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    const next = clamp(scale, 1, MAX_SCALE)
    const place = (axis: 'x' | 'y', imageSize: number, stageSize: number) => {
      const before = (from ?? center)[axis] - center[axis]
      const after = (to ?? center)[axis] - center[axis]
      const offset = after - ((before - view.current[axis]) / view.current.scale) * next
      // The image can't be moved past its own edges.
      const room = Math.max(0, (imageSize * next - stageSize) / 2)
      return clamp(offset, -room, room)
    }
    const x = place('x', image.offsetWidth, box.width)
    const y = place('y', image.offsetHeight, box.height)
    view.current = { scale: next, x, y }
    image.style.transform = `translate(${x}px, ${y}px) scale(${next})`
    setIsZoomed(next > 1)
  }, [])

  const toggle = (at?: Point) => zoom(view.current.scale > 1 ? 1 : DOUBLE_TAP_SCALE, at)

  useEffect(() => {
    const stage = stageRef.current
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      // A pinch on a trackpad arrives as a wheel with small steps and `ctrlKey`.
      const speed = e.ctrlKey ? 0.01 : 0.002
      zoom(view.current.scale * Math.exp(-e.deltaY * speed), { x: e.clientX, y: e.clientY })
    }
    // Turning the phone changes the size of the image.
    const onResize = () => zoom(1)
    stage?.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('resize', onResize)
    return () => {
      stage?.removeEventListener('wheel', onWheel)
      window.removeEventListener('resize', onResize)
    }
  }, [zoom])

  /** The middle of the fingers, and how far apart they are. */
  const measure = () => {
    const [a, b = a] = pointers.current.values()
    return {
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.hypot(a.x - b.x, a.y - b.y),
    }
  }

  const stageProps = {
    ref: stageRef,
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || pointers.current.size > 1) return
      // Touches always stay with the element where they started.
      if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId)
      const point = { x: e.clientX, y: e.clientY }
      if (pointers.current.size === 0) {
        start.current = point
        isGesture.current = false
      } else {
        isGesture.current = true
      }
      pointers.current.set(e.pointerId, point)
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!pointers.current.has(e.pointerId)) return
      const before = measure()
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const after = measure()
      const moved = Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y)
      if (moved > TAP_SLOP) isGesture.current = true
      const ratio = before.distance > 0 ? after.distance / before.distance : 1
      zoom(view.current.scale * ratio, before.middle, after.middle)
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!pointers.current.delete(e.pointerId) || isGesture.current) return
      const { time, x, y } = lastTap.current
      const isDouble =
        e.timeStamp - time < DOUBLE_TAP_MS && Math.hypot(e.clientX - x, e.clientY - y) < 30
      if (isDouble) {
        toggle({ x: e.clientX, y: e.clientY })
        // The click that follows may land outside the smaller image. It must not close the viewer.
        isGesture.current = true
      }
      lastTap.current = {
        time: isDouble ? -Infinity : e.timeStamp,
        x: e.clientX,
        y: e.clientY,
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      pointers.current.delete(e.pointerId)
    },
  }

  /** Whether a click is on the free space around the image, and not the end of a drag or a double tap. */
  const isOutside = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const box = imageRef.current?.getBoundingClientRect()
    if (!box || isGesture.current) return false
    return clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom
  }

  return { stageProps, imageRef, isZoomed, toggle, isOutside }
}
