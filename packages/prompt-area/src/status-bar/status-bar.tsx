'use client'

import { forwardRef } from 'react'
import { joinClasses, setsTextSize } from '@/registry/new-york/blocks/prompt-area/join-classes'
import type { StatusBarProps } from './types'

/**
 * StatusBar - A horizontal bar with left and right slots.
 *
 * Designed to sit above or below a text input (e.g., PromptArea) to
 * display contextual information. Place it as a sibling before or
 * after the input inside a shared wrapper.
 *
 * @example
 * ```tsx
 * <div className="rounded-lg border">
 *   <StatusBar
 *     left={<span>prompt-area</span>}
 *     right={<span>Default</span>}
 *   />
 *   <PromptArea value={segments} onChange={setSegments} ... />
 * </div>
 * ```
 */
export const StatusBar = /* @__PURE__ */ forwardRef<HTMLDivElement, StatusBarProps>(
  function StatusBar(
    {
      left,
      right,
      className,
      disabled = false,
      'aria-label': ariaLabel,
      'data-test-id': dataTestId,
    },
    ref,
  ) {
    return (
      <div
        ref={ref}
        role="group"
        aria-label={ariaLabel ?? 'Status bar'}
        aria-disabled={disabled || undefined}
        data-test-id={dataTestId}
        className={joinClasses(
          'status-bar',
          '[:where(&)]:flex [:where(&)]:items-center [:where(&)]:justify-between [:where(&)]:gap-2 [:where(&)]:px-3 [:where(&)]:py-1.5',
          !setsTextSize(className) && '[:where(&)]:text-xs',
          disabled && '[:where(&)]:pointer-events-none [:where(&)]:opacity-50',
          className,
        )}>
        {left && <div className="flex items-center gap-1.5">{left}</div>}
        {right && <div className="ml-auto flex items-center gap-1.5">{right}</div>}
      </div>
    )
  },
)
