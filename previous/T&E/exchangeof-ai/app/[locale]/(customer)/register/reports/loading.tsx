/* L — /register/reports, product.md §0 (W3-L5, 26 Sep 2026). The page's own shape with nothing in it:
   the header band, the one sentence, the one table of reports and weekly summaries, and the
   closed Alerts fold (register/reports/page.tsx). The document measure, as the page. Static — no
   figure, no zero, no shimmer. */
import { GhostHeader, GhostTable } from '@/components/register/ghost'

export default function Loading() {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className="wrap py-8">
      <GhostHeader />
      <div className="mb-4 h-[12px] w-[50%] max-w-[440px] border-b border-border" />
      <GhostTable rows={6} />
      <div className="mt-4 h-10 border-t border-border" />
    </div>
  )
}
