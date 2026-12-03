/* /desk/transfers — Desk › Transfers (Open · Ended): where every transfer is, and who moves it next
   (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.1; BUILD-SPEC-W3-7 V10, V13, V29).

     Transfers
     [Open]  Ended
     ┌ Transfer · Units · Status · Next step · When ┐   ten rows a page; the whole row opens the sheet
     └──────────────────────────────────────────────┘

   It absorbs the pipeline board, the consent list, the new-consent form (now the sheet's "Ask the
   provider" step), matching and execution. What went with them: the "Where the book is sitting"
   chart, the Reject + reason on every row, the LISTINGS / SLICES toggle and the consents page's
   figures. No filled button, no intro: the page is read, and its acts live in the sheet.

   THE GATE READS THE WHOLE HREF. The page reads its URL first (`askedOf`: the view and the sheet it
   names, nothing else), gates on that href, and only then reads rows — so a view or a sheet with its
   own rule (lib/auth/page-read.ts `QUERY_READ`) refuses with its one audit row before anything is
   read. The frame keeps the bare path, which is what keeps "Transfers" lit in the rail.

   Compliance opens this page (`desk.pipeline.read`) to precheck and investigate: it reads the rows,
   and the sheet offers it only what its verbs hold. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { ViewSelect } from '@/components/app/view-select'
import { areaGate } from '@/components/auth/customer-gate'
import { DeskFrame } from '@/components/desk/desk-frame'
import { askedOf, viewHref, viewsOf } from '@/components/desk/views'
import type { Locale } from '@/i18n/routing'
import { seatCan } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { routes, withQuery } from '@/lib/routes'
import { DeskSheet, parseDeskSheet } from '../_sheets'
import { TransfersTable, transferRows, type TransfersView } from '../_views/transfers'

export default async function DeskTransfersPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('desk')
  const session = await getSession()
  const sp = await searchParams
  const asked = askedOf('desk.transfers', sp, ['transfer'])
  const refused = await areaGate(session, locale as Locale, asked.gateHref, { message: t('guard.permissionDenied') })
  if (refused) return refused
  const frame = { locale, current: routes.desk.transfers, title: t('transfers.title') }
  if (!session) return <DeskFrame {...frame}>{null}</DeskFrame>

  const rt = await getTranslations()
  const may = await seatCan()
  const { view, readable } = viewsOf(asked, may)
  const here = viewHref(asked, view)
  const readsToday = may('desk.read')
  const rows = await transferRows(session, view as TransfersView, readsToday)

  /* The sheet over this page, stepping through this view's rows in the table's order (V10). It
     keeps the view and the page it was opened from: closing it returns there. */
  const sheet = parseDeskSheet(routes.desk.transfers, sp)
  const at = sheet ? rows.findIndex((r) => r.id === sheet.id) : -1
  const stepHref = (i: number) => {
    const r = rows[i]
    return r ? withQuery(sheet?.closeHref ?? here, { sheet: 'transfer', id: r.id }) : null
  }

  /* THE VIEWS ARE ONE SELECT, NOT A STRIP (Round 4 · Part 1, P22, 11 Oct 2026). With the gate's
     exhibits the Open view runs past ten rows, so its pager's Next link is on the first screen; two
     tabs beside it are three controls where the row allows two. One select in the header carries
     the two views (the Market's D7 does the same for its views). */
  const views =
    readable.length > 1 ? (
      <ViewSelect
        name="transfers-view"
        label={t('transfers.title')}
        value={here}
        options={readable.map((v) => ({ value: viewHref(asked, v), label: rt(asked.spec.labelKey(v) as never) }))}
      />
    ) : undefined

  return (
    <DeskFrame {...frame} aside={views}>
      <div data-template="table" data-desk-view={view}>
        <TransfersTable rows={rows} view={view as TransfersView} here={here} page={asked.page} withNext={readsToday && view === 'open'} selectedId={sheet?.id ?? null} />
      </div>
      {sheet ? (
        <DeskSheet
          {...sheet}
          session={session}
          locale={locale as Locale}
          stepper={at === -1 ? null : { prev: stepHref(at - 1), next: stepHref(at + 1) }}
        />
      ) : null}
    </DeskFrame>
  )
}
