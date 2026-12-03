/* The index administrator's scheduled work (ADR-17; 05 §5; 04 §8.3, §8.4; Invariant 20).

   Each job is a function of the business clock (`ops.now()`) and the database, idempotent —
   running one twice in the same instant changes nothing the first run did not — and returns
   a summary the runner writes to `ops.job_run.detail`. Registration with the runner is
   P5-I's (`lib/jobs/runner.ts`): it imports `INDEX_JOBS` and calls `runIndexJob(kind)`; this
   file does not import the runner, so neither package waits on the other.

     index_recompute     05 §5: "a nightly job that reproduces the trailing 30 days of published
                         values from stored inputs and alerts on any divergence". Every
                         published point with as_of in the trailing window is recomputed from
                         its own `series_point_input` trail under the methodology version
                         stamped on it (lib/index/assessment.fromStoredInputs — the same
                         arithmetic the publish path ran). Divergence ⇒ one `ops.internal_alert`
                         per point, which proposes an `index_publication` halt (08 §11 CB9);
                         the halt itself is an officer's act, not a job's.
     three_flagged_days  04 §8.3; Invariant 20: three consecutive flagged published days suspend
                         the series. The 0008 trigger does it on insert; this sweep catches a
                         series whose third flagged day arrived by revision or by back-fill.
     delist_20bd         04 §8.3: a series suspended for twenty business days is de-listed; the
                         contracts that reference it settle at the fallback named on the series
                         (P13 cessation policy).
     quarterly_review    04 §8.4 P10 (quarterly methodology review) and the contributor code
                         (quarterly attestation): reminders, one per subject per quarter.
     panel_aggregate     PRD §6; 19 §4 rung 1: the k-anonymised aggregate (≥5 tenants, no tenant
                         >30%) that feeds the provider briefing and the digest decile. It is
                         arithmetic over `register.*`, which app_index cannot read, so it runs as
                         the operating side and never touches `index.*` (lib/queries/index/sql.ts
                         `asOperatingSide`). The RULE is `domain/index.kAnon`; the table's CHECK
                         is the backstop.
     audit_verify        ADR-05: recompute every hash of the administrator's own audit chains
                         (the `benchmark_admin` organisations) and page on the first break. Read
                         as app_index (0052, debt #46): the operating side no longer reaches
                         these chains, and app_index holds no UPDATE or DELETE on them.

   Every row a job writes goes on the index administrator's own chain (`chain: 'index'`, 0052):
   a recompute divergence names a series point, and the operating side does not read it.

   Every alert's `subject_ref` starts with `index` so `/index/methodology` and `/index` show
   it. No job names a party: an alert body carries series codes, point ids and counts. */
import { businessDaysBetween } from '@/domain/clock'
import { dec, Decimal, ZERO } from '@/domain/decimal'
import { delistAfterSuspended, kAnon } from '@/domain/index'
import { verifyChain } from '@/domain/audit'
import { fromStoredInputs, methodologyParams, share4, decStr } from '@/lib/index/assessment'
import { log } from '@/lib/log'
import { readAuditChain, readChainHead } from '@/lib/queries/admin/audit'
import { writeAudit } from '@/lib/queries/auth/audit'
import { consecutiveFlagged, dbNow, listSeries, methodologies, seriesPoints, storedInputs, type PointRow } from '@/lib/queries/index/read'
import { asIndex, asOperatingSide, raw, rows, type Tx } from '@/lib/queries/index/sql'

export type IndexJobKind = 'index_recompute' | 'three_flagged_days' | 'delist_20bd' | 'quarterly_review' | 'panel_aggregate' | 'audit_verify'

export interface IndexJobSummary {
  kind: IndexJobKind
  at: string
  examined: number
  changed: number
  alerts: number
  detail: Record<string, string | number | boolean | null>
}

/** 05 §5 names a trailing-30-day recompute. */
export const RECOMPUTE_WINDOW_DAYS = 30

/** Stored series_point.value precision (numeric(20,10)). */
const VALUE_PLACES = 10

// ── shared ──────────────────────────────────────────────────────────────────

/** Raise one alert unless an unacknowledged alert with the same subject is already open —
 *  a nightly job must not page the same thing every night. Returns true when it paged. */
export async function raiseIndexAlert(tx: Tx, a: { severity: 1 | 2 | 3 | 4; title: string; body: string; subjectRef: string }): Promise<boolean> {
  if (!a.subjectRef.startsWith('index')) throw new Error(`raiseIndexAlert: subject_ref must start with "index", got ${a.subjectRef}`)
  const open = await rows<{ id: string }>(
    tx,
    raw`select id::text from ops.internal_alert where subject_ref = ${a.subjectRef} and acknowledged_at is null limit 1`,
  )
  if (open[0]) return false
  await rows(tx, raw`insert into ops.internal_alert (severity, title, body, subject_ref) values (${a.severity}, ${a.title}, ${a.body}, ${a.subjectRef})`)
  return true
}

function quarterOf(isoDate: string): string {
  const month = Number.parseInt(isoDate.slice(5, 7), 10)
  return `${isoDate.slice(0, 4)}-Q${Math.floor((month - 1) / 3) + 1}`
}

async function recordRun(kind: IndexJobKind, summary: IndexJobSummary): Promise<void> {
  await writeAudit({
    chain: 'index',
    tenantId: null,
    actorUserId: null,
    actorRole: null,
    action: 'index.job.run',
    resource: `job:${kind}`,
    meta: { examined: summary.examined, changed: summary.changed, alerts: summary.alerts },
  }).catch((e: unknown) => log.warn('index.job.audit_failed', { kind, error: e }))
}

// ── index_recompute ─────────────────────────────────────────────────────────

export type RecomputeCheck = {
  pointId: string
  code: string
  asOf: string
  revisionNo: number
  diverged: boolean
  reasons: string[]
  stored: { value: string | null; nTx: number; nPairs: number; flagged: boolean }
  recomputed: { value: string | null; nTx: number; nPairs: number; flagged: boolean }
}

/** Compare one stored point with its recomputation. Pure, so the rule is testable without a
 *  database. A revision (r1) carries a corrected VALUE by design (04 §8.5), so only its
 *  counts and flag are compared; the value of r0 must reproduce to the stored ten places. */
export function compareRecompute(
  stored: Pick<PointRow, 'value' | 'nTx' | 'nPairs' | 'flagged' | 'revisionNo'>,
  recomputed: { value: Decimal; nTx: number; nPairs: number; flagged: boolean },
): { diverged: boolean; reasons: string[]; value: string | null } {
  const reasons: string[] = []
  const value = recomputed.nTx === 0 ? null : decStr(recomputed.value.toDecimalPlaces(VALUE_PLACES), VALUE_PLACES)
  if (stored.nTx !== recomputed.nTx) reasons.push('n_tx')
  if (stored.nPairs !== recomputed.nPairs) reasons.push('n_pairs')
  if (stored.flagged !== recomputed.flagged) reasons.push('flagged')
  if (stored.revisionNo === 0) {
    const a = stored.value === null ? null : dec(stored.value)
    const b = value === null ? null : dec(value)
    if ((a === null) !== (b === null) || (a !== null && b !== null && !a.eq(b))) reasons.push('value')
  }
  return { diverged: reasons.length > 0, reasons, value }
}

export async function indexRecompute(): Promise<IndexJobSummary> {
  const result = await asIndex(null, async (tx) => {
    const { now, today } = await dbNow(tx)
    const versions = new Map((await methodologies(tx)).map((m) => [m.version, m]))
    const due = await rows<{ id: string; code: string }>(
      tx,
      raw`select p.id::text, s.code from index.series_point p join index.series s on s.id = p.series_id
           where p.published_at is not null and p.as_of > (${today}::date - ${RECOMPUTE_WINDOW_DAYS}::int)
           order by s.code, p.as_of, p.revision_no`,
    )
    const checks: RecomputeCheck[] = []
    let alerts = 0
    for (const d of due) {
      const point = (await rows<PointRow>(tx, raw`select p.id::text, to_char(p.as_of, 'YYYY-MM-DD') as "asOf", p.revision_no as "revisionNo",
            p.value::text as value, p.n_tx as "nTx", p.n_pairs as "nPairs", p.flagged, p.methodology_version as "methodologyVersion"
          from index.series_point p where p.id = ${d.id}::uuid`))[0]!
      const m = versions.get(point.methodologyVersion)
      const params = methodologyParams(point.methodologyVersion, m?.params ?? null)
      const trail = await storedInputs(tx, point.id)
      const re = fromStoredInputs(trail.rows, trail.decisions, params.caps).draft
      const cmp = compareRecompute(point, { value: re.value, nTx: re.nTx, nPairs: re.nPairs, flagged: re.flagged })
      const reasons = m ? cmp.reasons : [...cmp.reasons, 'methodology_version_unknown']
      const check: RecomputeCheck = {
        pointId: point.id,
        code: d.code,
        asOf: point.asOf,
        revisionNo: point.revisionNo,
        diverged: reasons.length > 0,
        reasons,
        stored: { value: point.value, nTx: point.nTx, nPairs: point.nPairs, flagged: point.flagged },
        recomputed: { value: cmp.value, nTx: re.nTx, nPairs: re.nPairs, flagged: re.flagged },
      }
      checks.push(check)
      if (check.diverged) {
        const paged = await raiseIndexAlert(tx, {
          severity: 2,
          title: 'index.recompute.divergence',
          body:
            `${d.code} ${point.asOf} r${point.revisionNo}: recomputation from the stored inputs under ${point.methodologyVersion} diverges on ${reasons.join(', ')} ` +
            `(stored ${point.value ?? 'null'} n=${point.nTx}/${point.nPairs}; recomputed ${cmp.value ?? 'null'} n=${re.nTx}/${re.nPairs}). ` +
            'Proposed: open an index_publication halt until the divergence is explained (05 §5; 08 §11 CB9).',
          subjectRef: `index_recompute:${point.id}`,
        })
        if (paged) alerts += 1
      }
    }
    return { now, checks, alerts }
  })
  const diverged = result.checks.filter((c) => c.diverged)
  if (diverged.length) log.warn('index.recompute.divergence', { points: diverged.map((c) => c.pointId) })
  const summary: IndexJobSummary = {
    kind: 'index_recompute',
    at: result.now,
    examined: result.checks.length,
    changed: 0,
    alerts: result.alerts,
    detail: { diverged: diverged.length, window_days: RECOMPUTE_WINDOW_DAYS, halt_proposed: diverged.length > 0 },
  }
  await recordRun('index_recompute', summary)
  if (diverged.length) {
    for (const c of diverged) {
      await writeAudit({ chain: 'index', tenantId: null, actorUserId: null, action: 'index.recompute.divergence', resource: `series_point:${c.pointId}`, meta: { reasons: c.reasons.join(',') } })
    }
  }
  return summary
}

// ── three_flagged_days ──────────────────────────────────────────────────────

export async function threeFlaggedDays(): Promise<IndexJobSummary> {
  const result = await asIndex(null, async (tx) => {
    const { now } = await dbNow(tx)
    const series = (await listSeries(tx)).filter((s) => !s.suspendedAt && !s.delistedAt)
    let changed = 0
    let alerts = 0
    for (const s of series) {
      const n = consecutiveFlagged(await seriesPoints(tx, s.id, 10))
      if (n < 3) continue
      const done = await rows<{ id: string }>(
        tx,
        raw`update index.series set state = 'suspended', suspended_at = ops.now(), suspended_reason = 'three_flagged_days'
             where id = ${s.id}::uuid and suspended_at is null and delisted_at is null returning id::text`,
      )
      if (!done[0]) continue
      changed += 1
      if (
        await raiseIndexAlert(tx, {
          severity: 2,
          title: 'index.series.suspended',
          body: `${s.code} suspended: ${n} consecutive flagged published days (04 §8.3; Invariant 20). Restore is an index_override (08 §6).`,
          subjectRef: `index_series:${s.id}:suspended`,
        })
      )
        alerts += 1
    }
    return { now, examined: series.length, changed, alerts }
  })
  const summary: IndexJobSummary = { kind: 'three_flagged_days', at: result.now, examined: result.examined, changed: result.changed, alerts: result.alerts, detail: {} }
  await recordRun('three_flagged_days', summary)
  return summary
}

// ── delist_20bd ─────────────────────────────────────────────────────────────

/** The administrator's calendar is its own jurisdiction's (the GOV1 entity record); US when
 *  no record exists yet. [decision, reported] */
async function administratorCalendar(tx: Tx): Promise<'TR' | 'US'> {
  const got = await rows<{ jurisdiction: string }>(tx, raw`select jurisdiction from index.entity_record order by created_at desc limit 1`)
  return got[0]?.jurisdiction === 'TR' ? 'TR' : 'US'
}

export async function delist20bd(): Promise<IndexJobSummary> {
  const result = await asIndex(null, async (tx) => {
    const { now, today } = await dbNow(tx)
    const calendar = await administratorCalendar(tx)
    const suspended = (await listSeries(tx)).filter((s) => s.suspendedAt && !s.delistedAt)
    let changed = 0
    let alerts = 0
    for (const s of suspended) {
      const since = s.suspendedAt!.slice(0, 10)
      const bd = businessDaysBetween(since, today, calendar)
      if (!delistAfterSuspended(bd)) continue
      const done = await rows<{ id: string }>(
        tx,
        raw`update index.series set state = 'delisted', delisted_at = ops.now() where id = ${s.id}::uuid and delisted_at is null returning id::text`,
      )
      if (!done[0]) continue
      changed += 1
      if (
        await raiseIndexAlert(tx, {
          severity: 2,
          title: 'index.series.delisted',
          body: `${s.code} de-listed after ${bd} business days suspended (${calendar} calendar; 04 §8.3). Referencing contracts settle at: ${s.cessationFallback ?? 'NO FALLBACK NAMED — the cessation policy requires one (04 §8.4 P13)'}.`,
          subjectRef: `index_series:${s.id}:delisted`,
        })
      )
        alerts += 1
    }
    return { now, examined: suspended.length, changed, alerts, calendar }
  })
  const summary: IndexJobSummary = { kind: 'delist_20bd', at: result.now, examined: result.examined, changed: result.changed, alerts: result.alerts, detail: { calendar: result.calendar } }
  await recordRun('delist_20bd', summary)
  return summary
}

// ── quarterly_review ────────────────────────────────────────────────────────

export async function quarterlyReview(): Promise<IndexJobSummary> {
  const result = await asIndex(null, async (tx) => {
    const { now, today } = await dbNow(tx)
    const quarter = quarterOf(today)
    let alerts = 0
    let examined = 0

    const lastReview = await rows<{ n: number }>(
      tx,
      raw`select count(*)::int as n from index.oversight_decision where kind = 'methodology_change' and decided_at > ops.now() - interval '90 days'`,
    )
    examined += 1
    if ((lastReview[0]?.n ?? 0) === 0) {
      if (
        await raiseIndexAlert(tx, {
          severity: 4,
          title: 'index.quarterly_review.methodology',
          body: `Quarterly methodology review due for ${quarter}: no minuted methodology decision in the last 90 days (04 §8.4 P10).`,
          subjectRef: `index_quarterly_review:methodology:${quarter}`,
        })
      )
        alerts += 1
    }

    /* THE CONTRIBUTOR'S ID, NEVER ITS NAME (SECURITY-R1 SEC-018). The body used to carry
       `core.tenant.display_name`, and the pager is also what /desk/register-ops lists — so a
       desk seat read which customer contributes to the panel (the contributor list 0013:179-182
       keeps from staff). 0705's policy now hides every `index…` alert from staff except the
       desk's intake returns; the id is the second wall, and the index's own contributor register
       (behind the barrier) resolves it. */
    const due = await rows<{ id: string; annual: boolean }>(
      tx,
      raw`select c.id::text, (c.signed_at is null or c.signed_at < ops.now() - interval '365 days') as annual
            from index.contributor c
           where c.active and (c.quarterly_attested_at is null or c.quarterly_attested_at < ops.now() - interval '90 days'
                               or c.signed_at is null or c.signed_at < ops.now() - interval '365 days')`,
    )
    examined += due.length
    for (const c of due) {
      if (
        await raiseIndexAlert(tx, {
          severity: 4,
          title: 'index.quarterly_review.contributor',
          body: `Contributor ${c.id}: ${c.annual ? 'annual code signature and quarterly attestation' : 'quarterly attestation'} due for ${quarter} (04 §8.4 contributor code).`,
          subjectRef: `index_quarterly_review:contributor:${c.id}:${quarter}`,
        })
      )
        alerts += 1
    }

    const barrier = await rows<{ n: number }>(tx, raw`select count(*)::int as n from index.barrier_test_log where tested_at > ops.now() - interval '365 days'`)
    examined += 1
    if ((barrier[0]?.n ?? 0) === 0) {
      if (
        await raiseIndexAlert(tx, {
          severity: 3,
          title: 'index.barrier_test.due',
          body: 'The annual information-barrier test is due: no logged test in the last 365 days (04 §8.4.1 (3)).',
          subjectRef: `index_barrier_test:${today.slice(0, 4)}`,
        })
      )
        alerts += 1
    }
    return { now, examined, alerts, quarter }
  })
  const summary: IndexJobSummary = { kind: 'quarterly_review', at: result.now, examined: result.examined, changed: 0, alerts: result.alerts, detail: { quarter: result.quarter } }
  await recordRun('quarterly_review', summary)
  return summary
}

// ── panel_aggregate ─────────────────────────────────────────────────────────

export type PanelInputRow = { provider: string; instrument: string | null; tenantId: string; amountUsd: string }

export type PanelAggregateRow = {
  provider: string
  instrument: string | null
  tenantCount: number
  maxTenantShare: string
  body: { basis: 'committed_usd_ref'; committed_usd_total: string; decile_edges: string[]; k_min: number; max_share_cap: string }
}

/** Nearest-rank decile edges (p10…p90) of the per-tenant totals. */
function decileEdges(sortedAsc: readonly Decimal[]): string[] {
  const out: string[] = []
  for (let k = 1; k <= 9; k++) {
    const rank = Math.max(1, Math.ceil((k / 10) * sortedAsc.length))
    out.push(decStr(sortedAsc[rank - 1]!.toDecimalPlaces(6), 6))
  }
  return out
}

/** Group committed USD by (provider, instrument), keep only groups that pass
 *  `domain/index.kAnon` (≥5 tenants, no tenant above 30%). Pure. */
export function panelAggregates(input: readonly PanelInputRow[]): { published: PanelAggregateRow[]; suppressed: { provider: string; instrument: string | null; reasons: string[] }[] } {
  const groups = new Map<string, { provider: string; instrument: string | null; byTenant: Map<string, Decimal> }>()
  for (const r of input) {
    const key = `${r.provider}|${r.instrument ?? ''}`
    const g = groups.get(key) ?? { provider: r.provider, instrument: r.instrument, byTenant: new Map<string, Decimal>() }
    g.byTenant.set(r.tenantId, (g.byTenant.get(r.tenantId) ?? ZERO).add(dec(r.amountUsd)))
    groups.set(key, g)
  }
  const published: PanelAggregateRow[] = []
  const suppressed: { provider: string; instrument: string | null; reasons: string[] }[] = []
  for (const g of [...groups.values()].sort((a, b) => { const [x, y] = [`${a.provider}|${a.instrument}`, `${b.provider}|${b.instrument}`]; return x < y ? -1 : x > y ? 1 : 0 })) {
    const amounts = [...g.byTenant.entries()].filter(([, v]) => v.gt(ZERO))
    const total = amounts.reduce((s, [, v]) => s.add(v), ZERO)
    const shares = amounts.map(([tenant, v]) => ({ contributorId: tenant, share: total.isZero() ? ZERO : v.div(total) }))
    const k = kAnon(shares)
    if (!k.ok) {
      suppressed.push({ provider: g.provider, instrument: g.instrument, reasons: [...k.reasons] })
      continue
    }
    const max = shares.reduce((m, s) => (s.share.gt(m) ? s.share : m), ZERO)
    // numeric(5,4) rounds half-even; the k-anon test ran on the unrounded share, and the
    // rounded value can only fall to 0.3000 from at most 0.30004…, which kAnon already refused.
    published.push({
      provider: g.provider,
      instrument: g.instrument,
      tenantCount: amounts.length,
      maxTenantShare: share4(max),
      body: {
        basis: 'committed_usd_ref',
        committed_usd_total: decStr(total.toDecimalPlaces(6), 6),
        decile_edges: decileEdges(amounts.map(([, v]) => v).sort((a, b) => a.cmp(b))),
        k_min: 5,
        max_share_cap: '0.30',
      },
    })
  }
  return { published, suppressed }
}

export async function panelAggregate(): Promise<IndexJobSummary> {
  const result = await asOperatingSide(null, async (tx) => {
    const clockRow = (await rows<{ now: string; today: string }>(
      tx,
      raw`select to_char(ops.now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as now, to_char(ops.now() at time zone 'UTC', 'YYYY-MM-DD') as today`,
    ))[0]!
    const input = await rows<PanelInputRow>(
      tx,
      raw`select c.provider::text as provider, c.instrument::text as instrument, c.tenant_id::text as "tenantId",
                 coalesce(c.amount_usd_ref, case when c.currency = 'USD' then c.amount end)::text as "amountUsd"
            from register.commitment c
            join core.tenant t on t.id = c.tenant_id and t.org_type = 'customer'
           where c.starts_on <= ${clockRow.today}::date and c.ends_on > ${clockRow.today}::date
             and c.parent_commitment_id is null and not c.promotional
             and coalesce(c.amount_usd_ref, case when c.currency = 'USD' then c.amount end) is not null`,
    )
    const { published, suppressed } = panelAggregates(input)
    for (const p of published) {
      if (p.instrument === null) {
        // A NULL instrument never conflicts on the UNIQUE key, so the provider-level row is
        // updated in place (app_staff holds no DELETE here, by design).
        const updated = await rows<{ id: string }>(
          tx,
          raw`update register.panel_aggregate set tenant_count = ${p.tenantCount}, max_tenant_share = ${p.maxTenantShare}::numeric, body = ${JSON.stringify(p.body)}::jsonb
               where provider = ${p.provider}::register.provider_kind and instrument is null and as_of = ${clockRow.today}::date returning id::text`,
        )
        if (updated[0]) continue
      }
      await rows(
        tx,
        raw`insert into register.panel_aggregate (provider, instrument, as_of, tenant_count, max_tenant_share, body)
            values (${p.provider}::register.provider_kind, ${p.instrument}::market.instrument_kind, ${clockRow.today}::date, ${p.tenantCount},
                    ${p.maxTenantShare}::numeric, ${JSON.stringify(p.body)}::jsonb)
            on conflict (provider, instrument, as_of) do update
              set tenant_count = excluded.tenant_count, max_tenant_share = excluded.max_tenant_share, body = excluded.body`,
      )
    }
    return { now: clockRow.now, examined: published.length + suppressed.length, published: published.length, suppressed: suppressed.length }
  })
  const summary: IndexJobSummary = {
    kind: 'panel_aggregate',
    at: result.now,
    examined: result.examined,
    changed: result.published,
    alerts: 0,
    detail: { published: result.published, suppressed: result.suppressed },
  }
  await recordRun('panel_aggregate', summary)
  return summary
}

// ── audit_verify ────────────────────────────────────────────────────────────

export async function auditVerify(): Promise<IndexJobSummary> {
  // Read as app_index (0052, debt #46): its window is exactly the index administrator's chains,
  // and it holds no UPDATE or DELETE on them (0012), so the verifier still cannot be the thing that
  // alters what it verifies. Each chain's head first, then its rows up to it — one consistent cut
  // (lib/queries/admin/audit.ts `readAuditChain`), checked against the genesis and the head.
  const verdicts = await asIndex(null, async (tx) => {
    const tenants = await rows<{ id: string; name: string }>(tx, raw`select id::text, display_name as name from core.tenant where org_type = 'benchmark_admin' order by display_name`)
    const out: { tenantId: string; name: string; rows: number; ok: boolean; brokenAtId: string | null }[] = []
    for (const t of tenants) {
      const head = await readChainHead(tx, t.id)
      const chain = await readAuditChain(tx, t.id, head?.lastId ?? null)
      const v = verifyChain(chain, { chainKey: t.id, head })
      const first = v.breaks[0]
      out.push({ tenantId: t.id, name: t.name, rows: chain.length, ok: v.ok, brokenAtId: v.ok || !first ? null : (first.id ?? chain[first.index]?.id ?? null) })
    }
    return out
  })
  const result = await asIndex(null, async (tx) => {
    const { now } = await dbNow(tx)
    let alerts = 0
    for (const v of verdicts.filter((x) => !x.ok)) {
      if (
        await raiseIndexAlert(tx, {
          severity: 1,
          title: 'index.audit.chain_broken',
          body: `Audit chain of ${v.name} fails verification at event ${v.brokenAtId ?? 'unknown'} of ${v.rows} (ADR-05; 04 §8.4 P18).`,
          subjectRef: `index_audit:${v.tenantId}`,
        })
      )
        alerts += 1
    }
    return { now, alerts }
  })
  const summary: IndexJobSummary = {
    kind: 'audit_verify',
    at: result.now,
    examined: verdicts.length,
    changed: 0,
    alerts: result.alerts,
    detail: { chains: verdicts.length, broken: verdicts.filter((v) => !v.ok).length, events: verdicts.reduce((s, v) => s + v.rows, 0) },
  }
  await recordRun('audit_verify', summary)
  return summary
}

// ── registry ────────────────────────────────────────────────────────────────

export const INDEX_JOBS: Record<IndexJobKind, () => Promise<IndexJobSummary>> = {
  index_recompute: indexRecompute,
  three_flagged_days: threeFlaggedDays,
  delist_20bd: delist20bd,
  quarterly_review: quarterlyReview,
  panel_aggregate: panelAggregate,
  audit_verify: auditVerify,
}

/** ADR-17 runs due jobs in this order: suspension before de-listing, the recompute after
 *  both so it checks what the day actually published. */
export const INDEX_JOB_ORDER: readonly IndexJobKind[] = ['three_flagged_days', 'delist_20bd', 'index_recompute', 'panel_aggregate', 'quarterly_review', 'audit_verify']

export async function runIndexJob(kind: IndexJobKind): Promise<IndexJobSummary> {
  const job = INDEX_JOBS[kind]
  if (!job) throw new Error(`lib/jobs/index: unknown job kind ${JSON.stringify(kind)}`)
  try {
    return await job()
  } catch (e) {
    log.error('index.job.failed', { kind, error: e })
    throw e
  }
}
