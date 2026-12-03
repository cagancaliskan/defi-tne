/* /provider — Provider › Requests (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §4.7, §5.9;
   DESIGN-DIRECTION T1).

   ONE QUESTION: WHAT IS WAITING ON US? The inbox was four count tiles, a timeline and a card
   per request with eight facts on it. The landing is the one list every staff area lands on
   (the customer Home's `WorkList`):

     "One thing needs you."
     ✎ Azure PTU · West Europe · 100 PTU-months                 sent 2 days ago
       Waiting for your answer. Transfer by 11 Feb 2027.
     Waiting on someone else
     ✎ Azure PTU · West Europe · 1,000 PTU-months               in 3 days
       Approved. Sam Ito can record the delivery.

   Every row is a LINK row: a provider answers in writing next to the letter it answers, never
   from a list (A5 W5-3). A request opens as a sheet over this list (`?sheet=request&id=`,
   ./_sheets) — the retired /provider/consents/:id and /provider/executions/:sliceId land there
   (A5 §7.2). A request is the named authority's to answer and an engineer's to deliver; for
   anyone else the row names who can (lib/queries/staff/provider.ts). A seller or buyer never
   appears on a row. Refused, expired and delivered requests are not work and are not drawn:
   the record of them is Your record.

   `requireProviderAccess` runs first — sign-in, a provider seat, the hold (SEC2-013) — and
   every read below goes through the session it passed. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { WorkList } from '@/components/app/work-list'
import { ProviderFrame, requireProviderAccess } from '@/components/provider/provider-frame'
import { renderStaffRows, staffHeading } from '@/components/staff/staff-rows'
import type { Locale } from '@/i18n/routing'
import { clock } from '@/lib/clock'
import { countNeeds, staffWorkFor } from '@/lib/queries/staff/work-queue'
import { routes } from '@/lib/routes'
import { ProviderSheet, isProviderSheetKind } from './_sheets'

export default async function ProviderRequestsPage({ params, searchParams }: PageProps<'/[locale]/provider'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('provider')
  const root = await getTranslations()
  const access = await requireProviderAccess(routes.provider.root)
  const session = access.status === 'ok' ? access.session : null
  const rows = session ? (await staffWorkFor(session)).provider : []
  const sp = await searchParams

  const need = countNeeds(rows)
  const entries = renderStaffRows(rows, { t: root, locale: locale as Locale, now: clock().iso(), surface: 'page' })
  const kind = sp.sheet
  const id = typeof sp.id === 'string' ? sp.id : null

  return (
    <ProviderFrame access={access} locale={locale} current={routes.provider.root} title={t('requests.title')}>
      {session ? (
        <>
          <WorkList entries={entries} count={need.n} heading={staffHeading(root, locale as Locale, need)} othersName={root('common.work.othersName')} />
          {isProviderSheetKind(kind) && id !== null ? <ProviderSheet kind={kind} id={id} locale={locale as Locale} session={session} rows={rows} closeHref={routes.provider.root} /> : null}
        </>
      ) : null}
    </ProviderFrame>
  )
}
