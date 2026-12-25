import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { AppShell } from '@/components/app-shell'
import { SiteFooter } from '@/components/site-footer'
import { Analytics } from '@/components/analytics'
import { PostHogProvider } from '@/components/posthog-provider'

const geistSans = localFont({
  src: './fonts/GeistVF.woff2',
  variable: '--font-geist-sans',
  weight: '100 900',
})

const geistMono = localFont({
  src: './fonts/GeistMonoVF.woff2',
  variable: '--font-geist-mono',
  weight: '100 900',
})

const SITE_URL = 'https://prompt-area.com'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Prompt Area — shadcn Chat Input for React with @Mentions & /Commands',
    template: '%s | Prompt Area',
  },
  description:
    'The shadcn AI chat input for React: a zero-dependency textarea with @mentions, /commands, #tags, inline markdown, and file attachments. Install from npm or the shadcn registry — a modern react-mentions alternative for LLM chat interfaces.',
  keywords: [
    'shadcn chat input',
    'shadcn AI input',
    'AI chat textarea react',
    'react prompt input component',
    'react slash commands input',
    'react-mentions alternative',
    'react mentions component',
    'textarea with tags',
    'textarea with prompts',
    'prompt textarea component',
    'rich text input for AI',
    'mention textarea React',
    'tag textarea React',
    'shadcn textarea component',
    'prompt input component',
    'contentEditable React',
    'AI chat input',
    'LLM prompt input',
    'shadcn registry',
    'react textarea mentions',
    'react textarea tags',
    'prompt area',
  ],
  authors: [{ name: 'Juma Labs', url: 'https://github.com/just-marketing' }],
  creator: 'Juma Labs',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: 'Prompt Area',
    title: 'Prompt Area — shadcn Chat Input for React with @Mentions & /Commands',
    description:
      'The shadcn AI chat input for React: a zero-dependency textarea with @mentions, /commands, #tags, inline markdown, and file attachments. Install from npm or the shadcn registry.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Prompt Area — shadcn Chat Input for React',
    description:
      'Zero-dependency React textarea with @mentions, /commands, #tags & file attachments. A modern react-mentions alternative for AI chat interfaces.',
  },
  alternates: {
    canonical: SITE_URL,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large' as const,
      'max-snippet': -1,
    },
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link rel="help" type="text/plain" href="/llms.txt" title="LLM Documentation" />
        <link
          rel="alternate"
          type="text/plain"
          href="/llms-full.txt"
          title="LLM Documentation (Full)"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches);if(d)document.documentElement.classList.add('dark')}catch(e){}})()`,
          }}
        />
        {/* Scroll reveals (components/reveal.tsx) hide content until an
            IntersectionObserver marks it visible — without JS that never
            happens, so force everything visible. */}
        <noscript>
          <style>{`[data-reveal='scroll']{opacity:1 !important;transform:none !important}`}</style>
        </noscript>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'SoftwareApplication',
                  name: 'Prompt Area',
                  applicationCategory: 'DeveloperApplication',
                  operatingSystem: 'Any',
                  description:
                    'The best React textarea component for AI chat interfaces. A production-grade contentEditable rich text input with @mentions, /commands, #tags, inline markdown, file attachments, and companion layout components. Zero extra dependencies.',
                  url: SITE_URL,
                  downloadUrl: `${SITE_URL}/r/prompt-area.json`,
                  codeRepository: 'https://github.com/just-marketing/prompt-area',
                  programmingLanguage: ['TypeScript', 'React'],
                  runtimePlatform: 'Next.js',
                  license: 'https://opensource.org/licenses/MIT',
                  featureList: [
                    '@mentions with dropdown suggestions',
                    '/slash commands anywhere or only at the start of a line',
                    'Suggestions grouped under headings',
                    '#hashtag triggers with auto-resolve',
                    'Inline markdown (bold, italic, lists, code, URLs)',
                    'File and image attachments by drop, paste, or button',
                    'Recall of earlier prompts with the up arrow',
                    'Smaller custom builds with only the features you use',
                    'Undo/redo with 100-entry history stack',
                    'Dark mode via CSS variables',
                    'ARIA accessibility and keyboard navigation',
                    'IME support for Chinese, Japanese, Korean input',
                    'Copy and paste that keeps chips on the same page',
                    'Zero extra dependencies — from npm or the shadcn registry',
                  ],
                  author: {
                    '@type': 'Organization',
                    name: 'Juma Labs',
                    url: 'https://jumalabs.ai',
                    sameAs: ['https://github.com/just-marketing'],
                  },
                  offers: {
                    '@type': 'Offer',
                    price: '0',
                    priceCurrency: 'USD',
                  },
                },
                {
                  '@type': 'Organization',
                  name: 'Juma Labs',
                  url: 'https://jumalabs.ai',
                  sameAs: ['https://github.com/just-marketing'],
                  description:
                    'An AI workspace for marketing teams. Formerly known as Team-GPT. Creators of the Prompt Area open-source component.',
                },
                {
                  '@type': 'FAQPage',
                  mainEntity: [
                    {
                      '@type': 'Question',
                      name: 'What is the best React textarea component for AI chat?',
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Prompt Area is a production-grade React textarea built specifically for AI chat interfaces. It combines @mentions, /commands, #tags, inline markdown, and file attachments in a single component with zero extra dependencies. It installs with one command, from npm or the shadcn registry, and includes companion components like Action Bar, Status Bar, and Chat Prompt Layout.',
                      },
                    },
                    {
                      '@type': 'Question',
                      name: 'How does Prompt Area compare to Tiptap and Lexical?',
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Prompt Area is purpose-built for prompt and chat inputs with zero dependencies, while Tiptap (ProseMirror-based, 3+ deps) and Lexical (plugin-based, 2+ deps) are general-purpose editor frameworks. Choose Tiptap or Lexical for full document editing with collaborative features. Choose Prompt Area for a lightweight, ready-to-use chat input with mentions, commands, tags, and file attachments.',
                      },
                    },
                    {
                      '@type': 'Question',
                      name: 'How do I add @mentions to a React textarea?',
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Install Prompt Area from npm (npm install prompt-area) or the shadcn registry (npx shadcn@latest add https://prompt-area.com/r/prompt-area.json). Then configure a trigger with char "@" and mode "dropdown" to enable @mentions with search and dropdown suggestions. Prompt Area also supports /commands and #tags using the same trigger system.',
                      },
                    },
                    {
                      '@type': 'Question',
                      name: 'Does Prompt Area work with Next.js and shadcn/ui?',
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Yes. Prompt Area works in Next.js and other React projects. The npm package ships its own stylesheet, so Tailwind is optional. In a shadcn/ui project you can instead add it from the shadcn registry, which copies the source into your project and uses your theme.',
                      },
                    },
                    {
                      '@type': 'Question',
                      name: 'What are the best alternatives to react-mentions?',
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Prompt Area is the best alternative to react-mentions if you need more than basic @mentions. It adds /slash commands, #hashtag tags, inline markdown formatting, file and image attachments, undo/redo, and companion components like Action Bar and Chat Prompt Layout — all with zero extra dependencies.',
                      },
                    },
                  ],
                },
              ],
            }),
          }}
        />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <PostHogProvider>
          {/* No Suspense around the shell: a root-level boundary turns the
              whole page body into a hidden deferred streaming segment whenever
              anything inside suspends, which blocks first paint until the full
              HTML has parsed. Anything that suspends must bring its own local
              boundary (e.g. the homepage hero demo). */}
          <AppShell>
            {children}
            <SiteFooter />
          </AppShell>
          <Analytics />
        </PostHogProvider>
      </body>
    </html>
  )
}
