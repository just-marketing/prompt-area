'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { SkinLogo } from '@/components/skin-logo'
import { skinsNavigation } from '@/lib/skins-navigation'

// Sticky section nav for /skins. Each link jumps to a skin's section and the
// active one tracks scroll position — modeled on the docs table-of-contents.
export function SkinsSidebar() {
  const [activeId, setActiveId] = useState('')

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id)
        }
      },
      { rootMargin: '0px 0px -75% 0px', threshold: 0.1 },
    )
    for (const item of skinsNavigation) {
      const el = document.getElementById(item.id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [])

  return (
    <nav aria-label="Skins" className="flex flex-col gap-3 pb-8">
      <h2 className="text-muted-foreground text-xs font-medium tracking-wider uppercase">Skins</h2>
      <ul className="flex flex-col gap-1">
        {skinsNavigation.map((item) => {
          const isActive = activeId === item.id
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className={cn(
                  'flex items-center gap-2.5 rounded-md py-1.5 text-sm transition-colors',
                  isActive
                    ? 'text-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground',
                )}>
                <SkinLogo id={item.id} aria-hidden className="size-4 shrink-0" />
                {item.label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
