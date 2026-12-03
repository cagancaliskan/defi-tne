/* L — /index/series/[id], shaped like the page (A6 §6.15): the page band (the title, the act beside
   it), the head (the one full figure and one line under it), the chart plate, Today's value, the
   published days and the folds' rules. Static, no figure, no zero, no shimmer (product.md §0).

   No crumb line above the title and no stat strip: the shell draws the breadcrumb (M4, 23 Sep
   2026) and the page has had no tile strip since Wave 6, so either ghost would be a shape the page
   never draws (debt register #22, Round 4 · Part 2). A skeleton follows its page. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      {/* the page band: the h1, the act's slot at the far end, and the rule that closes it */}
      <div className="mb-6 flex items-end justify-between gap-6 border-b border-border pb-4">
        <div className="h-[24px] w-[42%] max-w-[420px] border-b border-border" />
        <div className="h-[32px] w-[180px] r border border-dashed border-border" />
      </div>
      {/* the head: the value's slot (a frame, never a number) and the one line under it */}
      <div className="flex flex-col gap-3">
        <div className="h-[30px] w-[200px] r border border-dashed border-border" />
        <div className="h-[10px] w-[34%] max-w-[300px] border-b border-border" />
      </div>
      {/* the chart plate: a framed block, no plotted line — a ghost must not imply a value */}
      <div className="mt-8 r border border-dashed border-border px-4 py-5">
        <div className="h-[220px] border-b border-l border-border" />
      </div>
      {/* Today's value, then the published days */}
      <PageSkeleton rows={2} className="mt-8" />
      <PageSkeleton rows={6} className="mt-8" />
      {/* the folds: one rule each */}
      <div className="mt-8 flex flex-col divide-y divide-border border-t border-border">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="py-4">
            <div className="h-[10px] w-[24%] max-w-[220px] border-b border-border" />
          </div>
        ))}
      </div>
    </div>
  )
}
