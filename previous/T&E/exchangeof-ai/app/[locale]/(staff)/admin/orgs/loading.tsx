/* L — /admin/orgs (product.md §0 "L"; §1.8): the tenant table (name, org type, KYB tier,
   jurisdiction, members). One <PageSkeleton> block — no figure, no chip, no shimmer. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      <PageSkeleton rows={6} />
    </div>
  )
}
