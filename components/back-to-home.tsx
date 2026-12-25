import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

/** The link back to the homepage, at the top of the pages around it. */
export function BackToHome() {
  return (
    <Link
      href="/"
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors">
      <ArrowLeft className="size-3.5" />
      Back to Prompt Area
    </Link>
  )
}
