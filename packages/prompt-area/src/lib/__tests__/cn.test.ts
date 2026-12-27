import { describe, expect, it } from 'vitest'
import { cn as fullMerger } from 'cn'
import { cn } from '../cn'

// The roots of the components that use `cn`.
const COMPONENTS = {
  SendButton:
    'prompt-area-button flex size-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90',
  'SendButton as a stop button':
    'prompt-area-button flex size-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:pointer-events-none disabled:opacity-50 bg-muted text-foreground hover:bg-accent',
  DictationControls:
    'prompt-area-button text-muted-foreground hover:bg-accent hover:text-foreground flex size-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:pointer-events-none disabled:opacity-50',
  RequestPicker:
    'prompt-area-button border-border hover:bg-accent flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors disabled:pointer-events-none disabled:opacity-50',
  PromptRequestInput:
    'prompt-request-input border-border bg-background relative rounded-2xl border p-2 shadow-xs',
  PromptRequest:
    'prompt-question border-border bg-background text-foreground mb-2 rounded-xl border p-2 text-sm [overflow-wrap:anywhere] shadow-xs',
  PromptQueue:
    'prompt-queue border-border bg-muted text-foreground mx-3 rounded-t-xl border border-b-0 p-1.5 text-sm',
}

const OVERRIDES = `
  block hidden grid inline-flex table-cell table-fixed contents flex-1 flex-col flex-wrap flex-initial
  static absolute sticky line-clamp-2 sr-only
  p-0 p-4 p-[3px] p-(--gap) px-2 px-0.5 py-1 pt-3 pl-2 ps-2 m-0 mx-auto -mx-2 mb-0 mt-2 mb-[1rem]
  size-8 size-[3rem] w-full w-1/2 w-fit h-10 h-dvh h-lg min-w-0 max-h-10 shrink grow basis-0
  gap-1 gap-x-2 gap-[3px] items-start items-baseline justify-between justify-items-center self-end
  text-xs text-base text-2xl text-[14px] text-[1.2em] text-[length:var(--x)] text-sm/6
  text-red-500 text-[red] text-[#fff] text-(--x) text-[var(--x)] text-inherit text-black/50
  text-left text-center text-wrap text-ellipsis text-shadow-sm leading-6 font-bold
  bg-red-500 bg-[#fff] bg-(--x) bg-transparent bg-black/20 bg-cover bg-none bg-center bg-[url:var(--x)]
  bg-linear-to-r bg-[linear-gradient(red,blue)] bg-clip-text bg-blend-multiply
  border border-0 border-2 border-[3px] border-t border-b-2 border-y-0 border-x-2 border-none
  border-dashed border-red-500 border-[red] border-(--x) border-t-red-500 border-transparent
  border-collapse border-spacing-2
  rounded rounded-none rounded-lg rounded-[4px] rounded-t-lg rounded-b-none rounded-tl-md
  shadow shadow-none shadow-lg shadow-[0_1px_red] shadow-(--x) shadow-red-500 shadow-black/20
  transition transition-none transition-[width] transition-discrete duration-300 ease-in
  cursor-default pointer-events-auto opacity-50 opacity-[.3] z-10 overflow-hidden ring-2 outline-none
  [overflow-wrap:normal] [padding:3px] app-class p-root flexible border-app
`
  .trim()
  .split(/\s+/)

const MODIFIERS = ['', 'hover:', 'disabled:', 'dark:hover:', '!', 'hover:!', 'data-[state=open]:']

describe('cn', () => {
  it.each(Object.entries(COMPONENTS))(
    'lets an app override %s as a full merger does',
    (_, base) => {
      for (const modifier of MODIFIERS) {
        for (const override of OVERRIDES) {
          const className = modifier + override
          expect(cn(base, className), className).toBe(fullMerger(base, className))
        }
      }
    },
  )

  it('leaves out conditions that are off', () => {
    expect(cn('a', false, undefined, null, '', 'b')).toBe('a b')
    expect(cn()).toBe('')
  })
})
