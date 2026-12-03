/* A terms check over To do (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §5.5 `terms`;
   BUILD-SPEC-W3-7 N-9, §4.1). The body is the one both hosts draw
   (components/compliance/terms-check-body.tsx): every verifiable term, cited, through W3's
   <TermsList> in verify mode; the earlier decisions on this commitment (TCD-4); the Order Form
   through the audited handler; then Confirm the terms and Return…. */
import { getTranslations } from 'next-intl/server'

import { termsCheckView } from '@/components/compliance/terms-check-body'
import { can } from '@/lib/auth/access'
import { ItemRecord, MissingSheet, SheetFrame, SheetTitle } from './item'
import type { ComplianceSheetProps } from './types'

export async function TermsSheet({ p }: { p: ComplianceSheetProps }) {
  const t = await getTranslations('compliance')
  const mayDecide = can(p.session, 'register.commitment.verify_assisted')
  const view = await termsCheckView({ session: p.session, id: p.id, locale: p.locale, sheetUrl: p.selfHref, doneHref: p.selfHref, mayDecide })
  if (!view) return <MissingSheet p={p} />
  return (
    // S27k: Confirm the terms is docked in the footer strip (components/compliance/terms-check-decision.tsx).
    <SheetFrame p={p} title={<SheetTitle name={`${t('todo.kind.terms')} · ${view.org}`} />} footerSlot={view.action !== null}>
      <ItemRecord data-template="record" kind="terms" sub={view.commitment} data-sheet-next={view.next} evidence={view.evidence} action={view.action ?? undefined} data-sheet-nothing={t('guard.permissionDenied')} />
    </SheetFrame>
  )
}
