import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { StrictMode } from 'react'
import { PromptArea } from '../prompt-area'
import { BLUR_DELAY_MS } from '../use-prompt-area-events'
import type { Segment } from '../types'

// ---------------------------------------------------------------------------
// autoGrow height syncs are coalesced into one requestAnimationFrame callback
// per frame. Each sync is a forced reflow (height:auto → read scrollHeight →
// height:px), so several inputs inside one frame must produce exactly one
// measurement, and unmounting must cancel a pending one.
// ---------------------------------------------------------------------------

describe('autoGrow rAF coalescing', () => {
  const defaultProps = {
    value: [] as Segment[],
    onChange: vi.fn(),
  }

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function instrumentScrollHeight(editor: HTMLElement): { count: () => number } {
    let reads = 0
    Object.defineProperty(editor, 'scrollHeight', {
      configurable: true,
      get() {
        reads++
        return 180
      },
    })
    return { count: () => reads }
  }

  it('measures once per frame no matter how many inputs arrive', () => {
    render(<PromptArea {...defaultProps} autoGrow />)
    const editor = screen.getByRole('textbox')
    const reads = instrumentScrollHeight(editor)

    // Focus performs its one synchronous expand measurement and the
    // focus-driven effect schedules a rAF sync.
    fireEvent.focus(editor)
    const afterFocus = reads.count()
    expect(afterFocus).toBe(1)

    // Three inputs in the same frame: no synchronous measurements…
    fireEvent.input(editor)
    fireEvent.input(editor)
    fireEvent.input(editor)
    expect(reads.count()).toBe(afterFocus)

    // …and flushing the frame runs exactly one coalesced measurement.
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    expect(reads.count()).toBe(afterFocus + 1)

    // A quiet next frame measures nothing.
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    expect(reads.count()).toBe(afterFocus + 1)
  })

  it('cancels a pending measurement on unmount', () => {
    const { unmount } = render(<PromptArea {...defaultProps} autoGrow />)
    const editor = screen.getByRole('textbox')
    const reads = instrumentScrollHeight(editor)

    fireEvent.focus(editor)
    fireEvent.input(editor)
    const beforeUnmount = reads.count()

    unmount()
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    expect(reads.count()).toBe(beforeUnmount)
  })

  it('keeps measuring under StrictMode double-mount (guard is not latched by cleanup)', () => {
    render(
      <StrictMode>
        <PromptArea {...defaultProps} autoGrow />
      </StrictMode>,
    )
    const editor = screen.getByRole('textbox')
    const reads = instrumentScrollHeight(editor)

    fireEvent.focus(editor)
    fireEvent.input(editor)
    const before = reads.count()
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    // The pending-rAF cleanup of the StrictMode remount must not leave the
    // scheduler thinking a frame is still pending.
    expect(reads.count()).toBeGreaterThan(before)
  })

  it('stays closed when a measurement was pending as the focus left', () => {
    render(<PromptArea {...defaultProps} autoGrow minHeight={24} />)
    const editor = screen.getByRole('textbox')
    instrumentScrollHeight(editor)

    act(() => editor.focus())
    act(() => vi.advanceTimersToNextFrame())
    expect(editor.style.height).toBe('180px')

    act(() => editor.blur())
    act(() => vi.advanceTimersByTime(BLUR_DELAY_MS - 1))
    fireEvent.input(editor)
    act(() => vi.advanceTimersByTime(1))
    act(() => vi.advanceTimersToNextFrame())
    expect(editor.style.height).toBe('24px')
  })

  it('does not measure at all while blurred', () => {
    render(<PromptArea {...defaultProps} autoGrow />)
    const editor = screen.getByRole('textbox')
    const reads = instrumentScrollHeight(editor)

    fireEvent.input(editor)
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    expect(reads.count()).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// The height:auto step lays out the whole prompt twice. Once the editor sits at
// its max-height with overflowing content, scrollHeight is already the content
// height and the step must be skipped. jsdom has no layout, so model one: the
// box is the inline height clamped to the cap, and like a real scroll box,
// scrollHeight never reports less than the box.
// ---------------------------------------------------------------------------

describe('autoGrow at the max-height cap', () => {
  const CAP = 300

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'],
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function modelLayout(editor: HTMLElement, resolvedMaxHeight = `${CAP}px`) {
    const layout = { content: 1000, transitioningHeight: undefined as number | undefined }
    let autoMeasures = 0
    const boxHeight = () => {
      const inline = editor.style.height
      const wanted =
        inline === 'auto' ? layout.content : (layout.transitioningHeight ?? parseFloat(inline))
      return Math.min(wanted, CAP)
    }
    Object.defineProperty(editor, 'clientHeight', { configurable: true, get: boxHeight })
    Object.defineProperty(editor, 'scrollHeight', {
      configurable: true,
      get() {
        if (editor.style.height === 'auto') autoMeasures++
        return Math.max(layout.content, boxHeight())
      },
    })
    const original = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = original(el, pseudo)
      if (el !== editor) return style
      return Object.create(style, {
        height: { value: `${boxHeight()}px` },
        maxHeight: { value: resolvedMaxHeight },
      }) as CSSStyleDeclaration
    })
    return { layout, autoMeasures: () => autoMeasures }
  }

  function renderFocusedAtCap(resolvedMaxHeight?: string) {
    render(<PromptArea value={[]} onChange={vi.fn()} autoGrow />)
    const editor = screen.getByRole('textbox')
    const model = modelLayout(editor, resolvedMaxHeight)
    fireEvent.focus(editor)
    nextFrame()
    expect(editor.style.height).toBe('1000px')
    return { editor, ...model }
  }

  function nextFrame() {
    act(() => {
      vi.advanceTimersToNextFrame()
    })
  }

  function input(editor: HTMLElement) {
    fireEvent.input(editor)
    nextFrame()
  }

  it('skips the height:auto measurement but still stores the content height', () => {
    const { editor, layout, autoMeasures } = renderFocusedAtCap()
    const before = autoMeasures()

    layout.content = 1020
    input(editor)

    expect(autoMeasures()).toBe(before)
    // Stored so the editor grows into the space if the window gets taller.
    expect(editor.style.height).toBe('1020px')
  })

  it('eases height only for the collapse on blur, not on every new line', () => {
    const { editor } = renderFocusedAtCap()
    expect(editor.style.transition).not.toMatch(/(^|, )height/)
    expect(editor.style.transition).toContain('min-height 240ms')

    fireEvent.blur(editor)
    act(() => {
      vi.runAllTimers()
    })
    expect(editor.style.height).toBe('80px')
    expect(editor.style.transition).toMatch(/^height 150ms/)
  })

  it('shrinks as soon as the content drops below the cap', () => {
    const { editor, layout } = renderFocusedAtCap()

    layout.content = 120
    input(editor)

    expect(editor.style.height).toBe('120px')
  })

  it('measures fully while the height transition is still below the cap', () => {
    const { editor, layout, autoMeasures } = renderFocusedAtCap()
    const before = autoMeasures()

    layout.transitioningHeight = 200
    input(editor)

    expect(autoMeasures()).toBe(before + 1)
  })

  it('measures fully when max-height does not resolve to pixels', () => {
    const { editor, autoMeasures } = renderFocusedAtCap('50%')
    const before = autoMeasures()

    input(editor)

    expect(autoMeasures()).toBe(before + 1)
  })
})
