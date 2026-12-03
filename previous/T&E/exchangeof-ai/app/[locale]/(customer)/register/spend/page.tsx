/* /register/spend — Spend (W3-L4, 26 Sep 2026; w3-register.md §4.6; BUILD-SPEC-W3-7 §3.0, §7.1 P15;
   DESIGN-DIRECTION T2). The customer menu's "Spend", and where an engineer or a viewer lands.

   ONE TABLE, TWO VIEWS, TWO SHEETS. /register/consumption (three stacked spend tables and a burn
   chart), /register/price (three price tables, a band chart and a nine-column position table) and
   /register/attribution (rules, two forms, a bar chart) retire into this page at the batch's
   closing gate:

     Spend        [Spend]  Price paid vs list  [ Team ▾ ]  [ Spending rules ]   ← TABS.spend, `?view=`,
                                                                              in the header row (Round 4)
     $142,105 in the last ninety days. 96.4% is attributed, and 71.2% drew on commitments.
     ┌ Team · Spend (USD ref.) · Share · Per million tokens ┐  ≤ 8 rows, then "{n} more"
     ▸ Upcoming list-price changes                2 announced

   · SPEND is one table, grouped by one dimension at a time ("Group by", `?by=`: team, project,
     workload, provider, model — lib/queries/register/spend.ts). The sentence above it is the
     attribution arithmetic, and "{residual} is not attributed to anyone yet." follows it
     whenever the residual is not zero — shown, never hidden (05 §2.10), as the "Not attributed"
     row is never cut by the eight-row cap. A row opens its group (`?sheet=group`).
   · PRICE PAID VS LIST is the price position per commitment, under its rule sentence "List-price
     comparison, not a market index." (Invariant 18): paid per unit, the same mix at list, the
     difference to the end — greyed while posted and modelled prices are more than 0.80 of the
     mix, as the record shows it — and the mix in words. A row opens the commitment.
   · SPENDING RULES is a sheet (`?sheet=rules`) over whichever view is open.

   REPORTS, FROM HERE (Round 3 Stage 2, 9 Oct 2026). Reports left the menu; the page stays and
   Spend's header opens it — one outline button, "Reports", for the seats whose menu used to carry
   it (lib/nav/customer.ts `reachesReports`), on the empty page too. Reports lights Spend and its
   back link returns here.

   DEPARTMENTS (Round 3 · Stage 3). In the Departments experience the Spend view draws one chip row —
   All · each live department · No department (components/settings/department-chips.tsx,
   `?dept=<id|none>`) — and says its match rule in one sentence: spend counts for a department when
   its TEAM carries the department's name (lib/queries/register/department-filter.ts). The table,
   its "more" row and a group's sheet are the department's; the sentence above the table is then
   the department's total alone, since what is attributed and what drew on commitments are the
   company's facts.

   No filled button: Spend is read. No chart (Q1: plan rule 8 lists none). No period select: the
   window is ninety days, and the sentence says so (W3-D13). The per-commitment burn chart is the
   commitment's own Usage chart now; exit caps, flags and routing are its Price vs list fold.

   Every numeric cell is an observation (rule 1), whole dollars for spend (an aggregate) and cents
   for a rate (DESIGN-DIRECTION §2.2). A customer's own key — a team, a project, a model slug — is
   an identifier, printed as written and never translated. */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { PageTabs } from '@/components/app/page-header'
import { ViewSelect } from '@/components/app/view-select'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import { BasisMix } from '@/components/register/basis-mix'
import { RegisterFrame, loadRegister, type RegisterPage } from '@/components/register/frame'
import { GroupSheet, dimensionWord, spendFigures, spendKeyName, spendKeyText } from '@/components/register/group-sheet'
import { METHOD, moneyObs, pctObs, rateObs } from '@/components/register/obs'
import { RulesSheet } from '@/components/register/rules-sheet'
import { DepartmentChips } from '@/components/settings/department-chips'
import { fillParts } from '@/components/register/sentence'
import { SpendTable, type SpendTableRow } from '@/components/register/spend-table'
import { Button } from '@/components/ui/button'
import { dec } from '@/domain/decimal'
import { REFERENCE_BASIS, type ReferenceBasis } from '@/domain/enums'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { clock } from '@/lib/clock'
import { count, money } from '@/lib/fmt/fmt-v0'
import type { AppObservation } from '@/lib/fmt/figure'
import { reachesReports } from '@/lib/nav/customer'
import { TABS } from '@/lib/nav/tabs'
import { ALL_DEPARTMENTS, deptFilterOf, deptParam, liveDepartmentsIn, resolveDeptFilter, type DeptFilter, type LiveDepartment } from '@/lib/queries/register/department-filter'
import { DEFAULT_DIMENSION, SPEND_DIMENSIONS, pricePaidView, spendDimension, spendView, visibleRows, type SpendDimension } from '@/lib/queries/register/spend'
import { asRegisterTenant } from '@/lib/queries/register/sql'
import { listPriceChanges } from '@/lib/queries/register/views'
import { routes, withQuery } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { accountKindOf, experienceOf } from '@/lib/ui/audience'

type Search = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined): string | undefined => (typeof v === 'string' ? v : undefined)

/** A dimension's own URL: the default is written as no `by` at all; the department chip rides along. */
const byHref = (d: SpendDimension, dept: DeptFilter = ALL_DEPARTMENTS): string =>
  withQuery(d === DEFAULT_DIMENSION ? routes.register.spend : routes.register.spendBy(d), { dept: deptParam(dept) })

export default async function SpendPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const { locale } = await params
  const sp = await searchParams
  setRequestLocale(locale)
  const t = await getTranslations('register')
  const root = await getTranslations()
  const page = await loadRegister(locale as Locale)
  const frame = { page, current: routes.register.spend, title: t('nav.spend') }
  if (!page.tenant) return <RegisterFrame {...frame}>{null}</RegisterFrame>

  /* The page's state, from the URL. An unknown value is the default, never a 404 (tabs.ts). */
  const tabs = TABS.spend
  const asked = one(sp.view)
  const view = asked !== undefined && tabs.values.includes(asked) ? asked : tabs.default
  const by = spendDimension(one(sp.by))
  const all = view === 'spend' && one(sp.all) === '1'

  /* The department chips: the Departments experience, the Spend view (lib/ui/audience.ts). */
  const tenant = page.tenant
  const byDepartment = experienceOf({ accountKind: accountKindOf(tenant), activeMembers: tenant.activeMembers, departments: tenant.departments ?? 0 }) === 'departments'
  const live: LiveDepartment[] = byDepartment && view === 'spend' ? await asRegisterTenant(tenant, (tx) => liveDepartmentsIn(tx)) : []
  const dept = live.length > 0 ? resolveDeptFilter(deptFilterOf(one(sp.dept)), live) : ALL_DEPARTMENTS

  const here = view === 'price' ? routes.register.spendView('price') : all ? withQuery(byHref(by, dept), { all: '1' }) : byHref(by, dept)
  const rulesHref = withQuery(here, { sheet: 'rules' })
  const sheetKind = one(sp.sheet)
  const groupKey = one(sp.key)

  const today = clock().today()
  const now = clock().iso()
  const spend = await spendView(page.tenant, today, by, dept)
  const canConnect = page.can('register.source.connect')
  const reports = reachesReports(page.tenant.role) ? (
    <Button asChild variant="outline">
      <Link href={routes.register.reports} data-spend-reports-link="">
        {t('nav.reports')}
      </Link>
    </Button>
  ) : null

  /* NOTHING RECORDED: one sentence and, for a seat that connects sources, one outline action.
     No tabs, no Group by — a control over nothing is not drawn. */
  const chips =
    live.length > 0 ? (
      <DepartmentChips
        label={t('departments.label')}
        live={live}
        current={dept}
        hrefOf={(d) => withQuery(byHref(by), { dept: d })}
        words={{ all: t('departments.all'), none: t('departments.none') }}
        rule={t('departments.spendRule')}
      />
    ) : null

  /* A department with no spend in the window: the chips stay, so the reader can choose another. */
  if (spend.totalUsd === null && dept.kind !== 'all') {
    return (
      <RegisterFrame {...frame} actions={reports ?? undefined}>
        <div data-template="table" data-spend-empty="" className="flex flex-col gap-4">
          {chips}
          <EmptyState sentence={t('departments.empty')} />
        </div>
        {sheetKind === 'rules' ? <RulesSheet page={page} closeHref={here} /> : null}
      </RegisterFrame>
    )
  }

  if (spend.totalUsd === null) {
    return (
      <RegisterFrame {...frame} actions={reports ?? undefined}>
        <div data-template="table" data-spend-empty="">
          <EmptyState
            sentence={canConnect ? t('spend.empty') : t('spend.emptyReadOnly')}
            action={canConnect ? { label: t('sources.connect'), href: settingsHref('connections', { sheet: 'connect' }) } : undefined}
          />
        </div>
        {sheetKind === 'rules' ? <RulesSheet page={page} closeHref={here} /> : null}
      </RegisterFrame>
    )
  }

  const actions = (
    <>
      {view === 'spend' ? (
        <ViewSelect name="by" label={t('spend.groupBy')} value={byHref(by, dept)} options={SPEND_DIMENSIONS.map((d) => ({ value: byHref(d, dept), label: dimensionWord(t, d) }))} />
      ) : null}
      {/* "Rules" below 640px (`spend.rulesShort`), where the header row is a phone's width. */}
      <Button asChild variant="outline">
        <Link href={rulesHref} scroll={false} data-spend-rules-link="">
          <span className="max-sm:hidden">{t('spend.rules')}</span>
          <span className="sm:hidden">{t('spend.rulesShort')}</span>
        </Link>
      </Button>
      {reports}
    </>
  )

  const strip = (
    <PageTabs
      label={t('nav.spend')}
      scroll={false}
      items={tabs.values.map((v) => ({ label: root(tabs.labelKey(v)), href: v === tabs.default ? routes.register.spend : routes.register.spendView(v), current: v === view }))}
    />
  )

  let sheet: ReactNode = null
  if (sheetKind === 'rules') sheet = <RulesSheet page={page} closeHref={here} />
  else if (sheetKind === 'group' && groupKey !== undefined && view === 'spend') {
    sheet = <GroupSheet page={page} by={by} groupKey={groupKey} closeHref={here} rulesHref={rulesHref} dept={dept} />
  }

  /* The two views are tabs IN THE HEADER ROW (Round 4 · P15 / P15p), before Group by: a strip of their
     own between the header and the table put the table 48 px lower, past 200 px at 1440. */
  return (
    <RegisterFrame {...frame} actions={actions} tabs={strip}>
      {view === 'price' ? <PriceView page={page} now={now} /> : <SpendBody page={page} chips={chips} spend={spend} all={all} today={today} now={now} />}
      {sheet}
    </RegisterFrame>
  )
}

/* ── Spend ──────────────────────────────────────────────────────────────────────────────── */

async function SpendBody({
  page,
  chips,
  spend,
  all,
  today,
  now,
}: {
  page: RegisterPage
  chips: ReactNode
  spend: Awaited<ReturnType<typeof spendView>>
  all: boolean
  today: string
  now: string
}) {
  const t = await getTranslations('register')
  const root = await getTranslations()
  const tenant = page.tenant!
  const changes = await listPriceChanges(tenant, today)
  const by = spend.by
  const dept = spend.dept
  const at = spend.observedAt ?? now
  const fl = page.figureLabels
  const mh = page.methodHref

  const residual = spend.unattributedUsd !== null && !dec(spend.unattributedUsd).isZero()
  const { shown, more } = visibleRows(spend.rows, all)

  const rows: SpendTableRow[] = shown.map((r) => {
    const f = spendFigures(r, at)
    const href = withQuery(routes.register.spendGroup(by, r.key), { dept: deptParam(dept) })
    return {
      key: `${r.missing ? 'missing' : 'key'}:${r.key}`,
      href,
      cells: {
        name: (
          <InlineLink arrow={false} href={href} data-row-link="" data-spend-key={r.missing ? '' : r.key}>
            {spendKeyName(t, root, by, r)}
          </InlineLink>
        ),
        cost: f.cost,
        share: f.share,
        rate: f.rate,
      },
      mobile: {
        title: spendKeyText(t, root, by, r),
        chip: <FigureCell o={f.cost} column={{ unit: 'USD', decimals: 0 }} where="register:spend:table:cost" labels={fl} />,
        meta: (
          <>
            <FigureCell o={f.share} column={{ unit: '%', decimals: 1 }} where="register:spend:table:share" labels={fl} /> ·{' '}
            <FigureCell o={f.rate} column={{ unit: '$/M dTok', decimals: 2 }} where="register:spend:table:rate" labels={fl} />
          </>
        ),
      },
    }
  })
  if (more > 0) {
    const moreHref = withQuery(byHref(by, dept), { all: '1' })
    const words = t('spend.more', { n: count(more) })
    rows.push({
      key: 'more',
      href: moreHref,
      cells: {
        name: (
          <InlineLink arrow={false} href={moreHref} data-row-link="" data-spend-more="">
            {words}
          </InlineLink>
        ),
      },
      mobile: { title: words },
    })
  }

  return (
    <div data-template="table" data-spend-view="spend" data-by={by} className="flex flex-col gap-4">
      {chips}
      {/* A <div>, not a <p>: a <Figure> is a block frame, and a <p> cannot hold one. */}
      {dept.kind !== 'all' ? (
        /* One department: its total alone (the shares are the company's, see the header). */
        <div className="max-w-[68ch]" data-spend-sentence="" data-dept={dept.kind === 'one' ? dept.id : 'none'}>
          {fillParts(t.raw('departments.spendSentence') as string, {
            total: <Figure o={{ ...moneyObs(spend.totalUsd, 'USD', { observedAt: at, quality: 'measured', method: METHOD.dtok }), decimals: 0 }} where="register:spend:total" labels={fl} methodHref={mh} />,
          })}
        </div>
      ) : (
      <div className="max-w-[68ch]" data-spend-sentence="">
        {fillParts(t.raw('spend.sentence') as string, {
          total: <Figure o={{ ...moneyObs(spend.totalUsd, 'USD', { observedAt: at, quality: 'measured', method: METHOD.dtok }), decimals: 0 }} where="register:spend:total" labels={fl} methodHref={mh} />,
          attributed: <Figure o={pctObs(spend.coverage, { observedAt: at, method: METHOD.dtok })} where="register:spend:attributed" labels={fl} methodHref={mh} />,
          committed: <Figure o={pctObs(spend.committedShare, { observedAt: at, method: METHOD.dtok })} where="register:spend:committed" labels={fl} methodHref={mh} />,
        })}
        {residual ? (
          <span data-spend-residual="">
            {' '}
            {fillParts(t.raw('consumption.residualSentence') as string, {
              residual: <Figure o={{ ...moneyObs(spend.unattributedUsd, 'USD', { observedAt: at, quality: 'measured', method: METHOD.dtok }), decimals: 0 }} where="register:spend:residual" labels={fl} methodHref={mh} />,
            })}
          </span>
        ) : null}
      </div>
      )}

      <SpendTable
        where="register:spend:table"
        regionLabel={t('nav.spend')}
        columns={[
          { id: 'name', header: dimensionWord(t, by), width: '46%', clip: true },
          { id: 'cost', header: t('col.spendUsd'), unit: 'USD', decimals: 0 },
          { id: 'share', header: t('col.share'), unit: '%', decimals: 1 },
          { id: 'rate', header: t('spend.col.perMillion'), unit: '$/M dTok', decimals: 2 },
        ]}
        rows={rows}
        caption={{ observedAt: at }}
        labels={page.tableLabels}
        figureLabels={fl}
      />

      {/* ANNOUNCED LIST MOVES ON YOUR MIX (16 §6.3 item 5): the position page's blast radius, one
          step away; not drawn when nothing is announced. The hint is words, never a figure. */}
      {changes.length > 0 ? (
        <div className="border-t pt-3">
          <Fold
            name="list-prices"
            summary={t('spend.listPrices.title')}
            hint={changes.length === 1 ? t('spend.listPrices.one') : t('spend.listPrices.many', { n: count(changes.length) })}
          >
            <SpendTable
              where="register:spend:list-prices"
              regionLabel={t('spend.listPrices.title')}
              columns={[
                { id: 'model', header: t('col.model'), width: '30%', clip: true },
                { id: 'from', header: t('col.effectiveFrom') },
                { id: 'old', header: t('col.oldRate'), unit: '$/M dTok', decimals: 2, hideBelowMd: true },
                { id: 'next', header: t('col.newRate'), unit: '$/M dTok', decimals: 2 },
                { id: 'delta', header: t('col.monthlyDelta'), unit: 'USD', decimals: 0 },
              ]}
              rows={changes.map((b) => {
                const base = { observedAt: at, quality: 'measured' as const, method: METHOD.spread }
                const old = rateObs(b.oldRate, base)
                const next = rateObs(b.newRate, base)
                const delta = moneyObs(b.monthlyDeltaUsd, 'USD', { observedAt: at, method: METHOD.spread })
                return {
                  key: `${b.provider}:${b.model}:${b.effectiveFrom}`,
                  cells: {
                    model: (
                      <span translate="no" data-allow-digits>
                        {b.model}
                      </span>
                    ),
                    from: <Stamp iso={b.effectiveFrom} mode="dateOnly" />,
                    old,
                    next,
                    delta,
                  },
                  mobile: {
                    title: (
                      <span translate="no" data-allow-digits>
                        {b.model}
                      </span>
                    ),
                    chip: <FigureCell o={delta} column={{ unit: 'USD', decimals: 0 }} where="register:spend:list-prices:delta" labels={fl} />,
                    meta: (
                      <>
                        <Stamp iso={b.effectiveFrom} mode="dateOnly" /> · <FigureCell o={next} column={{ unit: '$/M dTok', decimals: 2 }} where="register:spend:list-prices:next" labels={fl} />
                      </>
                    ),
                  },
                }
              })}
              caption={{ observedAt: at }}
              labels={page.tableLabels}
              figureLabels={fl}
            />
          </Fold>
        </div>
      ) : null}
    </div>
  )
}

/* ── Price paid vs list ─────────────────────────────────────────────────────────────────── */

async function PriceView({ page, now }: { page: RegisterPage; now: string }) {
  const t = await getTranslations('register')
  const tenant = page.tenant!
  const positions = await pricePaidView(tenant)
  const fl = page.figureLabels

  /* Spend exists (the page checked), but no commitment has a price position to compare: one
     sentence saying there is nothing to compare with. Never an empty table. */
  if (positions.length === 0) {
    return (
      <div data-template="table" data-spend-view="price" className="flex flex-col gap-4">
        <EmptyState sentence={t('price.reasonNoComparison')} />
      </div>
    )
  }

  /* The mix in words and shares (T8), never `{posted_rate: 1}`. */
  const basisLabels = Object.fromEntries(REFERENCE_BASIS.map((b) => [b, t(`basis.${b}`)])) as Record<ReferenceBasis, string>

  const rows: SpendTableRow[] = positions.map(({ commitmentId, label, spread: s }) => {
    const base = { observedAt: s.computedAt || now, method: METHOD.spread, methodologyVersion: s.engineVersion }
    const paid = rateObs(s.realisedCommittedRate, base)
    const list = rateObs(s.sameMixListRate, { ...base, quality: s.sameMixListRate ? 'derived' : 'unmeasurable' })
    const spread = { ...moneyObs(s.spreadTotalUsd, 'USD', base), decimals: 0 }
    /* GREYED ABOVE 0.80 (Invariant 18; 05 §2.6): while posted and modelled prices are more than
       0.80 of the mix, the dollar difference is a suppressed slot — its reason in `title` and
       `data-reason`, the amount in muted ink — exactly as the commitment page draws it. */
    const diff: AppObservation =
      s.dollarHeadlineSuppressed && s.spreadTotalUsd !== null ? { ...spread, suppressed: { reason: 'posted_modelled_share_over_0_80', show: money(s.spreadTotalUsd, 'USD', 0) } } : spread
    const href = routes.register.commitment(commitmentId)
    return {
      key: commitmentId,
      href,
      cells: {
        label: (
          <InlineLink arrow={false} href={href} data-row-link="">
            {label}
          </InlineLink>
        ),
        paid,
        list,
        diff,
        basis: <BasisMix mix={s.referenceBasisMix} labels={basisLabels} className="text-footnote" />,
      },
      mobile: {
        title: label,
        chip: <FigureCell o={diff} column={{ unit: 'USD', decimals: 0 }} where="register:spend:price:diff" labels={fl} />,
        meta: (
          <>
            <FigureCell o={paid} column={{ unit: '$/M dTok', decimals: 2 }} where="register:spend:price:paid" labels={fl} /> ·{' '}
            <FigureCell o={list} column={{ unit: '$/M dTok', decimals: 2 }} where="register:spend:price:list" labels={fl} />
          </>
        ),
      },
    }
  })

  return (
    <div data-template="table" data-spend-view="price" className="flex flex-col gap-4">
      <p className="m-0" data-price-rule="">
        {t('price.listNotIndex')}
      </p>
      <SpendTable
        where="register:spend:price"
        regionLabel={t('spend.views.price')}
        columns={[
          { id: 'label', header: t('col.commitment'), width: '30%', clip: true },
          { id: 'paid', header: t('spend.price.paid'), unit: '$/M dTok', decimals: 2 },
          { id: 'list', header: t('spend.price.list'), unit: '$/M dTok', decimals: 2 },
          { id: 'diff', header: t('spend.price.diff'), unit: 'USD', decimals: 0 },
          { id: 'basis', header: t('spend.price.basis'), hideBelowMd: true },
        ]}
        rows={rows}
        caption={{ observedAt: now }}
        labels={page.tableLabels}
        figureLabels={fl}
      />
    </div>
  )
}
