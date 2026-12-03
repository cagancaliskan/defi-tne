/* L — /provider/record, product.md §0 "L"; §1.7: the read-only record — days-to-consent
   (median/p10/p90/n, consented/refused counts), refused-in-writing classes, failed
   executions, and the offer-ladder rungs — four stacked blocks. Static ghost frame only —
   no figure, no zero, no shimmer. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      <PageSkeleton rows={4} />
      <PageSkeleton rows={3} className="mt-6" />
      <PageSkeleton rows={3} className="mt-6" />
      <PageSkeleton rows={3} className="mt-6" />
    </div>
  )
}
