import { cn } from '@/lib/utils'

/** A page's visible questions and answers. Its structured data stays in the page. */
export function FaqSection({
  items,
  className,
}: {
  items: { question: string; answer: string }[]
  className?: string
}) {
  return (
    <section className={cn('flex flex-col gap-4', className)}>
      <h2 className="text-xl font-semibold">Frequently asked questions</h2>
      <div className="flex flex-col gap-4">
        {items.map((item) => (
          <div key={item.question} className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold">{item.question}</h3>
            <p className="text-muted-foreground text-sm leading-relaxed">{item.answer}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
