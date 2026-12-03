/* Compliance › Records — the six views' bodies (Wave 6, W6-L2, 26 Sep 2026; w6-staff-merges.md §6.7;
   BUILD-SPEC-W3-7 V12, §7.1 P29). The examiner's page: what compliance screened, decided,
   penalised, halted, measured and changed, and when.

     Screening    When · Checked · Hits · Near misses                   sanctionsView (the delta runs)
     Decisions    When · What · Member · Outcome · By                   compliance/records.decisions
     Penalties    When · Member · Measure · Public · Appeal · Until     ladderEvents + appeals
     Halts        Scope · In force · Since · Until · By · Reason        halts (a row opens its sheet; a halt in
                                                                        force past CB4's four hours carries the
                                                                        neutral "Past the member notice window")
     Limits       Limit · Subject · Share · Cap · Breached              concentrationSnapshot + cardCapUsage
     Rule changes When · Rule · Was · Now · Why · By                    tmTuningLog

   EVERY ZERO IS KEPT (plan rule 4, examiner pages). A count of nought is printed as nought through
   <Rate>, never an empty cell; a view whose read returns no row says so in its one sentence
   (`records.zero.*`) — nothing is hidden because it is zero. No number box, no chart (the old
   pages' AreaChart and Band charts, the legend block and the role-code lists are gone), no date
   line under a table. Rows are 40px, 32px past twenty-five.

   THE SESSION IS THE PAGE'S. Each view is handed the session the page's gate admitted (the page
   rule, AND the view's own `QUERY_READ` rule, asked with the whole href), and reads nothing else:
   no session of its own, no URL. Data scope is the old pages': `halts()` still gives ops_admin its
   own `secret_reads` halts in full and every other one as scope and times only (ADR-0012).

   Composed from house components only (A6 §11: `ComplianceTable` over the stock table, `StateChip`,
   `EmptyState`, `InlineLink`); 21st.dev searched again 26 Sep 2026 for "audit records table with
   view tabs and download csv menu" — #29266, #28483, #23604, #25163, #15583, #28473, #10635, #23696,
   each already weighed and set aside in A6 §11 (colour-coded severity, icon tiles, bulk select,
   animated filters). Nothing installed. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import {
  appealStates,
  examinerDensity,
  limitRows,
  outcomeWord,
  percentOf,
  tuningValue,
  type RecordsView,
} from '@/components/compliance/records-model'
import { ComplianceTable, type ComplianceColumn, type ComplianceRow } from '@/components/compliance/table'
import { complianceTableLabels } from '@/components/compliance/table-labels'
import { Money, Rate, Stamp, StateChip } from '@/components/figure'
import type { AppSession } from '@/lib/auth/session'
import { fact } from '@/content/facts'
import { clock } from '@/lib/clock'
import { stamp } from '@/lib/fmt/fmt-v0'
import { appeals } from '@/lib/queries/compliance/appeals'
import { cardCapUsage, concentrationSnapshot } from '@/lib/queries/compliance/concentration'
import { halts } from '@/lib/queries/compliance/halts'
import { ladderEvents } from '@/lib/queries/compliance/ladder'
import { decisions, type DecisionRow } from '@/lib/queries/compliance/records'
import { sanctionsView } from '@/lib/queries/compliance/sanctions'
import { tmTuningLog } from '@/lib/queries/compliance/tm'
import { routes } from '@/lib/routes'

export type RecordsViewProps = {
  session: AppSession
  /** `?done=` as the page read it: `halted` (the Halt… sheet) or `tuned` (the tuning form). */
  done: string | null
}

/** A view's one sentence when its read returned no row. */
function Zero({ view, sentence }: { view: RecordsView; sentence: string }) {
  return (
    <div data-records-zero={view}>
      <EmptyState sentence={sentence} />
    </div>
  )
}

/** A count, printed as a count — nought included. */
const n = (v: number): ReactNode => <Rate v={String(v)} unit="count" decimals={0} />

/** Yes or No, in the compliance namespace's words. */
const yesNoOf =
  (t: (key: 'records.yes' | 'records.no') => string) =>
  (b: boolean): string =>
    b ? t('records.yes') : t('records.no')

/** A status line above a view, after the reader's own act (a halt called, a rule change recorded). */
function Done({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="m-0 text-body text-foreground" data-records-done="">
      {children}
    </p>
  )
}

// ── Screening ─────────────────────────────────────────────────────────────────────────────

export async function ScreeningView({ session }: RecordsViewProps) {
  const [t, labels, data] = await Promise.all([getTranslations('compliance'), complianceTableLabels(), sanctionsView(session)])
  const runs = data.deltaRuns
  if (runs.length === 0) return <Zero view="screening" sentence={t('records.zero.screening')} />
  const columns: ComplianceColumn[] = [
    { id: 'when', header: t('records.col.when'), width: '18ch' },
    { id: 'checked', header: t('records.col.checked'), align: 'right', width: '12ch' },
    { id: 'hits', header: t('sanctions.hits'), align: 'right', width: '12ch' },
    { id: 'near', header: t('sanctions.nearMisses'), align: 'right', width: '14ch' },
  ]
  const rows: ComplianceRow[] = runs.map((r) => ({
    key: r.runAt,
    cells: { when: <Stamp iso={r.runAt} />, checked: n(r.screened), hits: n(r.hits), near: n(r.nearMisses) },
    mobile: {
      title: <Stamp iso={r.runAt} />,
      meta: (
        <>
          {t('records.col.checked')} {n(r.screened)} · {t('sanctions.hits')} {n(r.hits)} · {t('sanctions.nearMisses')} {n(r.nearMisses)}
        </>
      ),
    },
  }))
  return (
    <ComplianceTable columns={columns} rows={rows} labels={labels} where="compliance/records:screening" regionLabel={t('records.views.screening')} density={examinerDensity(rows.length)} stackBelow="sm" />
  )
}

// ── Decisions (and the member file's History) ─────────────────────────────────────────────

/** Decided rows as a table: When · What · Member · Outcome · By. The member file drops Member.
 *  Awaited as a function by its two callers (this view and the member file's History), not
 *  mounted as a nested component. */
export async function decisionsTable({ rows: decided, member = true, where }: { rows: readonly DecisionRow[]; member?: boolean; where: string }) {
  const [t, labels] = await Promise.all([getTranslations('compliance'), complianceTableLabels()])
  const outcome = (d: DecisionRow): string => {
    const word = outcomeWord(d.kind, d.outcome)
    return word ? t(`records.outcome.${word}`) : d.outcome
  }
  const columns: ComplianceColumn[] = [
    { id: 'when', header: t('records.col.when'), width: '14ch' },
    { id: 'what', header: t('records.col.what'), width: '20ch' },
    ...(member ? [{ id: 'member', header: t('records.col.member'), width: '24ch', clip: true }] : []),
    { id: 'outcome', header: t('records.col.outcome'), width: '22ch', clip: true },
    { id: 'by', header: t('records.col.by'), width: '18ch', clip: true },
  ]
  const rows: ComplianceRow[] = decided.map((d) => ({
    key: `${d.kind}:${d.id}`,
    cells: {
      when: <Stamp iso={d.at} mode="date" />,
      what: t(`todo.kind.${d.kind}`),
      member: d.subject ?? '—',
      outcome: outcome(d),
      by: d.byName ?? '—',
    },
    mobile: {
      title: member ? `${t(`todo.kind.${d.kind}`)} · ${d.subject ?? '—'}` : t(`todo.kind.${d.kind}`),
      meta: (
        <>
          {outcome(d)} · {d.byName ?? '—'} · <Stamp iso={d.at} mode="date" />
        </>
      ),
    },
  }))
  return <ComplianceTable columns={columns} rows={rows} labels={labels} where={where} regionLabel={t('records.views.decisions')} density={examinerDensity(rows.length)} stackBelow="sm" />
}

export async function DecisionsView({ session }: RecordsViewProps) {
  const [t, rows] = await Promise.all([getTranslations('compliance'), decisions(session)])
  if (rows.length === 0) return <Zero view="decisions" sentence={t('records.zero.decisions')} />
  return decisionsTable({ rows, where: 'compliance/records:decisions' })
}

// ── Penalties and appeals ─────────────────────────────────────────────────────────────────

export async function PenaltiesView({ session }: RecordsViewProps) {
  const [t, labels, events, filed] = await Promise.all([getTranslations('compliance'), complianceTableLabels(), ladderEvents(session), appeals(session)])
  if (events.length === 0) return <Zero view="penalties" sentence={t('records.zero.penalties')} />
  const yesNo = yesNoOf(t)
  const appealOf = appealStates([...filed.open, ...filed.decided])
  const appealWord = (id: string): string => {
    const s = appealOf.get(id)
    return s === undefined ? '—' : s === 'open' ? t('appeals.open') : t(`records.outcome.${s}`)
  }
  const columns: ComplianceColumn[] = [
    { id: 'when', header: t('records.col.when'), width: '14ch' },
    { id: 'member', header: t('records.col.member'), width: '24ch', clip: true },
    { id: 'measure', header: t('records.col.measure'), width: '16ch' },
    { id: 'public', header: t('records.col.public'), width: '10ch' },
    { id: 'appeal', header: t('records.col.appeal'), width: '14ch' },
    { id: 'until', header: t('records.col.until'), width: '14ch' },
  ]
  const rows: ComplianceRow[] = events.map((e) => ({
    key: e.id,
    cells: {
      when: <Stamp iso={e.at} mode="date" />,
      member: e.tenantName,
      measure: t(`records.measure.${e.step}`),
      public: yesNo(e.public),
      appeal: appealWord(e.id),
      until: e.liftedAt ? <Stamp iso={e.liftedAt} mode="date" /> : '—',
    },
    mobile: {
      title: `${e.tenantName} · ${t(`records.measure.${e.step}`)}`,
      meta: (
        <>
          <Stamp iso={e.at} mode="date" /> · {t('records.col.public')} {yesNo(e.public)} · {t('records.col.appeal')} {appealWord(e.id)}
        </>
      ),
    },
  }))
  return <ComplianceTable columns={columns} rows={rows} labels={labels} where="compliance/records:penalties" regionLabel={t('records.views.penalties')} density={examinerDensity(rows.length)} stackBelow="sm" />
}

// ── Halts ─────────────────────────────────────────────────────────────────────────────────

/** Every halt, in force first: its scope and its times for every reader, and what it is about —
 *  who called it, and why — only where the read returned it (`seen`). A row opens the halt's
 *  sheet (`routes.compliance.haltSheet`, which W6-R points here), where a restore is asked for
 *  and approved. Nothing is pressed in the list. */
export async function HaltsView({ session, done }: RecordsViewProps) {
  const [t, c, labels, data] = await Promise.all([getTranslations('compliance'), getTranslations('common'), complianceTableLabels(), halts(session)])
  const all = [...data.open, ...data.restored]
  // Just called from the Halt… sheet: the newest halt in force is the first row (the read orders by time).
  const justHalted = done === 'halted' && data.open.length > 0 ? data.open[0] : null
  const status = justHalted ? <Done>{c('staff.halt.done', { time: stamp(justHalted.haltedAt) })}</Done> : null
  if (all.length === 0) {
    return (
      <>
        {status}
        <Zero view="halts" sentence={t('records.zero.halts')} />
      </>
    )
  }
  const yesNo = yesNoOf(t)
  const scopeWord = (s: string): string => c(`staff.halt.scope.${s}`)
  /* THE FOUR-HOUR MARK (CB4; debt register #71, Round 4 · Part 2). A halt still in force past
     `compliance.halt_notice_hours_cb4` hours — or already stamped by the `halt_notices` job — draws
     one neutral chip, "Past the member notice window", beside "Yes". It is a mark that the window
     ran out, never a claim that anyone was told: no member notice is sent (halt-scope-glossary). */
  const now = clock().iso()
  const markMs = Number(fact('compliance.halt_notice_hours_cb4').value) * 3_600_000 // lint-fmt-allow: an hour count from content/facts.ts, not money
  const pastWindow = (h: (typeof all)[number]): boolean =>
    h.restoredAt === null && (h.disclosedToMembersAt !== null || Date.parse(h.haltedAt) + markMs <= Date.parse(now))
  const mark = (
    <span title={t('halts.pastNoticeWindowHint')} data-cb4-mark="">
      <StateChip code="cb4_window_passed" gloss={t('halts.pastNoticeWindow')} />
    </span>
  )
  const inForce = (h: (typeof all)[number]): ReactNode =>
    pastWindow(h) ? (
      <span className="inline-flex flex-wrap items-center gap-2">
        {yesNo(true)} {mark}
      </span>
    ) : (
      yesNo(h.restoredAt === null)
    )
  const withheld = <span className="text-muted-foreground" data-withheld="">{t('halts.withheld')}</span>
  const columns: ComplianceColumn[] = [
    { id: 'scope', header: t('records.col.scope'), width: '26ch', clip: true },
    { id: 'inForce', header: t('records.col.inForce'), width: '10ch' },
    { id: 'since', header: t('records.col.since'), width: '16ch' },
    { id: 'until', header: t('records.col.until'), width: '16ch' },
    { id: 'by', header: t('records.col.by'), width: '18ch', clip: true },
    { id: 'reason', header: t('records.col.reason'), width: '28ch', clip: true },
  ]
  const rows: ComplianceRow[] = all.map((h) => {
    const href = routes.compliance.haltSheet(h.id)
    return {
      key: h.id,
      href,
      cells: {
        scope: (
          <InlineLink href={href} arrow={false} data-row-link="" data-halt={h.id}>
            {scopeWord(h.scope)}
          </InlineLink>
        ),
        inForce: inForce(h),
        since: <Stamp iso={h.haltedAt} />,
        until: h.restoredAt ? <Stamp iso={h.restoredAt} /> : '—',
        by: h.seen ? (h.haltedByName ?? '—') : '—',
        reason: h.seen ? (h.trigger ? h.trigger : '—') : withheld,
      },
      mobile: {
        title: scopeWord(h.scope),
        chip: pastWindow(h) ? mark : undefined,
        meta: (
          <>
            {t('records.col.inForce')} {yesNo(h.restoredAt === null)} · <Stamp iso={h.haltedAt} />
          </>
        ),
      },
    }
  })
  return (
    <div className="grid grid-cols-1 gap-4">
      {status}
      <ComplianceTable columns={columns} rows={rows} labels={labels} where="compliance/records:halts" regionLabel={t('records.views.halts')} density={examinerDensity(rows.length)} stackBelow="sm" />
    </div>
  )
}

// ── Limits ────────────────────────────────────────────────────────────────────────────────

export async function LimitsView({ session }: RecordsViewProps) {
  const [t, c, rt, labels, snapshot, cards] = await Promise.all([
    getTranslations('compliance'),
    getTranslations('common'),
    getTranslations(),
    complianceTableLabels(),
    concentrationSnapshot(session),
    cardCapUsage(session),
  ])
  const rows = limitRows(snapshot.rows, cards)
  if (rows.length === 0) return <Zero view="limits" sentence={t('records.zero.limits')} />

  const yesNo = yesNoOf(t)
  // Organisations by name: the card-cap read names every customer organisation.
  const names = new Map(cards.map((x) => [x.tenantId, x.tenantName]))
  const limitWord = (limit: string): ReactNode =>
    limit === 'card' ? t('concentration.cardCap') : t.has(`records.limit.${limit}`) ? t(`records.limit.${limit}`) : <span title={limit}>{t('concentration.title')}</span>
  const subject = (r: (typeof rows)[number]): ReactNode => {
    const named = r.tenants.map((id) => names.get(id)).filter((x): x is string => x !== undefined)
    if (named.length === 0) {
      return (
        <Fold name="subject" summary={c('details')} className="text-caption text-muted-foreground">
          <code className="break-all">{r.subjectRef}</code>
        </Fold>
      )
    }
    const instrument = r.instrument === null ? null : rt.has(`market-common.instrument.${r.instrument}`) ? rt(`market-common.instrument.${r.instrument}`) : r.instrument
    return [...named, ...(instrument ? [instrument] : [])].join(' · ')
  }
  const amount = (v: string, unit: 'fraction' | 'USD'): ReactNode =>
    unit === 'USD' ? <Money v={v} currency="USD" decimals={0} /> : <Rate v={percentOf(v)} unit="%" decimals={1} />
  const columns: ComplianceColumn[] = [
    { id: 'limit', header: t('records.col.limit'), width: '24ch', clip: true },
    { id: 'subject', header: t('records.col.subject'), width: '28ch', clip: true },
    { id: 'share', header: t('records.col.share'), align: 'right', width: '12ch' },
    { id: 'cap', header: t('records.col.cap'), align: 'right', width: '12ch' },
    { id: 'breached', header: t('records.col.breached'), width: '10ch' },
  ]
  const tableRows: ComplianceRow[] = rows.map((r) => ({
    key: r.key,
    cells: { limit: limitWord(r.limit), subject: subject(r), share: amount(r.share, r.unit), cap: amount(r.cap, r.unit), breached: yesNo(r.breached) },
    mobile: {
      title: limitWord(r.limit),
      meta: (
        <>
          {subject(r)} · {amount(r.share, r.unit)} / {amount(r.cap, r.unit)} · {t('records.col.breached')} {yesNo(r.breached)}
        </>
      ),
    },
  }))
  return (
    <div className="grid grid-cols-1 gap-4">
      {/* The concentration job has not run: said once, and the card caps still show. */}
      {snapshot.asOf === null ? <p className="m-0 text-body text-muted-foreground" data-records-snapshot-missing="">{t('concentration.empty')}</p> : null}
      <ComplianceTable columns={columns} rows={tableRows} labels={labels} where="compliance/records:limits" regionLabel={t('records.views.limits')} density={examinerDensity(tableRows.length)} stackBelow="sm" />
    </div>
  )
}

// ── Rule changes ──────────────────────────────────────────────────────────────────────────

export async function RulesView({ session, done }: RecordsViewProps) {
  const [t, labels, log] = await Promise.all([getTranslations('compliance'), complianceTableLabels(), tmTuningLog(session)])
  const status = done === 'tuned' ? <Done>{t('tm.tuning.tunedNotice')}</Done> : null
  if (log.length === 0) {
    return (
      <>
        {status}
        <Zero view="rules" sentence={t('records.zero.rules')} />
      </>
    )
  }
  const value = (json: string): ReactNode => {
    const v = tuningValue(json)
    return v.verbatim ? (
      <span className="font-mono text-caption" translate="no">
        {v.text}
      </span>
    ) : (
      v.text
    )
  }
  const columns: ComplianceColumn[] = [
    { id: 'when', header: t('records.col.when'), width: '14ch' },
    { id: 'rule', header: t('records.col.rule'), width: '20ch' },
    { id: 'was', header: t('records.col.was'), width: '20ch', clip: true },
    { id: 'now', header: t('records.col.now'), width: '20ch', clip: true },
    { id: 'why', header: t('tm.tuning.rationale'), width: '26ch', clip: true },
    { id: 'by', header: t('records.col.by'), width: '16ch', clip: true },
  ]
  const rows: ComplianceRow[] = log.map((r) => ({
    key: r.id,
    cells: {
      when: <Stamp iso={r.at} mode="date" />,
      rule: <StateChip code={r.rule} gloss={t(`tm.ruleShort.${r.rule}`)} />,
      was: value(r.before),
      now: value(r.after),
      why: r.rationale,
      by: r.changedByName ?? '—',
    },
    mobile: {
      title: t(`tm.ruleShort.${r.rule}`),
      meta: (
        <>
          <Stamp iso={r.at} mode="date" /> · {r.changedByName ?? '—'}
        </>
      ),
    },
  }))
  return (
    <div className="grid grid-cols-1 gap-4">
      {status}
      <ComplianceTable columns={columns} rows={rows} labels={labels} where="compliance/records:rules" regionLabel={t('records.views.rules')} density={examinerDensity(rows.length)} stackBelow="sm" />
    </div>
  )
}
