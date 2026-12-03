/* /regulator — Regulator (examiner): WHAT HAS HAPPENED ON THE VENUE, IN FULL? (Wave 6, W6-L3,
   26 Sep 2026; w6-staff-merges.md §6.8.)

     Regulator
     Read-only. Nothing here changes anything.
     [██Activity██]  Transfers  Participants  Index  Halts                                   ⋯
     │ Listings attested        21 │
     │ Slices matched            3 │  …  then the last four weeks, as a table

   ONE PAGE, FIVE VIEWS, NO MENU. A `reader` seat has this page and nothing else. Its six stacked
   sections became five views on `?view=` (lib/nav/tabs.ts `regulator`), the five number boxes
   became two-column rows (a figure and its value, through <Figure>), and the build-note intro
   went. Every read runs as `app_regulator` (lib/queries/admin/regulator.ts, readAsRegulator):
   SELECT everywhere and nothing else. No form on this page posts anywhere; the ⋯ is a download
   link (`/api/regulator/<view>`, the view on screen as CSV).

   AN EXAMINER KEEPS EVERY ZERO (plan rule 4). Transfers is one row per state AND per exit —
   withdrawn, expired, refused, failed delivery, refunded — with 0 where no slice is
   (`everySliceState`). A view with nothing in it says so in its own sentence.

   Participants are grouped under a muted group row each — Customers · Providers · Operator ·
   Index administrator · Regulator — by name, as a supervisor reads them; the 22 repeated
   "a company that buys or sells capacity here" chips went (S10). A table shows ten rows and
   "Show all" (`?all=1`, the same view) shows the rest.

   NOT DRAWN, AND WHY: the Index view's last published VALUE (`regulatorSeries` reads the date of
   the last point, not the point — a value on this page must arrive as a whole observation
   through <Figure>, and that read is a hand-off), and the one-sentence summary under the
   read-only line (no message carries it yet). */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { adminCommonLabels, one } from '@/components/admin/admin-labels'
import { AdminTable, type AdminRow } from '@/components/admin/admin-table'
import { gloss } from '@/components/admin/glosses'
import { RegulatorFrame } from '@/components/admin/regulator-frame'
import { gateHref, pickView, viewHref, ViewStrip } from '@/components/admin/views'
import { areaGate } from '@/components/auth/customer-gate'
import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { MoreMenu } from '@/components/app/more-menu'
import { Figure } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { seriesTone, sliceTone, userStatusTone } from '@/components/figure/state-groups'
import type { Locale } from '@/i18n/routing'
import { can } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { everySliceState, regulatorHalts, regulatorSeries, regulatorSliceSummary, regulatorTenants, type RegulatorTenantRow } from '@/lib/queries/admin/regulator'
import { marketFiveForRegulator, weeklyFourForRegulator } from '@/lib/queries/dashboard'
import { routes } from '@/lib/routes'

/** Rows a view shows before "Show all" (plan §10: ten rows at most). */
const SHOWN = 10

/** The participant groups, in the order a supervisor reads them, and each one's group word. */
const GROUPS: { orgType: string; key: string }[] = [
  { orgType: 'customer', key: 'customers' },
  { orgType: 'provider', key: 'providers' },
  { orgType: 'te_staff', key: 'operator' },
  { orgType: 'benchmark_admin', key: 'indexAdmin' },
  { orgType: 'regulator_readonly', key: 'regulator' },
]

export default async function RegulatorPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  // Locale-prefixed: <Figure>'s `methodHref` (CLAUDE.md rule 11).
  const methodHref = `/${locale}${routes.method}`
  setRequestLocale(locale)
  const t = await getTranslations('admin')
  const rt = await getTranslations()
  const session = await getSession()
  const sp = await searchParams
  const may = (p: Permission) => session !== null && can(session, p)
  const { view, explicit } = pickView('regulator', one(sp.view), may)
  // The area gate BEFORE any read (SECURITY-R1 SEC-016): a refused seat reads nothing as app_regulator.
  const refused = await areaGate(session, locale as Locale, gateHref(routes.regulator, { view: explicit }), { message: t('guard.regulatorPermissionDenied') })
  if (refused) return refused
  const isRegulator = session?.orgType === 'regulator_readonly'
  const all = one(sp.all) === '1'

  const labels = await adminCommonLabels()
  const tabs = <ViewStrip tabKey="regulator" current={view} holds={may} label={t('regulator.title')} />
  const more = view ? <MoreMenu label={labels.more} items={[{ label: t('regulator.csv'), href: routes.outside.regulatorCsv(view), download: true, testId: 'regulator-csv' }]} /> : null

  /** Ten rows, and "Show all" under them when there are more. */
  const capped = <R,>(rows: R[]): { shown: R[]; rest: boolean } => (all || rows.length <= SHOWN ? { shown: rows, rest: false } : { shown: rows.slice(0, SHOWN), rest: true })
  const showAll = (rest: boolean) =>
    rest && view ? (
      <InlineLink href={viewHref('regulator', view, { all: '1' })} data-show-all="">
        {t('regulator.showAll')}
      </InlineLink>
    ) : null

  let body: ReactNode = null
  if (session && isRegulator) {
    if (view === 'activity') {
      const [five, weeks] = await Promise.all([marketFiveForRegulator(session), weeklyFourForRegulator(session)])
      const w = capped(weeks)
      body = (
        <div className="grid grid-cols-1 gap-6">
          <div className="max-w-xl">
            <KeyValueList
              items={[
                { label: t('regulator.listingsAttested'), value: <Figure o={five.listingsAttested} where="regulator:activity:listingsAttested" methodHref={methodHref} /> },
                { label: t('regulator.slicesMatched'), value: <Figure o={five.slicesMatched} where="regulator:activity:slicesMatched" methodHref={methodHref} /> },
                { label: t('regulator.slicesConsented'), value: <Figure o={five.slicesConsented} where="regulator:activity:slicesConsented" methodHref={methodHref} /> },
                { label: t('regulator.slicesExecuted'), value: <Figure o={five.slicesExecuted} where="regulator:activity:slicesExecuted" methodHref={methodHref} /> },
                { label: t('regulator.slicesPrinted'), value: <Figure o={five.slicesPrinted} where="regulator:activity:slicesPrinted" methodHref={methodHref} /> },
              ]}
            />
          </div>
          <section className="grid grid-cols-1 gap-2" data-regulator-weeks="">
            <h2 className="m-0 text-callout font-semibold">{t('regulator.weeklyFour')}</h2>
            {weeks.length === 0 ? (
              <EmptyState sentence={t('regulator.empty.weeklyFour')} />
            ) : (
              <>
                <AdminTable
                  where="regulator:activity:weeks"
                  regionLabel={t('regulator.weeklyFour')}
                  labels={labels.table}
                  columns={[
                    { id: 'week', header: t('regulator.week'), width: '18%' },
                    { id: 'provider', header: t('regulator.provider'), width: '24%', clip: true },
                    { id: 'executed', header: t('regulator.slicesExecuted'), unit: 'count', decimals: 0 },
                    { id: 'face', header: t('regulator.faceValue'), align: 'right' },
                    { id: 'prints', header: t('regulator.prints'), unit: 'count', decimals: 0 },
                  ]}
                  rows={w.shown.map(
                    (r): AdminRow => ({
                      key: `${r.weekStart ?? ''}:${r.provider}`,
                      cells: {
                        week: r.weekStart ? <Stamp iso={r.weekStart} mode="dateOnly" /> : '—',
                        provider: r.provider,
                        executed: r.slicesExecuted,
                        face: <Money v={r.executedFaceValue} currency={r.currency === 'TRY' ? 'TRY' : 'USD'} decimals={2} />,
                        prints: r.prints,
                      },
                      mobile: { title: r.provider, meta: r.weekStart ? <Stamp iso={r.weekStart} mode="dateOnly" /> : undefined },
                    }),
                  )}
                />
                {showAll(w.rest)}
              </>
            )}
          </section>
        </div>
      )
    } else if (view === 'transfers') {
      const states = everySliceState(await regulatorSliceSummary(session), clock().iso())
      body = (
        <AdminTable
          where="regulator:transfers"
          regionLabel={t('regulator.views.transfers')}
          labels={labels.table}
          columns={[
            { id: 'state', header: t('regulator.sliceState'), width: '60%' },
            { id: 'count', header: t('regulator.sliceCount'), unit: 'count', decimals: 0 },
          ]}
          rows={states.map(
            (s): AdminRow => ({
              key: s.state,
              cells: { state: <StateChip code={s.state} gloss={gloss(t, 'sliceState', s.state)} tone={sliceTone(s.state)} />, count: s.count },
              mobile: { title: gloss(t, 'sliceState', s.state), meta: <Rate v={s.count.value} unit="count" decimals={0} /> },
            }),
          )}
        />
      )
    } else if (view === 'participants') {
      const tenants = await regulatorTenants(session)
      body =
        tenants.length === 0 ? (
          <EmptyState sentence={t('regulator.empty.tenants')} />
        ) : (
          (() => {
            const c = capped(tenants)
            return (
              <div className="grid grid-cols-1 gap-2">
                <ParticipantsTable tenants={c.shown} labels={labels.table} t={t} />
                {showAll(c.rest)}
              </div>
            )
          })()
        )
    } else if (view === 'index') {
      const series = await regulatorSeries(session)
      body =
        series.length === 0 ? (
          <EmptyState sentence={t('regulator.empty.series')} />
        ) : (
          <AdminTable
            where="regulator:index"
            regionLabel={t('regulator.views.index')}
            labels={labels.table}
            columns={[
              { id: 'series', header: t('regulator.seriesCode'), width: '34%' },
              { id: 'published', header: t('regulator.seriesAsOf'), width: '30%' },
              { id: 'status', header: t('regulator.seriesState') },
            ]}
            rows={series.map(
              (s): AdminRow => ({
                key: s.series,
                cells: {
                  series: (
                    <code translate="no" className="font-mono text-caption">
                      {s.series}
                    </code>
                  ),
                  published: s.asOf ? <Stamp iso={s.asOf} mode="dateOnly" /> : '—',
                  status: <StateChip code={s.state} gloss={gloss(t, 'seriesState', s.state)} tone={seriesTone(s.state)} />,
                },
                mobile: { title: s.series, chip: <StateChip code={s.state} gloss={gloss(t, 'seriesState', s.state)} tone={seriesTone(s.state)} /> },
              }),
            )}
          />
        )
    } else if (view === 'halts') {
      const halts = await regulatorHalts(session)
      const h = capped(halts)
      body =
        halts.length === 0 ? (
          <EmptyState sentence={t('regulator.empty.halts')} />
        ) : (
          <div className="grid grid-cols-1 gap-2">
            <AdminTable
              where="regulator:halts"
              regionLabel={t('regulator.views.halts')}
              labels={labels.table}
              columns={[
                { id: 'scope', header: t('regulator.scope'), width: '30%' },
                { id: 'since', header: rt('compliance.records.col.since'), width: '20%' },
                { id: 'until', header: rt('compliance.records.col.until'), width: '20%' },
                { id: 'reason', header: rt('compliance.records.col.reason'), clip: true },
              ]}
              rows={h.shown.map(
                (x): AdminRow => ({
                  key: x.id,
                  cells: {
                    scope: <StateChip code={x.scope} gloss={gloss(t, 'haltScope', x.scope)} tone={x.restoredAt ? 'neutral' : 'refused'} />,
                    since: x.haltedAt ? <Stamp iso={x.haltedAt} /> : '—',
                    until: x.restoredAt ? <Stamp iso={x.restoredAt} /> : '—',
                    reason: x.trigger,
                  },
                  mobile: { title: gloss(t, 'haltScope', x.scope), meta: x.haltedAt ? <Stamp iso={x.haltedAt} /> : undefined },
                }),
              )}
            />
            {showAll(h.rest)}
          </div>
        )
    }
  }

  return (
    <RegulatorFrame locale={locale} current={routes.regulator} title={t('regulator.title')} lede={t('regulator.lede')} aside={more} tabs={tabs}>
      <div className="grid grid-cols-1 gap-4" data-template="examiner" data-regulator-view={view ?? ''}>
        {body}
      </div>
    </RegulatorFrame>
  )
}

/** Name · Verified to · Since · Standing, under one muted group row per organisation type. */
function ParticipantsTable({ tenants, labels, t }: { tenants: RegulatorTenantRow[]; labels: Parameters<typeof AdminTable>[0]['labels']; t: Awaited<ReturnType<typeof getTranslations>> }) {
  const rows: AdminRow[] = []
  const known = new Set(GROUPS.map((g) => g.orgType))
  const groups = [...GROUPS, ...[...new Set(tenants.map((x) => x.orgType))].filter((o) => !known.has(o)).map((o) => ({ orgType: o, key: '' }))]
  for (const g of groups) {
    const members = tenants.filter((x) => x.orgType === g.orgType)
    if (members.length === 0) continue
    const word = g.key ? t(`regulator.group.${g.key}` as never) : g.orgType
    rows.push({ key: `group:${g.orgType}`, emphasis: true, cells: { name: <span className="text-footnote font-medium text-muted-foreground">{word}</span> }, mobile: { title: word } })
    for (const x of members) {
      const standing = <StateChip code={x.suspended ? 'suspended' : 'active'} gloss={t(`users.statusShort.${x.suspended ? 'suspended' : 'active'}` as never)} tone={userStatusTone(x.suspended ? 'suspended' : 'active')} />
      rows.push({
        key: x.id,
        cells: {
          name: <span data-slug={x.slug}>{x.displayName}</span>,
          verified: (
            <span title={x.kybTier} data-code={x.kybTier}>
              {gloss(t, 'kybTier', x.kybTier)}
            </span>
          ),
          since: x.createdAt ? <Stamp iso={x.createdAt} mode="date" /> : '—',
          standing,
        },
        mobile: { title: x.displayName, chip: standing, meta: gloss(t, 'kybTier', x.kybTier) },
      })
    }
  }
  return (
    <AdminTable
      where="regulator:participants"
      regionLabel={t('regulator.views.participants' as never)}
      labels={labels}
      columns={[
        { id: 'name', header: t('regulator.name' as never), width: '34%', clip: true },
        { id: 'verified', header: t('orgs.col.verified' as never), width: '28%', hideBelowMd: true },
        { id: 'since', header: t('orgs.created' as never), width: '18%', hideBelowMd: true },
        { id: 'standing', header: t('orgs.col.standing' as never) },
      ]}
      rows={rows}
    />
  )
}
