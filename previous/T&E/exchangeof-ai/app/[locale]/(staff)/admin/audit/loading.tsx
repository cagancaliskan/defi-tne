/* L — /admin/audit (product.md §0 "L"; §1.8): three tables (chain verification,
   barrier-crossing attempts, impersonations) become three stacked <PageSkeleton> blocks —
   no figure, no chip, no shimmer. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      <div className="grid grid-cols-1 gap-6">
        <PageSkeleton rows={3} />
        <PageSkeleton rows={3} />
        <PageSkeleton rows={3} />
      </div>
    </div>
  )
}
