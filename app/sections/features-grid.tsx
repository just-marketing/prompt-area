'use client'

import {
  AtSign,
  Type,
  RotateCcw,
  Paperclip,
  PanelBottom,
  Moon,
  Keyboard,
  Puzzle,
  History,
  Feather,
  Save,
  CloudUpload,
} from 'lucide-react'
import { Reveal } from '@/components/reveal'

// How far off-screen a card starts. The clip wrapper hides this travel, so the
// card appears to enter from the section's edge.
const OFFSET = 220

const FEATURES = [
  {
    icon: AtSign,
    title: 'Trigger-Based Chips',
    description:
      'Type @, /, or # to invoke mentions, commands, and tags that resolve into structured chips. Group suggestions under headings, such as People and Files.',
  },
  {
    icon: Type,
    title: 'Markdown, Code & Rich Paste',
    description:
      'Bold, italic, lists, code, and auto-linked URLs render live as you type. Paste from Word, Slack, Notion, or Google Docs and it converts to clean markdown.',
  },
  {
    icon: RotateCcw,
    title: 'Undo & Redo',
    description:
      'Full history stack with Ctrl+Z / Ctrl+Shift+Z. Every action is tracked and reversible.',
  },
  {
    icon: Paperclip,
    title: 'Drop or Paste Any File',
    description:
      'Files and screenshots attach by drop, paste, or button, with thumbnails, loading states, and remove buttons built in.',
  },
  {
    icon: History,
    title: 'Recall Earlier Prompts',
    description:
      'Press the up arrow in an empty input to bring back what you sent before, chips included.',
  },
  {
    icon: Save,
    title: 'Saved Drafts',
    description:
      'Add one hook, and an unsent prompt is still there after a reload, chips included. Keep one draft per chat.',
  },
  {
    icon: CloudUpload,
    title: 'Upload Progress & Limits',
    description:
      'Show progress and errors on each file, turn away files that are too large or the wrong type, and attach a very long paste as a file. All opt-in.',
  },
  {
    icon: Feather,
    title: 'Only the Features You Use',
    description:
      'The full editor is 20.6 kB. Build your own from the parts you need, starting at 12.6 kB (brotli, without React).',
  },
  {
    icon: PanelBottom,
    title: 'Action Bar',
    description:
      'A toolbar component with left and right slots that pairs with PromptArea for a complete chat input.',
  },
  {
    icon: Moon,
    title: 'Dark Mode Ready',
    description:
      'Full light and dark theme support via CSS variables. Adapts automatically to your app\u2019s theme.',
  },
  {
    icon: Keyboard,
    title: 'Accessible by Default',
    description:
      'ARIA labels, keyboard navigation, screen reader announcements, and focus management built in.',
  },
  {
    icon: Puzzle,
    title: 'npm or shadcn Registry',
    description:
      'Add the npm package, or copy the source into your project and own it. No extra dependencies.',
  },
]

export function FeaturesGrid() {
  // Cards converge from the section's edges to the center, row by row, as you
  // scroll: the left column slides in from the left, the right column from the
  // right. Each card triggers its own scroll reveal (rather than one group
  // stagger), so the two cards sharing a row — which cross the trigger line at
  // the same moment — animate together and meet in the middle. When the grid
  // collapses to a single column on mobile, the alternating left/right origin
  // turns into a gentle zig-zag instead of breaking.
  return (
    // overflow-x-clip so a card's off-screen starting position never adds a
    // horizontal scrollbar while it travels in.
    <div className="overflow-x-clip">
      <div className="grid gap-3 sm:grid-cols-2">
        {FEATURES.map((feature, i) => (
          // Even index → left column → enter from the left; odd → from the right.
          <Reveal
            key={feature.title}
            lift={false}
            x={i % 2 === 0 ? -OFFSET : OFFSET}
            className="flex items-start gap-3 rounded-lg border p-4">
            <div className="bg-muted shrink-0 rounded-md p-2">
              <feature.icon className="size-4" />
            </div>
            <div>
              <div className="text-sm font-medium">{feature.title}</div>
              <div className="text-muted-foreground text-xs">{feature.description}</div>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  )
}
