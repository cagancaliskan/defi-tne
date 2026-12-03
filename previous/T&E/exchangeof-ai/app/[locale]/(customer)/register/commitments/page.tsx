/* /register/commitments — Commitments (W3-L1, 26 Sep 2026; w3-register.md §4.1, §4.9; BUILD-SPEC-W3-7
   §3.3, §7.1 P11 / P11a; DESIGN-DIRECTION T2). What this organisation holds, and when it runs out.

   ONE LIST, ONE ORDER, ONE CHART. /register/timeline (a date axis and eight columns), /register/position
   (committed by expiry) and /register/stranding (the likely-unused table) retire into this page at the
   batch's closing gate, and /register/lease becomes its second view:

     Commitments                                            [⋯]  [ Add commitment ]
     [All]  Accounting checks                               ← company seats that review or export
     Ending in the next twelve months                       ← the one chart (rule 8), All only
     Oct 2026 · Ends $220,000 · Used so far $96,000 · Not used yet $124,000
     Likely unused is an early estimate. Unverified commitments stay internal until someone else checks them.
     ┌ Commitment · Ends · Amount · Likely unused · Status ┐   whole row opens the record

   · ALL. Five columns and no sort control (W3-D7): active commitments by their end date — an umbrella
     by its soonest member, its members directly under it, indented, no glyph — and ended ones last.
     The Azure exchange cutoff is "Act by 1 Feb 2027" in the Ends cell, not a marker on an axis. An
     amount is in its own currency, whole units, never summed (ADR-06); the chart alone sums, in
     US-dollar reference, and says so. "Likely unused" is a figure, "Not enough history" (words, never
     $0) when the forecast refused, "See below" on an umbrella (only its members count), or the dash.
     The status is one chip (components/register/commitment-status.ts). The provider's name follows
     the label only when the label does not say it (W3-D8) — no dot, no icon (V8).
   · ACCOUNTING CHECKS (`?view=accounting`, W3-D9, J17, J35). The lease screen as a view of the same
     commitments: the result, Draft / Reviewed / Waits for the terms, and Review… on a draft for the
     seat that signs it off — a finance seat, or an owner while the company has none (the same
     question the action asks, lib/queries/register/lease-review.ts). A one-person owner reviews here,
     beside Download the schedule. Only for a company seat holding `register.lease.review` or
     `register.export`; a personal account has no tabs, and `?view=accounting` is All (solo.md §3.3).

   · DEPARTMENTS (Round 3 · Stage 3). In the Departments experience a chip row — All · each live
     department · No department (components/settings/department-chips.tsx) — narrows All to the
     commitments filed under one (`register.commitment_department`, 0208; `?dept=<id|none>`,
     lib/queries/register/department-filter.ts). The chart is the company's twelve months and is
     drawn under All only.

   No intro: two constant sentences, each a rule a reader must see before trusting a row. No number
   box. Under 640px each row is two lines (DataTable `stackBelow`) and nothing scrolls sideways.

   Carries its W7 marker from the start (`data-template="table"`, BUILD-SPEC-W3-7 §0). */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { MoreMenu } from '@/components/app/more-menu'
import { PageTabs } from '@/components/app/page-header'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { EarlyEstimate } from '@/components/figure/early-estimate'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { ActionButton } from '@/components/register/action-button'
import { commitmentStatus, providerSuffix, statusChip } from '@/components/register/commitment-status'
import { CommitmentsChart, type EndingBar } from '@/components/register/commitments-chart'
import { DepartmentChips } from '@/components/settings/department-chips'
import { chartable } from '@/lib/ui/observations'
import { RegisterFrame, loadRegister, type RegisterPage } from '@/components/register/frame'
import { METHOD, moneyObs, termQuality } from '@/components/register/obs'
import { fillParts } from '@/components/register/sentence'
import { RegisterTable, type RegisterRow } from '@/components/register/table'
import { Button } from '@/components/ui/button'
import { dec } from '@/domain/decimal'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { reviewLeaseAction } from '@/lib/actions/register/lease'
import { clock } from '@/lib/clock'
import { dateOnly, money, type Unit } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { listCommitmentsIn, type CommitmentRow } from '@/lib/queries/register/commitments'
import {
  ALL_DEPARTMENTS,
  commitmentDepartmentsIn,
  commitmentPasses,
  deptFilterOf,
  liveDepartmentsIn,
  resolveDeptFilter,
  type LiveDepartment,
} from '@/lib/queries/register/department-filter'
import { latestForecastsIn, latestLeasesIn, listingsByCommitmentIn, type ForecastRow, type LeaseRow } from '@/lib/queries/register/computations'
import { endingByMonthIn, type EndingMonth } from '@/lib/queries/register/ending'
import { financeReviewersOf, mayReviewLease } from '@/lib/queries/register/lease-review'
import { qualityOfForecast } from '@/lib/queries/register/observations'
import { asRegisterTenant } from '@/lib/queries/register/sql'
import { frameworkName } from '@/lib/register/framework'
import { routes, withQuery } from '@/lib/routes'
import { accountKindOf, experienceOf } from '@/lib/ui/audience'
import { providerLabel } from '@/lib/ui/labels'

type Tr = Awaited<ReturnType<typeof getTranslations>>

const one = (v: string | string[] | undefined): string | undefined => (typeof v === 'string' ? v : undefined)

/** "Oct 2026": fmt-v0's date words without the day, the same in both locales (lib/fmt/plot.ts). */
const monthWord = (ym: string): string => dateOnly(`${ym}-01`).split(' ').slice(1).join(' ')

export default async function CommitmentsPage({ params, searchParams }: PageProps<'/[locale]/register/commitments'>) {
  const { locale } = await params
  const sp = await searchParams
  setRequestLocale(locale)
  const t = await getTranslations('register')
  const page = await loadRegister(locale as Locale)
  const frame = { page, current: routes.register.commitments, title: t('commitments.title') }
  if (!page.tenant) return <RegisterFrame {...frame}>{null}</RegisterFrame>

  /* THE VIEWS (W3-D9). Drawn only for a company seat that reviews or exports accounting checks; any
     other seat reads All whatever the address says (an unknown or refused view is the default, never
     a 404 and never an empty body — lib/nav/tabs.ts). */
  const views = page.tenant.accountKind !== 'personal' && (page.can('register.lease.review') || page.can('register.export'))
  const view = views && one(sp.view) === 'accounting' ? 'accounting' : 'all'
  const strip = views ? (
    <PageTabs
      label={t('commitments.title')}
      scroll={false}
      items={[
        { label: t('commitments.views.all'), href: routes.register.commitments, current: view === 'all' },
        { label: t('commitments.views.accounting'), href: routes.register.accounting(), current: view === 'accounting' },
      ]}
    />
  ) : null

  return view === 'accounting' ? <AccountingView page={page} strip={strip} /> : <AllView page={page} strip={strip} deptParam={one(sp.dept)} />
}

/* ── All ────────────────────────────────────────────────────────────────────────────────── */

async function AllView({ page, strip, deptParam }: { page: RegisterPage; strip: ReactNode; deptParam?: string }) {
  const t = await getTranslations('register')
  const c = await getTranslations('common')
  const root = await getTranslations()
  const tenant = page.tenant!
  const frame = { page, current: routes.register.commitments, title: t('commitments.title') }
  const today = clock().today()
  const now = clock().iso()

  /* The department chips: the Departments experience only (lib/ui/audience.ts `experienceOf`). */
  const byDepartment = experienceOf({ accountKind: accountKindOf(tenant), activeMembers: tenant.activeMembers, departments: tenant.departments ?? 0 }) === 'departments'
  const { all, forecasts, listings, ending, live, filedUnder } = await asRegisterTenant(tenant, async (tx) => ({
    all: await listCommitmentsIn(tx),
    forecasts: await latestForecastsIn(tx),
    listings: await listingsByCommitmentIn(tx),
    ending: await endingByMonthIn(tx, today),
    live: byDepartment ? await liveDepartmentsIn(tx) : ([] as LiveDepartment[]),
    filedUnder: byDepartment ? await commitmentDepartmentsIn(tx) : new Map<string, string>(),
  }))
  const dept = byDepartment && live.length > 0 ? resolveDeptFilter(deptFilterOf(deptParam), live) : ALL_DEPARTMENTS
  const commitments = all.filter((x) => commitmentPasses(dept, filedUnder.get(x.id) ?? null))
  const chips =
    byDepartment && live.length > 0 && all.length > 0 ? (
      <div className="mb-4">
        <DepartmentChips
          label={t('departments.label')}
          live={live}
          current={dept}
          hrefOf={(d) => withQuery(routes.register.commitments, { dept: d })}
          words={{ all: t('departments.all'), none: t('departments.none') }}
        />
      </div>
    ) : null

  const canWrite = page.can('register.commitment.write')
  const add = canWrite ? (
    <Button asChild>
      <Link href={routes.register.commitmentNew}>{t('commitments.add')}</Link>
    </Button>
  ) : null
  /* The CSV of every commitment. The seat that may download it holds `register.export` — the gate
     its handler carries (V27; SR2 PR-02), beside Commitments since B1-R. */
  const more = page.can('register.export') ? (
    <MoreMenu label={t('commitments.more.label')} items={[{ label: t('commitments.more.export'), href: `/${page.locale}${routes.register.commitmentsExport}`, download: true, testId: 'commitments-export' }]} />
  ) : null
  const actions = more || add ? (
    <>
      {more}
      {add}
    </>
  ) : null

  if (commitments.length === 0) {
    return (
      <RegisterFrame {...frame} actions={actions} tabs={strip}>
        <div data-template="table" data-commitments-view="all" data-commitments-empty="">
          {chips}
          {all.length > 0 ? (
            /* Filed under nothing here: the department is empty, not the register. */
            <EmptyState sentence={t('departments.empty')} />
          ) : (
            <EmptyState
              sentence={canWrite ? t('commitments.empty') : t('commitments.emptyReadOnly')}
              action={canWrite ? { label: t('commitments.add'), href: routes.register.commitmentNew } : undefined}
            />
          )}
        </div>
      </RegisterFrame>
    )
  }

  const relative = c.raw('relative') as RelativeLabels
  const fl = page.figureLabels
  const ordered = orderCommitments(commitments, today)
  const umbrellas = new Set(commitments.filter((x) => x.leafCount > 0).map((x) => x.id))
  const estimateWords = c('figure.earlyEstimate')

  const prepared = ordered.map(({ row: x, depth }) => ({ x, depth, unused: unusedOf(t, x, forecasts.get(x.id), umbrellas.has(x.id), fl) }))
  /* The rule sentence names what "Likely unused" is only when the column holds one. */
  const shownEstimate = prepared.some((p) => p.unused.figure !== null)
  const rows: RegisterRow[] = prepared.map(({ x, depth, unused }) => {
    const status = commitmentStatus({ termsPending: x.termsPending, dataQuality: x.dataQuality, listingState: listings.get(x.id)?.state ?? null })
    const chip = statusChip(status, { canWrite })
    const chipNode = <StateChip code={chip.code} gloss={root(chip.key)} tone={chip.tone} />
    const providerName = providerLabel(root, x.provider)
    const suffix = providerSuffix(x.label, { code: x.provider, name: providerName })
    const ends = endsOf(t, x, today, now, relative)
    const amount = (
      <FigureCell
        o={moneyObs(x.amount, x.currency, { observedAt: x.updatedAt || now, quality: termQuality(x.dataQuality), usdRef: x.amountUsdRef })}
        column={{ unit: (x.currency === 'TRY' ? 'TRY' : 'USD') as Unit, decimals: 0 }}
        where="register:commitments:amount"
        labels={fl}
      />
    )
    const href = routes.register.commitment(x.id)
    return {
      key: x.id,
      href,
      depth,
      emphasis: umbrellas.has(x.id),
      cells: {
        label: (
          <span data-starts-on={x.startsOn} data-ends-on={x.endsOn} data-status={status}>
            <InlineLink arrow={false} href={href} data-row-link="">
              {x.label}
            </InlineLink>
            {suffix ? (
              <span className="ml-2 font-normal text-muted-foreground" title={x.provider} data-code={x.provider}>
                {suffix}
              </span>
            ) : null}
          </span>
        ),
        ends,
        amount,
        unused: unused.cell,
        status: chipNode,
      },
      mobile: {
        title: x.label,
        chip: chipNode,
        meta: (
          <>
            {ends} · {amount}
            {unused.figure ? <> · {fillParts(t.raw('commitment.fact.unused') as string, { value: unused.figure, estimate: estimateWords })}</> : null}
            {unused.words ? <> · {unused.words}</> : null}
          </>
        ),
      },
    }
  })

  const unverified = commitments.some((x) => x.dataQuality !== 'verified')
  // The company's twelve months: drawn under All only, never beside one department's rows.
  const chart = dept.kind === 'all' ? chartRegion(t, ending) : null

  return (
    <RegisterFrame {...frame} actions={actions} tabs={strip}>
      <div data-template="table" data-commitments-view="all" className="flex flex-col">
        {chips}
        {chart}
        {shownEstimate ? (
          /* THE RULE SENTENCE (T2 "constant sentence", ≤ 20 words): what "Likely unused" is — the two
             words open the one sentence that says why. Who sees an unverified row (05 §2.4) is a
             fold under the table, not a second sentence over it (Round 4 · P11). */
          <p className="mt-0 mb-2 text-footnote text-muted-foreground" data-commitments-rule="">
            {fillParts(t.raw('commitments.estimateRule') as string, { estimate: <EarlyEstimate /> })}
          </p>
        ) : null}
        <RegisterTable
          where="register:commitments"
          regionLabel={t('commitments.title')}
          columns={[
            { id: 'label', header: t('col.commitment') },
            { id: 'ends', header: t('col.endsOn'), width: '19ch' },
            { id: 'amount', header: t('col.amount'), align: 'right', width: '14ch' },
            { id: 'unused', header: t('col.expectedStranded'), align: 'right', width: '19ch' },
            { id: 'status', header: t('col.status'), width: '20ch' },
          ]}
          rows={rows}
          caption={{ observedAt: now, note: t('commitments.caption') }}
          labels={page.tableLabels}
          figureLabels={fl}
          stackBelow="sm"
        />
        {unverified ? (
          <Fold name="unverified-rule" summary={t('commitments.internalFold')} className="mt-3">
            <p className="m-0 text-footnote text-muted-foreground" data-commitments-internal="">
              {t('commitments.internalRule')}
            </p>
          </Fold>
        ) : null}
      </div>
    </RegisterFrame>
  )
}

/** Active groups by their soonest end, ascending; ended commitments after them. A group is a
 *  top-level commitment and, directly under it, its members (active first, by end date), each a
 *  level deeper — a member that is itself an umbrella keeps its own members under it. A member whose
 *  umbrella is not in the list stands on its own. */
function orderCommitments(all: readonly CommitmentRow[], today: string): { row: CommitmentRow; depth: number }[] {
  const ids = new Set(all.map((x) => x.id))
  const ended = (x: CommitmentRow) => x.endsOn < today
  const late = (x: CommitmentRow) => (ended(x) ? 1 : 0)
  const byEnd = (a: CommitmentRow, b: CommitmentRow) =>
    late(a) - late(b) || (a.endsOn < b.endsOn ? -1 : a.endsOn > b.endsOn ? 1 : a.label < b.label ? -1 : a.label > b.label ? 1 : 0)
  const members = new Map<string, CommitmentRow[]>()
  for (const x of all) {
    if (x.parentCommitmentId && ids.has(x.parentCommitmentId)) members.set(x.parentCommitmentId, [...(members.get(x.parentCommitmentId) ?? []), x])
  }
  const seen = new Set<string>()
  const tree = (x: CommitmentRow, depth: number): { row: CommitmentRow; depth: number }[] => {
    if (seen.has(x.id)) return [] // a cycle in the data draws each row once
    seen.add(x.id)
    return [{ row: x, depth }, ...[...(members.get(x.id) ?? [])].sort(byEnd).flatMap((k) => tree(k, depth + 1))]
  }
  const groups = all
    .filter((x) => !(x.parentCommitmentId && ids.has(x.parentCommitmentId)))
    .map((head) => {
      const rows = tree(head, 0)
      const live = rows.filter((r) => !ended(r.row)).map((r) => r.row.endsOn).sort()
      return { rows, active: live.length > 0, soonest: live[0] ?? head.endsOn, label: head.label }
    })
  groups.sort((a, b) => (a.active ? 0 : 1) - (b.active ? 0 : 1) || (a.soonest < b.soonest ? -1 : a.soonest > b.soonest ? 1 : a.label < b.label ? -1 : a.label > b.label ? 1 : 0))
  return groups.flatMap((g) => g.rows)
}

/** The Ends cell: "Act by 1 Feb 2027" while the exchange cutoff is ahead and before the end;
 *  "Ended 3 Sep 2026" after the end; otherwise "in 108 days" (the date in its title). */
function endsOf(t: Tr, x: CommitmentRow, today: string, now: string, relative: RelativeLabels): ReactNode {
  const cliff = x.exchangePolicyCliff
  if (cliff && cliff > today && cliff < x.endsOn) {
    return <span data-ends="act-by">{fillParts(t.raw('commitments.ends.actBy') as string, { date: <Stamp iso={cliff} mode="dateOnly" /> })}</span>
  }
  if (x.endsOn < today) {
    return <span data-ends="ended">{fillParts(t.raw('commitments.ends.ended') as string, { date: <Stamp iso={x.endsOn} mode="dateOnly" /> })}</span>
  }
  return <Relative iso={x.endsOn} now={now} labels={relative} />
}

/** The Likely unused cell. `figure` is set when the cell is a number (the rule sentence then says
 *  what kind of number it is); `words` when it is a sentence the stacked row repeats. */
function unusedOf(
  t: Tr,
  x: CommitmentRow,
  f: ForecastRow | undefined,
  umbrella: boolean,
  labels: RegisterPage['figureLabels'],
): { cell: ReactNode; figure: ReactNode | null; words: string | null } {
  if (umbrella) {
    const w = t('commitments.unused.seeMembers')
    return { cell: <span className="text-muted-foreground">{w}</span>, figure: null, words: null }
  }
  if (!f) return { cell: '—', figure: null, words: null }
  if (qualityOfForecast(f.quality) === 'unmeasurable') {
    const w = t('commitments.unused.notEnough')
    return { cell: <span className="text-muted-foreground" data-unused="not-enough">{w}</span>, figure: null, words: w }
  }
  if (f.strandedP50 === null) return { cell: '—', figure: null, words: null }
  const figure = (
    <FigureCell
      o={moneyObs(f.strandedP50, f.currency, { observedAt: f.computedAt || x.updatedAt, quality: qualityOfForecast(f.quality), method: METHOD.strand, methodologyVersion: f.modelVersion })}
      column={{ unit: (f.currency === 'TRY' ? 'TRY' : 'USD') as Unit, decimals: 0 }}
      where="register:commitments:unused"
      labels={labels}
    />
  )
  return { cell: figure, figure, words: null }
}

/** The chart region: the chart when twelve months say something, one sentence when nothing ends in
 *  them, and nothing at all when what ends is flat across the year (a chart must earn its place). */
function chartRegion(t: Tr, ending: readonly EndingMonth[]): ReactNode {
  const resting = ending.findIndex((m) => dec(m.endsUsd).greaterThan(0))
  if (resting < 0) {
    return (
      <p className="mt-0 mb-4 text-footnote text-muted-foreground" data-commitments-chart-none="">
        {t('commitments.chart.none')}
      </p>
    )
  }
  const bars: EndingBar[] = ending.map((m) => {
    const ends = dec(m.endsUsd)
    const used = dec(m.usedUsd)
    const rest = ends.minus(used)
    return {
      label: monthWord(m.month),
      readout: t('commitments.chart.readout', { month: monthWord(m.month), ends: money(ends, 'USD', 0), used: money(used, 'USD', 0), rest: money(rest, 'USD', 0) }),
      used: used.toNumber(),
      rest: rest.toNumber(),
    }
  })
  if (!chartable(bars.map((b) => b.used + b.rest))) return null
  return (
    <CommitmentsChart
      title={t('commitments.chart.title')}
      bars={bars}
      resting={resting}
      basis={t('commitments.chart.basis')}
      seriesNames={[t('commitments.chart.used'), t('commitments.chart.rest')]}
    />
  )
}

/* ── Accounting checks ──────────────────────────────────────────────────────────────────── */

type Check = { c: CommitmentRow; lease: LeaseRow | null; state: 'draft' | 'reviewed' | 'waits' }

const STATE_ORDER: Record<Check['state'], number> = { draft: 0, reviewed: 1, waits: 2 }

async function AccountingView({ page, strip }: { page: RegisterPage; strip: ReactNode }) {
  const t = await getTranslations('register')
  const tenant = page.tenant!
  const frame = { page, current: routes.register.commitments, title: t('commitments.title') }
  const now = clock().iso()

  const { commitments, leases } = await asRegisterTenant(tenant, async (tx) => ({ commitments: await listCommitmentsIn(tx), leases: await latestLeasesIn(tx) }))

  /* A commitment is in this view once the job has screened it, or while its terms wait to be entered
     (the job screens nothing until they are — F5 — and the reader is told why it is not here yet). */
  const checks: Check[] = commitments
    .filter((c) => leases.has(c.id) || c.termsPending.length > 0)
    .map((c) => {
      const lease = leases.get(c.id) ?? null
      const state: Check['state'] = c.termsPending.length > 0 ? 'waits' : lease?.reviewedBy ? 'reviewed' : 'draft'
      return { c, lease, state }
    })
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || (a.c.endsOn < b.c.endsOn ? -1 : a.c.endsOn > b.c.endsOn ? 1 : 0))

  /* WHO SIGNS OFF (DECISIONS-SPEC D14, J17, J35). A finance seat; an owner only while the company has
     no active finance seat — the question lib/actions/register/lease.ts asks, so Review is drawn
     exactly where the action takes it. A read that fails draws no Review for an owner (fail closed). */
  const holdsReview = page.can('register.lease.review')
  let reviewers: string[] | null = []
  if (holdsReview && tenant.role === 'owner') {
    try {
      reviewers = await financeReviewersOf(tenant.tenantId)
    } catch {
      reviewers = null
    }
  }
  const canReview = reviewers !== null && mayReviewLease(tenant.role, holdsReview, reviewers)
  const othersReview = holdsReview && tenant.role === 'owner' && reviewers !== null && reviewers.length > 0

  /* The banner's `finance_reviews` names people this page did not read into it; the page says it
     itself, above the table, so the banner keeps the area's plain fallback. */
  const { finance_reviews: _unfilled, ...messages } = page.banner.messages
  void _unfilled
  const banner = { ...page.banner, messages }

  const reviewed = checks.filter((x) => x.state === 'reviewed').length
  const mayExport = page.can('register.export')
  /* Download the schedule: a file, not a page — a native <a download> in the stock outline Button,
     drawn only when there is a reviewed result to put in it (the handler moved here at B1-R, V27). */
  const actions =
    mayExport && reviewed > 0 ? (
      <Button asChild variant="outline">
        <a href={`/${page.locale}${routes.register.accountingExport}`} download data-accounting-download="">
          {t('accounting.download')}
        </a>
      </Button>
    ) : null

  if (checks.length === 0) {
    return (
      <RegisterFrame {...frame} tabs={strip}>
        <div data-template="table" data-commitments-view="accounting" data-commitments-empty="">
          <EmptyState sentence={t('lease.empty')} />
        </div>
      </RegisterFrame>
    )
  }

  const frameworks = new Set(checks.flatMap((x) => (x.lease ? [x.lease.framework] : [])))
  const standard = frameworks.size === 1 ? [...frameworks][0]! : null

  const rows: RegisterRow[] = checks.map(({ c, lease, state }) => {
    const href = routes.register.commitment(c.id)
    const reviewable = state === 'draft' && lease !== null && canReview
    const chip =
      state === 'waits' ? (
        <StateChip code="terms_pending" gloss={t('accounting.status.waits')} tone="progress" />
      ) : state === 'reviewed' ? (
        <StateChip code="reviewed" gloss={t('accounting.status.reviewed')} tone="done" />
      ) : (
        <StateChip code="draft" gloss={t('accounting.status.draft')} tone={canReview ? 'action' : 'progress'} />
      )
    const result = lease ? (
      <span className="inline-block first-letter:uppercase" title={lease.verdict} data-code={lease.verdict}>
        {t(`enum.leaseVerdict.${lease.verdict}`)}
      </span>
    ) : (
      '—'
    )
    const name = (
      <InlineLink arrow={false} href={href} data-row-link="">
        {c.label}
      </InlineLink>
    )
    const review =
      reviewable && lease ? (
        /* Signing off files a name against the machine's result and opens the schedule to it
           (Invariant 18). Nothing puts it back to draft, so it asks first. */
        <ActionButton
          action={reviewLeaseAction}
          locale={page.locale}
          hidden={{ assessmentId: lease.id }}
          label={t('accounting.review')}
          pendingLabel={t('common.working')}
          banner={banner}
          confirm={{ title: t('lease.reviewConfirm.title'), consequence: t('lease.reviewConfirm.consequence'), cancel: t('lease.reviewConfirm.cancel'), submit: t('lease.reviewConfirm.submit') }}
          refreshOnOk
        />
      ) : null
    /* A row that carries Review is not itself a link: under 640px the stacked row would be a link
       holding a form. Its name is the link there, and Review sits where the chip would (J35: the
       review stays beside the schedule at every width). Every other row opens its record whole. */
    return {
      key: c.id,
      ...(reviewable ? {} : { href }),
      cells: { label: name, result, status: chip, review },
      mobile: reviewable
        ? { title: name, chip: review, meta: <>{result} · {t('accounting.status.draft')}</> }
        : { title: c.label, chip, meta: result },
    }
  })
  const anyReview = checks.some((x) => x.state === 'draft' && x.lease !== null && canReview)

  /* THE RULE (Invariant 18), said once: a quick screen, a draft until someone reviews it, and only
     reviewed results in the schedule — then the one framework every row uses, and who reviews when it
     is not this reader. */
  const rest = [
    reviewed === 0 ? t('accounting.noneReviewed') : t('accounting.exportRule'),
    ...(standard ? [t('accounting.standardAll', { framework: frameworkName(standard) })] : []),
    ...(othersReview ? [t('refusals.finance_reviews', { names: listOf(reviewers ?? [], page.locale), org: page.session?.organizationName ?? '—' })] : []),
  ]

  return (
    <RegisterFrame {...frame} actions={actions} tabs={strip}>
      <div data-template="table" data-commitments-view="accounting" className="flex flex-col">
        {/* ONE SENTENCE (≤ 20 words) over the table; what reaches the schedule, the one framework and
            who reviews are a fold UNDER the table (Round 4 · P11a), so the table starts inside 200 px. */}
        <p className="mt-0 mb-3 text-footnote text-muted-foreground" data-accounting-rule="" data-framework={standard ?? undefined}>
          {t('accounting.rule')}
        </p>
        <RegisterTable
          where="register:commitments:accounting"
          regionLabel={t('commitments.views.accounting')}
          columns={[
            { id: 'label', header: t('col.commitment') },
            { id: 'result', header: t('col.verdict'), width: '34ch' },
            { id: 'status', header: t('col.status'), width: '22ch' },
            ...(anyReview ? [{ id: 'review', header: t('col.review'), width: '14ch' }] : []),
          ]}
          rows={rows}
          caption={{ observedAt: now }}
          labels={page.tableLabels}
          figureLabels={page.figureLabels}
          stackBelow="sm"
        />
        <Fold name="accounting-rule-more" summary={t('accounting.more')} className="mt-3">
          <p className="m-0 text-footnote text-muted-foreground" data-accounting-rule-more="">
            {rest.join(' ')}
          </p>
        </Fold>
      </div>
    </RegisterFrame>
  )
}
