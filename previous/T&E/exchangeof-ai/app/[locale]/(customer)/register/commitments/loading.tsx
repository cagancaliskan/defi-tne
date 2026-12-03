/* L — /register/commitments, product.md §0 (W3-L1, 26 Sep 2026). The page's own shape with nothing in
   it: the header band (the views are tabs in its row), the one chart's region, and the five-column table
   (register/commitments/page.tsx). The page's own measure. Static — no figure, no zero, no
   shimmer. */
import { GhostChart, GhostHeader, GhostTable } from '@/components/register/ghost'

export default function Loading() {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className="wrap py-8">
      <GhostHeader />
      <GhostChart className="mb-6 min-h-[236px]" />
      <GhostTable rows={7} />
    </div>
  )
}
