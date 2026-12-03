/* <LinkPending> — a dot that says "your click was heard" (plan v4.1 §1.1, 22 Sep 2026).

     <Link href={…} scroll={false}>Azure PTU <LinkPending /></Link>

   A `?sel=` / `?tab=` navigation in Next 16 reconciles the page in place: no loading.tsx,
   the old tree stays until the new RSC arrives (plan §0.2 fact 8). Without feedback a click
   looks ignored for a whole round trip (Nielsen 1). `useLinkStatus` reports the pending
   state of the NEAREST ENCLOSING <Link>, so this must be rendered as a CHILD of the link it
   reports on — outside one it is never pending.

   The dot is `.shimmer` (app/globals.css), whose motion the prefers-reduced-motion block
   collapses; never a bare `animate-*` (tests/perimeter/loading-states.test.ts's rule).
   `aria-hidden`: the dot is decoration — the link's name does not change while it loads. */
'use client'

import { useLinkStatus } from '@/i18n/navigation'

export function LinkPending({ className = '' }: { className?: string }) {
  const { pending } = useLinkStatus()
  return pending ? (
    <span aria-hidden data-link-pending className={`shimmer ml-1.5 inline-block size-1.5 shrink-0 rounded-full align-middle ${className}`.trim()} />
  ) : null
}
