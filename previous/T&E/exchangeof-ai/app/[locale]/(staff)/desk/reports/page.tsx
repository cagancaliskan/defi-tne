/* /desk/reports — Desk › Reports: how did the week go, and what does not add up? (Wave 6, W6-L1,
   26 Sep 2026; w6-staff-merges.md §6.5; BUILD-SPEC-W3-7 V18, V29, V34, V36).

     Reports                                                  [ Update this week's numbers ]
     [Weekly review]  Reconciliation  Renewals  Customer registers
     Week of 21 Sep 2026 · 29 days to the filing target
     ┌ Getting to the filing · This week · Last week ┐  one table, three groups
     Last four weeks                                    ▸ Monthly figures   4 measured, 5 not yet

   FOUR OLD PAGES, ONE PAGE. The Weekly review (moved here from /desk in Wave 5), /desk/reconciliation,
   /desk/renewals and /desk/register-ops are its views, each read by the seats its old page admitted:
   `QUERY_READ` narrows the page to each view's old rule, so the officers read the Weekly review, the
   finance officer also Reconciliation, ops_admin Customer registers (once W6-R widens the page rule
   with its menu entry, V29). The page reads its URL, gates on the whole href — an officer's pasted
   `?view=renewals` meets `permission_denied` with its one audit row — and only then reads the view.

   ONE VIEW, NO SWITCH. A seat that reads one view only sees no strip, and the page is called by that
   view's name: an officer's h1 is "Weekly review", never "Reports" (V36, the founder's naming rule,
   and never "Friday", V34).

   ONE FILLED BUTTON, and only for the seat that acts: "Update this week's numbers" on the Weekly
   review and "Record a renewal" on Renewals (`desk.lead.write`), each opening its sheet. The
   Reconciliation view carries the "Show resolved" switch (`?history=1`) instead.

   ROUND 3 · STAGE 5: the desk lead also gets "Broker statement" (`?sheet=statement`, over any view
   but Reconciliation, whose header holds its switch): the standing broker-not-principal statement
   every posted-offer proof is sealed under (lib/actions/desk/standing-statement.ts). */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { HistorySwitch } from '@/components/app/history-switch'
import { PageTabs } from '@/components/app/page-header'
import { areaGate } from '@/components/auth/customer-gate'
import { DeskFrame } from '@/components/desk/desk-frame'
import { askedOf, one, viewHref, viewsOf } from '@/components/desk/views'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { seatCan } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { routes } from '@/lib/routes'
import { NumbersSheet } from '../_sheets/numbers'
import { RenewalSheet } from '../_sheets/renewal'
import { StatementSheet } from '../_sheets/statement'
import { ReconciliationView, RegistersView, RenewalsView, WeeklyView, sheetOn } from '../_views/reports'

export default async function DeskReportsPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('desk')
  const session = await getSession()
  const sp = await searchParams
  const asked = askedOf('desk.reports', sp, ['numbers', 'renewal', 'statement'])
  const refused = await areaGate(session, locale as Locale, asked.gateHref, { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) return <DeskFrame locale={locale} current={routes.desk.reports} title={t('reports.title')}>{null}</DeskFrame>

  const rt = await getTranslations()
  const may = await seatCan()
  const { view, readable } = viewsOf(asked, may)
  const history = view === 'reconciliation' && one(sp.history) === '1'
  const here = viewHref(asked, view, { history: history ? '1' : null })
  const title = readable.length === 1 ? rt(asked.spec.labelKey(view) as never) : t('reports.title')
  const mayWrite = may('desk.lead.write')

  /* The one action of the view drawn, for the seat that takes it. */
  let actions: ReactNode = null
  if (view === 'weekly' && mayWrite) {
    actions = (
      <Button asChild>
        <Link href={sheetOn(here, 'numbers')} scroll={false} className="plain" data-desk-action="numbers">
          {t('reports.weekly.update')}
        </Link>
      </Button>
    )
  } else if (view === 'renewals' && mayWrite) {
    actions = (
      <Button asChild>
        <Link href={sheetOn(here, 'renewal')} scroll={false} className="plain" data-desk-action="renewal">
          {t('reports.renewals.record')}
        </Link>
      </Button>
    )
  } else if (view === 'reconciliation') {
    actions = <HistorySwitch href={here} on={history} label={t('reports.reconciliation.resolved')} />
  }
  /* Round 3 · Stage 5: the desk lead's standing broker statement, a sheet over any view. The link
     is the desk lead's alone (the one seat that signs it); Today links here when it is due. */
  if (session.role === 'desk_lead' && may('evidence_pack.write') && view !== 'reconciliation') {
    actions = (
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        <Button asChild variant="outline">
          <Link href={sheetOn(here, 'statement')} scroll={false} className="plain" data-desk-action="statement">
            {t('reports.statement.open')}
          </Link>
        </Button>
      </div>
    )
  }

  /* A sheet belongs to its view: the numbers over the Weekly review, a renewal over Renewals. */
  const sheetProps = {
    session,
    locale: locale as Locale,
    id: null,
    closeHref: here,
    selfHref: asked.sheet ? sheetOn(here, asked.sheet) : here,
    done: one(sp.done) === '1',
    stepper: null,
  }
  const sheet =
    asked.sheet === 'numbers' && view === 'weekly' ? (
      <NumbersSheet p={sheetProps} />
    ) : asked.sheet === 'renewal' && view === 'renewals' ? (
      <RenewalSheet p={sheetProps} />
    ) : asked.sheet === 'statement' && may('desk.read') ? (
      <StatementSheet p={sheetProps} />
    ) : null

  const strip =
    readable.length > 1 ? (
      <div className="mb-4">
        <PageTabs
          label={t('reports.title')}
          scroll={false}
          items={readable.map((v) => ({ label: rt(asked.spec.labelKey(v) as never), href: viewHref(asked, v), current: v === view }))}
        />
      </div>
    ) : null

  const page = asked.page
  return (
    <DeskFrame locale={locale} current={routes.desk.reports} title={title} aside={actions}>
      <div data-template="table" data-desk-view={view}>
        {strip}
        {view === 'weekly' ? <WeeklyView session={session} /> : null}
        {view === 'reconciliation' ? <ReconciliationView session={session} history={history} here={here} page={page} /> : null}
        {view === 'renewals' ? <RenewalsView session={session} here={here} page={page} /> : null}
        {view === 'registers' ? <RegistersView session={session} here={here} page={page} /> : null}
      </div>
      {sheet}
    </DeskFrame>
  )
}
