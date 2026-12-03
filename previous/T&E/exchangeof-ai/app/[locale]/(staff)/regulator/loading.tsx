/* L — /regulator (product.md §0 "L"; §1.8 read-only landing): the five-tile market summary
   — now the same left-ruled <StatTile> shape the register skeleton uses (register/loading.tsx)
   — then five <Panel>-wrapped tables. Static ghost frame only — no figure, no chip, no
   shimmer. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      <div className="grid grid-cols-1 gap-6">
        <div aria-busy="true" aria-hidden="true">
          <div className="mb-3 border-b border-border pb-1.5">
            <div className="h-[14px] w-[26%] max-w-[190px] border-b border-border" />
          </div>
          <div className="grid grid-cols-2 gap-y-5 md:grid-cols-5">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="border-l border-border pr-3 pl-3">
                <span className="block h-[10px] w-[70%] max-w-[140px] border-b border-border" />
                <span className="mt-2 block h-[22px] w-[60%] max-w-[110px] font-sans text-footnote tabular-nums text-muted-foreground">—</span>
              </div>
            ))}
          </div>
        </div>
        <PageSkeleton rows={4} />
        <PageSkeleton rows={4} />
        <PageSkeleton rows={3} />
        <PageSkeleton rows={3} />
        <PageSkeleton rows={3} />
      </div>
    </div>
  )
}
