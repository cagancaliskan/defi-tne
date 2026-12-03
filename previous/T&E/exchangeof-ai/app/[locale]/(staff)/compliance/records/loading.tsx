/* L — /compliance/records (the W6-C0 stub, W6-L2 builds the page): the page band and a table's ghost rows.
   Static ghost only: no figure, no zero, no copy, no shimmer. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      <div className="mb-6 h-[24px] w-[30%] max-w-[240px] border-b border-border" />
      <PageSkeleton rows={5} className="lg:max-w-[60rem]" />
    </div>
  )
}
