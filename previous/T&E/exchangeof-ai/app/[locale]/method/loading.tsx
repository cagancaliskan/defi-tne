/* L — /[locale]/method, product.md §0. This page renders its own <Shell>, so — like the
   other self-Shell L boundaries in this app (`series/[id]/loading.tsx`) — this one replaces
   the whole page while the render is in flight. The live page is now a document: a
   <PageHeader> band, a sticky contents rail (one row per `METHOD_SECTIONS` anchor) beside
   a column of ten <Panel> sections. The skeleton mirrors that shape — a short header block,
   then the same two-column split — rather than a data table (no figure, no zero, no
   shimmer — motion rule: hover and focus only). */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      <PageSkeleton rows={2} className="mb-6" />
      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <PageSkeleton rows={10} />
        <PageSkeleton rows={10} />
      </div>
    </div>
  )
}
