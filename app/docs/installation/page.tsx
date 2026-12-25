import type { Metadata } from 'next'
import Link from 'next/link'
import { CodeBlock } from '@/components/code-block'
import { PackageManagerTabs } from '@/components/package-manager-tabs'
import { InstallPromptBox } from '@/components/install-prompt-box'
import { DocsLead, DocsP, DocsH2, Callout } from '@/components/docs/docs-primitives'

const SITE_URL = 'https://prompt-area.com'

export const metadata: Metadata = {
  title: 'Installation',
  description:
    'Install Prompt Area as an npm package (npm install prompt-area) or from the shadcn registry with a single command. Zero extra dependencies — just React and your existing Tailwind/shadcn setup.',
  alternates: { canonical: `${SITE_URL}/docs/installation` },
}

// HowTo structured data for the install flow — eligible for rich results and
// commonly surfaced verbatim in AI answers and voice assistants.
function howToSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'Install Prompt Area in a React project',
    description:
      'Add the Prompt Area React component to your project as an npm package or from the shadcn registry. Zero extra dependencies.',
    totalTime: 'PT2M',
    tool: [
      { '@type': 'HowToTool', name: 'npm' },
      { '@type': 'HowToTool', name: 'shadcn CLI' },
      { '@type': 'HowToTool', name: 'npx' },
    ],
    supply: [{ '@type': 'HowToSupply', name: 'A React project (Next.js, Vite, or similar)' }],
    step: [
      {
        '@type': 'HowToStep',
        name: 'Install as an npm package',
        text: "Run pnpm add prompt-area (or npm install prompt-area / yarn add prompt-area), then import { PromptArea } from 'prompt-area' and import 'prompt-area/styles.css'. No Tailwind setup required.",
        url: `${SITE_URL}/docs/installation#npm`,
      },
      {
        '@type': 'HowToStep',
        name: 'Or install from the shadcn registry',
        text: 'Run pnpm dlx shadcn@latest add https://prompt-area.com/r/prompt-area.json (or npx shadcn@latest add ...) to copy the PromptArea component, its types, the usePromptAreaState hook, trigger presets, and segment helpers into your project.',
        url: `${SITE_URL}/docs/installation#install`,
      },
      {
        '@type': 'HowToStep',
        name: 'Add companion components',
        text: 'Optionally install Action Bar, Status Bar, Compact Prompt Area, or Chat Prompt Layout from the same registry to compose a full chat input.',
        url: `${SITE_URL}/docs/installation#companion-components`,
      },
    ],
  }
}

export default function InstallationPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howToSchema()) }}
      />
      <h1 className="text-3xl font-bold tracking-tight">Installation</h1>
      <DocsLead>
        Prompt Area installs two ways from the same source: as an npm package, or through the shadcn
        registry. Use npm for a versioned dependency; use shadcn to copy the source into your
        project and own it.
      </DocsLead>

      <DocsH2 id="npm">Install as an npm package</DocsH2>
      <PackageManagerTabs add="prompt-area" />
      <DocsP>
        Import the component and the prebuilt stylesheet. The stylesheet is self-contained, so no
        Tailwind setup is required:
      </DocsP>
      <CodeBlock
        lang="tsx"
        code={`'use client'
import { PromptArea } from 'prompt-area'
import 'prompt-area/styles.css'`}
      />
      <DocsP>
        Everything is exported from the package — components, the{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">usePromptAreaState</code>{' '}
        hook, trigger presets, segment helpers, and types. If you run Tailwind yourself, import{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
          prompt-area/tailwind.css
        </code>{' '}
        instead for token-level theming.
      </DocsP>
      <DocsP>
        The package bundles zero runtime dependencies: the class-merging helper{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">cn</code> (shadcn&apos;s
        drop-in replacement for{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">clsx</code> +{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">tailwind-merge</code>) is a
        peer dependency so it dedupes with the copy most projects already have. npm, pnpm and bun
        install it automatically; with yarn (or if your setup skips peers), add it yourself:{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
          yarn add prompt-area cn
        </code>
        .
      </DocsP>

      <DocsH2 id="features">Download only the features you use</DocsH2>
      <DocsP>
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">PromptArea</code> comes
        with every feature, in 19.4 kB of JavaScript (brotli, without React). To download less,
        build your own, starting at 11.9 kB, from{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">prompt-area/core</code>{' '}
        with the features your app needs, once and outside of any component:
      </DocsP>
      <CodeBlock
        lang="tsx"
        code={`'use client'
import { createPromptArea } from 'prompt-area/core'
import { markdown, suggestions } from 'prompt-area/features'

const PromptArea = createPromptArea({ markdown, suggestions })`}
      />
      <DocsP>
        The features are{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">markdown</code>,{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">richPaste</code> (pasting
        from web pages, needs markdown),{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">suggestions</code> (the
        list for dropdown triggers),{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">attachments</code>,{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">links</code> and{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">animatedPlaceholder</code>.
        Without any of them, the editor still has chips, callback and launch triggers, undo, copy
        and paste, auto-grow, and submit. This applies to the npm package only.
      </DocsP>

      <DocsH2 id="prerequisites">Prerequisites for the shadcn registry</DocsH2>
      <DocsP>
        The shadcn route expects a React project using Tailwind CSS and shadcn/ui. If you do not
        have shadcn set up yet, run{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
          npx shadcn@latest init
        </code>{' '}
        first.
      </DocsP>

      <DocsH2 id="install">Install from the shadcn registry</DocsH2>
      <PackageManagerTabs dlx="shadcn@latest add https://prompt-area.com/r/prompt-area.json" />
      <DocsP>
        This adds the{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">PromptArea</code> component
        along with its types, the{' '}
        <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">usePromptAreaState</code>{' '}
        hook, trigger presets, and segment helpers.
      </DocsP>

      <DocsH2 id="companion-components">Companion components</DocsH2>
      <DocsP>Each companion is independently installable from the same registry:</DocsP>
      <CodeBlock
        lang="bash"
        code={`# Action Bar — toolbar with attach, mic, send
npx shadcn@latest add https://prompt-area.com/r/action-bar.json

# Status Bar — contextual info bar (model, branch, ...)
npx shadcn@latest add https://prompt-area.com/r/status-bar.json

# Compact Prompt Area — pill-shaped expanding input
npx shadcn@latest add https://prompt-area.com/r/compact-prompt-area.json

# Chat Prompt Layout — full-height chat layout
npx shadcn@latest add https://prompt-area.com/r/chat-prompt-layout.json`}
      />

      <DocsH2 id="install-with-ai">Install with an AI agent</DocsH2>
      <DocsP>
        Prompt Area ships machine-readable docs at{' '}
        <a
          href="/llms-full.txt"
          className="text-foreground font-medium underline underline-offset-4">
          /llms-full.txt
        </a>
        . Copy this prompt into your coding agent (Claude Code, Cursor, Codex, …) — it reads the
        docs, installs Prompt Area (npm by default, or the shadcn registry if you ask for it), and
        wires it into your app, replacing any existing chat input or scaffolding a new one:
      </DocsP>
      <InstallPromptBox />

      <Callout>
        Next:{' '}
        <Link
          href="/docs/quick-start"
          className="text-foreground font-medium underline underline-offset-4">
          Quick Start
        </Link>{' '}
        — render your first input with state, mentions, and commands.
      </Callout>
    </>
  )
}
