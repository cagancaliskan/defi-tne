/* L — /admin (Admin › Health, Wave 5): the page band and the work list — one bordered
   container, a count row and a few 60px rows, then the muted rest line. Static ghost frame
   only: no figure, no zero, no copy, no shimmer. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      <div className="mb-6 h-[24px] w-[30%] max-w-[240px] border-b border-border" />
      <PageSkeleton rows={4} className="lg:max-w-[60rem]" />
    </div>
  )
}
