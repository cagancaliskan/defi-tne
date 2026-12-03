/* <IndexFormSheet> — one of the index area's forms, opened over its page as a sheet (Wave 6, W6-L4,
   26 Sep 2026; w6-staff-merges.md §6.17; BUILD-SPEC-W3-7 §7.2 "propose", the Governance writes;
   DESIGN-DIRECTION T4 flow sheet).

   The Governance folds and Index › Rules carry no form on the page: each "…" action opens its
   existing form here — `?sheet=propose`, `?sheet=entity`, `?sheet=attestation` … — the house
   <RouteSheet> with the form inside it, and nothing else: a flow sheet is its fields and its one
   filled button (T4: ≤ 12 controls, 0 chips, ≤ 60 words). The forms are the area's own
   <IndexActionForm> over the index actions, unchanged: the same fields, refusals and idempotency key
   they had on the pages they came from. On `ok` the form says so in place and the page under the
   sheet refreshes; closing the sheet is the way back. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { RouteSheet } from '@/components/app/route-sheet'

/** `footerSlot`: the sheet draws a footer strip its form's act docks into (<IndexActionForm docked>). */
export async function IndexFormSheet({ kind, title, closeHref, children, footerSlot = false }: { kind: string; title: string; closeHref: string; children: ReactNode; footerSlot?: boolean }) {
  const c = await getTranslations('common')
  return (
    <RouteSheet kind={kind} id="" closeHref={closeHref} title={title} description={title} descriptionHidden closeLabel={c('sheet.close')} footerSlot={footerSlot}>
      {/* The sheet file wraps its form in `data-template="flow"` itself (tests/perimeter/w-markers.test.ts
          reads each sheet file for its marker). */}
      {children}
    </RouteSheet>
  )
}
