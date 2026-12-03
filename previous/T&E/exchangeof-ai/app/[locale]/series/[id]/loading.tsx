/* L — /[locale]/series/[id]: the series' name and code, then the headline Panel — for an
   entitled reader the Simple chart (the four-line headline block over the plot), for everyone
   else today's value with its two count rows — then the rank mix. The boundary cannot know which
   reader is waiting, so the ghost is the shape they share: the band, a headline block, a plot's
   height, and the mix. This page renders its own <Shell>, so — like the other L boundaries in
   this app — this one replaces the whole page while the render is in flight (product.md §0: no
   figure, no zero, static). Technical draws its own skeleton inside the workspace
   (components/charts/technical/skeleton.tsx) once the page is here. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      {/* the page band: the name, the code line and the rule that closes it */}
      <div aria-hidden className="mb-6 border-b border-border pb-4">
        <div className="h-[24px] w-[42%] max-w-[420px] border-b border-border" />
        <div className="mt-3 h-[10px] w-[24%] max-w-[240px] border-b border-border" />
      </div>
      {/* the headline block, then the plot's own height (220px on a phone, 260px from md) */}
      <PageSkeleton rows={3} />
      <div aria-hidden className="mt-4 h-[220px] rounded-md border border-dashed border-border md:h-[260px]" />
      {/* the rank mix */}
      <PageSkeleton rows={3} className="mt-8" />
    </div>
  )
}
