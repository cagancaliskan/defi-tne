/* /desk — Desk › Today: the desk's one list (Wave 5, W5-L2, 26 Sep 2026; w5-staff-lists.md §5.1,
   W5-1, W5-3, W5-9, W5-17; DESIGN-DIRECTION T1).

   Every desk seat lands here, on one list: "5 things need you. One is late." and then the rows —
   a transfer at the step the desk takes next, a deal's next stage, the new seller leads, an open
   reconciliation break, a consent person to confirm — halts' effects first, then late rows, then
   by due time. What waits on someone else (a buyer confirming, a held payout, the index accepting
   a proof) sits under "Waiting on someone else", uncounted. No number boxes, no chart, no chips,
   no intro: the Weekly review that used to be this page moved to `/desk/reports` (W5-8).

   NO DECISION FROM A LIST. A row's one button is a LINK that opens the transfer sheet at its step
   (`?sheet=transfer&id=…[&step=match]`); every check, match, letter, answer, delivery and payout
   happens in the sheet, beside its evidence and behind its confirm (A5 W5-3). The sheet steps
   through this list with Previous / Next and J / K, in the list's own order.

   ONE READ OF THE LIST. `staffWorkFor` (lib/queries/staff/work-queue.ts) is cached per request,
   so the list here and the bell in the header count the same rows (R14).

   A SEAT WITHOUT `desk.read` — an officer's old bookmark — is sent to where its desk opens
   (`entryOf`: the Weekly review), never shown a refusal for a page it has no reason to open (W5-9).
   The page gates first (the area and its read rule), then reads the URL, then the list. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { WorkList } from '@/components/app/work-list'
import { areaGate } from '@/components/auth/customer-gate'
import { DeskFrame } from '@/components/desk/desk-frame'
import { renderStaffRows, staffHeading } from '@/components/staff/staff-rows'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { seatCan } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { entryOf } from '@/lib/nav/entry'
import { countNeeds, staffWorkFor, stepOf, type StaffRow } from '@/lib/queries/staff/work-queue'
import { pathOf, routes } from '@/lib/routes'
import { DeskSheet, parseDeskSheet, type SheetLink } from './_sheets'

/** The `id` a row's record opens with, when it opens a transfer sheet over Today. */
function sheetIdOf(row: StaffRow): string | null {
  if (pathOf(row.href) !== routes.desk.root) return null
  const q = new URLSearchParams(row.href.slice(row.href.indexOf('?') + 1))
  return q.get('sheet') === 'transfer' ? q.get('id') : null
}

export default async function DeskTodayPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('desk')
  const session = await getSession()
  const refused = await areaGate(session, locale as Locale, routes.desk.root, { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) return null
  const may = await seatCan()
  if (!may('desk.read')) {
    // Where this seat's desk opens — never Today itself, which it may not read (no loop).
    const to = entryOf('desk', may)
    redirect({ href: to === routes.desk.root ? routes.desk.reports : to, locale: locale as Locale })
  }

  const rt = await getTranslations()
  const sheet = parseDeskSheet(routes.desk.root, await searchParams)
  const rows = (await staffWorkFor(session)).desk
  const now = clock().iso()
  const need = countNeeds(rows)
  const entries = renderStaffRows(rows, { t: rt, locale: locale as Locale, now, surface: 'page' })

  /* The sheet steps through the rows that open a transfer sheet here, in the list's order; after
     a decision it offers the first row that still needs the reader and is not this record. */
  const self = sheet ? rows.find((r) => sheetIdOf(r) === sheet.id) : undefined
  const around = self ? stepOf(rows, self.key) : { prev: null, next: null }
  const nextRow = sheet ? rows.find((r) => r.counted && sheetIdOf(r) !== null && sheetIdOf(r) !== sheet.id) : undefined
  const after: SheetLink | null = nextRow ? { href: nextRow.href, label: rt('common.staff.stepper.nextItem', { item: rt(nextRow.title.key as never, nextRow.title.vars as never) }) } : null

  return (
    <DeskFrame locale={locale} current={routes.desk.root} title={t('today.title')}>
      <WorkList entries={entries} count={need.n} heading={staffHeading(rt, locale as Locale, need)} othersName={rt('common.work.othersName')} />
      {sheet ? (
        <DeskSheet
          {...sheet}
          session={session}
          locale={locale as Locale}
          stepper={{ prev: around.prev?.href ?? null, next: around.next?.href ?? null }}
          after={after}
        />
      ) : null}
    </DeskFrame>
  )
}
