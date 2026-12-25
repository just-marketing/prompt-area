'use client'

import { forwardRef } from 'react'
import type { PromptAreaFeatures } from '../prompt-area/features'
import { PromptAreaCore } from '../prompt-area/prompt-area'
import type { PromptAreaHandle, PromptAreaProps } from '../prompt-area/types'

/** Props that do nothing without their feature, so leaving it out removes them from the types. */
type FeatureProps = {
  markdown: 'markdown' | 'markdownHeadings' | 'normalizeBullets'
  links: 'onLinkClick'
  attachments:
    | 'images'
    | 'imagePosition'
    | 'onImageRemove'
    | 'onImageClick'
    | 'files'
    | 'filePosition'
    | 'onFileRemove'
    | 'onFileClick'
    | 'onFilesAdd'
    | 'dropLabel'
    | 'uploadStatus'
}

export type CorePromptAreaProps<Features extends PromptAreaFeatures> = Omit<
  PromptAreaProps,
  FeatureProps[Exclude<keyof FeatureProps, keyof Features>]
> &
  ('animatedPlaceholder' extends keyof Features ? unknown : { placeholder?: string }) & {
    ref?: React.Ref<PromptAreaHandle>
  }

/**
 * Builds a PromptArea with only the features it is given, so an app doesn't
 * download the rest. Call it once, outside of any component.
 *
 * Without features it is still a complete text editor: chips, `callback` and
 * `launch` triggers, undo, copy and paste, auto-grow, and submit.
 *
 * @example
 * ```tsx
 * import { createPromptArea } from 'prompt-area/core'
 * import { links, markdown } from 'prompt-area/features'
 *
 * const PromptArea = createPromptArea({ markdown, links })
 * ```
 */
export function createPromptArea<Features extends PromptAreaFeatures = Record<never, never>>(
  features: Features = {} as Features,
) {
  return forwardRef<PromptAreaHandle, PromptAreaProps>(function PromptArea(props, ref) {
    return <PromptAreaCore {...props} handleRef={ref} features={features} />
  }) as unknown as (props: CorePromptAreaProps<Features>) => React.ReactElement
}
