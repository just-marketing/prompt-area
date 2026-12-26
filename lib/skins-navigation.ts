import type { SkinLogoId } from '@/components/skin-logo'

// Single source of truth for the /skins sidebar. Each entry pairs a skin's
// section id (the anchor used by both the <section id> and the sidebar link)
// with its display label. Ordered to match the sections on the page.

export type SkinNavItem = { id: SkinLogoId; label: string }

export const skinsNavigation: SkinNavItem[] = [
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'claude', label: 'Claude' },
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'perplexity', label: 'Perplexity' },
  { id: 'juma', label: 'Juma' },
]
