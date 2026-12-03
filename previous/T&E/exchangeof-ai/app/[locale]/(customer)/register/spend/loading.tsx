/* L — /register/spend, product.md §0 (W3-L4, 26 Sep 2026). The page's own shape with nothing in it:
   the header band (the two views are tabs in its row), the one sentence and the one table of at most nine rows
   (register/spend/page.tsx). The document measure, as the page. Static — no figure, no zero, no
   shimmer. */
import { GhostHeader, GhostTable } from '@/components/register/ghost'

export default function Loading() {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className="wrap py-8">
      <GhostHeader />
      <div className="mb-4 h-[12px] w-[60%] max-w-[520px] border-b border-border" />
      <GhostTable rows={8} />
    </div>
  )
}
