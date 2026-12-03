/* L — /[locale]/series (Prices), product.md §0. This page renders its own <Shell>, so — like the
   other self-Shell L boundaries in this app (`series/[id]/loading.tsx`, `method/loading.tsx`) —
   this one replaces the whole page while the render is in flight. The live page is one table:
   the "Prices" band with the newest publication day, then the published rows. The ghost is that
   shape and nothing more (no figure, no zero, no shimmer — motion rule: hover and focus only). */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      {/* the page band: the title, the day line and the rule that closes it */}
      <div aria-hidden className="mb-6 border-b border-border pb-4">
        <div className="h-[24px] w-[30%] max-w-[300px] border-b border-border" />
        <div className="mt-3 h-[10px] w-[18%] max-w-[180px] border-b border-border" />
      </div>
      {/* the published rows */}
      <PageSkeleton rows={6} />
    </div>
  )
}
