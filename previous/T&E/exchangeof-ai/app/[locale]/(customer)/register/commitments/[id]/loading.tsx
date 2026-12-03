/* L — /register/commitments/[id], product.md §0 (W3-L2, 26 Sep 2026; w3-register.md §4.2). The
   record's own shape with nothing in it, in its one column of at most 960 px: the header band, the
   status sentence, the usage chart (200 px), the terms in two groups, and six closed fold rows of
   40 px under a hairline each (register/commitments/[id]/page.tsx). Static — no figure, no zero,
   no shimmer. */
import { GhostChart, GhostHeader, GhostRule } from '@/components/register/ghost'

const TERM_ROWS = 7
const FOLDS = 6

function GhostTerms() {
  return (
    <div>
      <div className="mb-2 h-[14px] w-[30%] max-w-[160px] border-b border-border" />
      {Array.from({ length: TERM_ROWS }, (_, i) => (
        <div key={i} className="grid gap-1 py-2.5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
          <span className="h-[12px] w-[70%] border-b border-border" />
          <span className="h-[12px] w-[50%] border-b border-border" />
        </div>
      ))}
    </div>
  )
}

export default function Loading() {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className="wrap py-8">
      <GhostHeader />
      <div className="max-w-[60rem]">
        <div className="mb-8 h-[14px] w-[56%] max-w-[520px] border-b border-border" />
        <div className="mb-8">
          <GhostRule />
          <GhostChart />
        </div>
        <div className="mb-8">
          <GhostRule />
          <div className="grid gap-x-8 gap-y-6 xl:grid-cols-2">
            <GhostTerms />
            <GhostTerms />
          </div>
        </div>
        {Array.from({ length: FOLDS }, (_, i) => (
          <div key={i} className="flex h-10 items-center justify-between border-t border-border">
            <span className="h-[12px] w-[24%] max-w-[180px] border-b border-border" />
            <span className="h-[12px] w-[18%] max-w-[140px] border-b border-border" />
          </div>
        ))}
      </div>
    </div>
  )
}
