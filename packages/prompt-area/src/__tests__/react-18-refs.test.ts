import { describe, it, expect } from 'vitest'
import { ActionBar, ChatPromptLayout, CompactPromptArea, PromptArea, StatusBar } from '..'
import { createPromptArea } from '../core'

// React 18 drops the `ref` of a plain function component, with only a warning in
// development. The tests run on React 19, where both kinds receive it, so check
// the kind of component instead.
describe('refs in React 18', () => {
  it.each(
    Object.entries({
      ActionBar,
      ChatPromptLayout,
      CompactPromptArea,
      PromptArea,
      StatusBar,
      'createPromptArea()': createPromptArea(),
    }),
  )('%s can receive a ref', (_name, component) => {
    expect(component).toHaveProperty('$$typeof', Symbol.for('react.forward_ref'))
  })
})
