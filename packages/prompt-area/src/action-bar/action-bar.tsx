'use client'

import { forwardRef } from 'react'
import { joinClasses } from '@/registry/new-york/blocks/prompt-area/join-classes'
import type { ActionBarProps } from './types'

/**
 * ActionBar - A horizontal toolbar with left and right slots.
 *
 * Designed to sit below a text input (e.g., PromptArea) and stay
 * anchored via normal document flow. Place it as a sibling after
 * the input inside a shared wrapper.
 *
 * @example
 * ```tsx
 * <div className="rounded-lg border p-4">
 *   <PromptArea value={segments} onChange={setSegments} ... />
 *   <ActionBar
 *     left={
 *       <>
 *         <button><PlusCircle /></button>
 *         <button><AtSign /></button>
 *       </>
 *     }
 *     right={
 *       <>
 *         <button><Mic /></button>
 *         <button onClick={handleSubmit}><ArrowUp /></button>
 *       </>
 *     }
 *   />
 * </div>
 * ```
 */
export const ActionBar = /* @__PURE__ */ forwardRef<HTMLDivElement, ActionBarProps>(
  function ActionBar(
    {
      left,
      right,
      className,
      leftClassName,
      rightClassName,
      disabled = false,
      'aria-label': ariaLabel,
      'data-test-id': dataTestId,
    },
    ref,
  ) {
    return (
      <div
        ref={ref}
        role="toolbar"
        aria-label={ariaLabel ?? 'Action bar'}
        aria-disabled={disabled || undefined}
        data-test-id={dataTestId}
        className={joinClasses(
          'action-bar',
          '[:where(&)]:flex [:where(&)]:items-center [:where(&)]:justify-between [:where(&)]:gap-2 [:where(&)]:pt-2',
          disabled && '[:where(&)]:pointer-events-none [:where(&)]:opacity-50',
          className,
        )}>
        {left && (
          <div
            className={joinClasses(
              '[:where(&)]:flex [:where(&)]:items-center [:where(&)]:gap-1',
              leftClassName,
            )}>
            {left}
          </div>
        )}
        {right && (
          <div
            className={joinClasses(
              '[:where(&)]:ml-auto [:where(&)]:flex [:where(&)]:items-center [:where(&)]:gap-1',
              rightClassName,
            )}>
            {right}
          </div>
        )}
      </div>
    )
  },
)
