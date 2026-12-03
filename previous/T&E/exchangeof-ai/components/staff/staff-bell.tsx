/* <StaffBell> — the staff seat's bell (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.6, W5-16;
   founder question Q10: yes).

     <Shell aside={<StaffHeader session={session} locale={locale} />}>   → Halt… · this · Search

   ONE LIST, TWO PLACES (R14), the customer bell's rule. The rows are the COUNTED rows of every
   work list the seat may read — Desk › Today, Compliance › To do, Admin › Health, Index › Today,
   Provider › Requests — read by `staffWorkFor(session)`, which is cached per request, so on a
   landing the bell and the list are one read and cannot disagree: the bell's count is the sum of
   the lists' "N things need you". In THE order (`orderStaff`) across the areas, drawn by the one
   renderer (`renderStaffRows`, surface `sheet`: every button outline, the sheet's primary is none
   of them) into the customer bell's 448px `InboxSheet`, with no "What changed" fold
   (`changes={null}`). No digit at zero. It is also the only place an officer, whose landing is
   the Weekly review and not a list, meets a halt restore waiting for them.

   STREAMED, NOT AWAITED (components/app/inbox-bell.tsx's reason): a header that waits for five
   lists is a page that waits for them. The bell is its own Suspense boundary behind a quiet ghost
   of the same footprint.

   A LIST THAT CANNOT BE READ never takes the page down: the header is on every staff page, and a
   failed read here must not fail a page that is not about it. The bell then says its list may be
   short (`common.inbox.partial`) and counts what it has — nothing. Next's own control-flow throws
   (a dynamic bail-out, a redirect) are re-thrown untouched.

   THE LISTS LOAD WHEN THE BELL RENDERS, NOT WHEN A FRAME IS IMPORTED. The work queue pulls in
   every area's reads and, through them, the database client, which refuses to load without
   DATABASE_URL. Every staff frame imports this file (through <StaffHeader>), and a frame is
   imported by unit tests that render it with the database mocked away
   (tests/unit/charts/index-frame-fit.test.ts). So the queue is imported inside the body, at
   render: the same module instance, so `staffWorkFor`'s per-request cache is still the landing's. */
import { unstable_rethrow } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { Suspense, type ReactNode } from 'react'

import { InboxSheet, type InboxSheetLabels } from '@/components/app/inbox-sheet'
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import type { StaffRow } from '@/lib/queries/staff/work-queue'
import { renderStaffRows } from './staff-rows'

export async function StaffBell({ session, locale }: { session: AppSession; locale: Locale }): Promise<ReactNode> {
  // A customer seat has its own bell (components/app/inbox-bell.tsx, mounted by its frames).
  if (session.orgType === 'customer') return null
  return (
    <Suspense fallback={<BellGhost />}>
      <BellBody session={session} locale={locale} />
    </Suspense>
  )
}

/** The slot while the lists are read: the button's footprint, no text, no number. */
function BellGhost() {
  return <span aria-hidden data-ghost="inbox" className="shimmer inline-block size-8 shrink-0 rounded-lg border" />
}

async function BellBody({ session, locale }: { session: AppSession; locale: Locale }) {
  const [t, c] = await Promise.all([getTranslations(), getTranslations('common')])
  const now = clock().iso()

  let rows: StaffRow[] = []
  let partial = false
  try {
    const { orderStaff, staffWorkFor, STAFF_AREAS } = await import('@/lib/queries/staff/work-queue')
    const work = await staffWorkFor(session)
    rows = orderStaff(STAFF_AREAS.flatMap((a) => work[a]).filter((r) => r.counted))
  } catch (e) {
    unstable_rethrow(e)
    partial = true
  }

  const labels: InboxSheetLabels = {
    title: c('inbox.title'),
    description: c('inbox.description'),
    close: c('sheet.close'),
    waitingNone: c('inbox.waitingNone'),
    waitingOne: c('inbox.waitingOne'),
    waiting: c.raw('inbox.waiting') as string,
    needs: c('inbox.needs'),
    changed: c('inbox.changed'),
    empty: c('inbox.empty'),
    changedEmpty: c('inbox.changedEmpty'),
    partial: c('inbox.partial'),
    archive: c.raw('inbox.archiveItem') as string,
    moveBack: c('inbox.moveBack'),
    moveBackItem: c.raw('inbox.moveBackItem') as string,
    archived: c('inbox.archived'),
  }

  return (
    <InboxSheet
      now={now}
      labels={labels}
      needs={renderStaffRows(rows, { t, locale, now, surface: 'sheet' })}
      changes={null}
      partial={partial}
      since={null}
    />
  )
}
