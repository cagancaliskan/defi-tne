/* L — /waitlist ("Your request") (21 Oct 2026). The page reads while it renders, and its interim frame came from
   app/[locale]/loading.tsx, the tree-wide fallback. That fallback is gone: as a Suspense boundary over the whole locale
   tree it made Next commit 200 before a missing page could say 404, so every mistyped address answered 200
   (tests/perimeter/loading-states.test.ts). This file keeps the frame this page already showed, in its own directory.
   Decoration only: `aria-hidden` and `aria-busy` (PageSkeleton), no copy, not async, no data import. */
import { PageSkeleton } from '@/components/app/page-skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8">
      <PageSkeleton rows={6} />
    </div>
  )
}
