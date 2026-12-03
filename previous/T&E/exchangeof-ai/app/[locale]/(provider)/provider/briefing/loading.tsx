/* L — /provider/briefing, product.md §0 "L"; §1.7: the summary line (contributors, max
   tenant share), then the anonymised stranding curve as one tile per expiry month. Static
   ghost frame only — no figure, no zero, no shimmer. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      <PageSkeleton rows={2} />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="r border border-dashed border-border px-4 py-4">
            <div className="mb-3 h-[10px] w-[60%] border-b border-border" />
            <div className="h-[24px] w-[40%] border-b border-border" />
          </div>
        ))}
      </div>
    </div>
  )
}
