/* L — /index/series. The page band above the series-definitions table, one row per series.
   Static ghost frame, no figure, no zero (product.md §0).

   The band is the title and the rule that closes it, and nothing above the title: the shell draws
   the breadcrumb (M4, 23 Sep 2026), so a ghost of one would be a line the page never draws (debt
   register #22, Round 4 · Part 2). A skeleton follows its page. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      {/* the page band: the h1 and the rule that closes it */}
      <div className="mb-6 border-b border-border pb-4">
        <div className="h-[24px] w-[42%] max-w-[420px] border-b border-border" />
      </div>
      <PageSkeleton rows={6} />
    </div>
  )
}
