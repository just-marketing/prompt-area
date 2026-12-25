import type { Metadata } from 'next'
import { InstallTabs } from '@/components/docs/install-tabs'
import { DocsLead, DocsH2, DocsP } from '@/components/docs/docs-primitives'
import { DocsExample } from '@/components/docs/docs-example'
import { CompactPromptAreaExample, compactPromptAreaCode } from '@/app/examples'
import { SITE_URL } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Compact Prompt Area',
  description:
    'The Compact Prompt Area — a pill-shaped single-row input that expands downward on focus, with circular plus and submit buttons and a slot for extras like a microphone.',
  alternates: { canonical: `${SITE_URL}/docs/components/compact-prompt-area` },
}

export default function CompactPromptAreaPage() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Compact Prompt Area</h1>
      <DocsLead>
        A pill-shaped prompt input that expands downward on focus. Circular plus and submit buttons
        with a customizable slot for extras like a microphone. Independently installable.
      </DocsLead>

      <DocsH2 id="install">Install</DocsH2>
      <InstallTabs exportName="CompactPromptArea" block="compact-prompt-area" />

      <DocsH2 id="example">Example</DocsH2>
      <DocsExample
        id="demo"
        title="Demo"
        description="Compact single-row input with circular plus and submit buttons. Expands downward on focus with a microphone slot before the submit button."
        code={compactPromptAreaCode}>
        <CompactPromptAreaExample />
      </DocsExample>

      <DocsH2 id="files">Files</DocsH2>
      <DocsP>
        Set <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">onFilesAdd</code> to
        receive dropped and pasted files, as in the full Prompt Area.{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">createPromptArea</code> is
        for Prompt Area only.
      </DocsP>

      <DocsH2 id="stop">Stop button</DocsH2>
      <DocsP>
        Pass a <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">SendButton</code> as{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">submitButton</code> to show
        a stop button while an answer is on its way. With text in the input, the send button stays
        next to it, so that people can queue a message with{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">usePromptQueue</code>.
        Without <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">submitButton</code>{' '}
        the input keeps its own submit button, and your app doesn&apos;t download this one.
      </DocsP>
    </>
  )
}
