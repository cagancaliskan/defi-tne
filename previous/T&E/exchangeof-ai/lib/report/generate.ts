/* `generateReport()` — the one way a `register.report_run` row with frozen results comes
   into existence (16 §7–§8; Invariants 18 and 22). P5-A's `generateReportAction` calls it;
   the seed calls it; nothing else writes a report run.

   In one tenant-scoped transaction (RLS, `app_tenant`):
     1. check 10 at the report boundary — any source whose latest closed month is over 2%
        refuses generation and names the month (16 §5.3; `reconGateIn`, P5-A);
     2. every number the ten blocks print is read from the rows the jobs wrote — forecasts,
        spreads, lease assessments, usage aggregates — into `FrozenResults`. A report FOR ONE
        DEPARTMENT (Round 4 · Part 2, debt #84) reads only the commitments filed under it
        (`register.commitment_department`, 0208, through the same live-department read the
        Commitments chips use); the usage blocks stay the company's. The department is stored
        as `params.departmentId` and frozen, with its name, in `results.department` — no
        migration, and a whole-company report's results are byte for byte what they were;
     3. `input_hash = sha256(RFC 8785 canonical JSON of results)` (domain/audit);
     4. a 32-byte token is minted; only its peppered sha256 is stored; `report_lang` is fixed
        from the requesting user's locale; `expires_at = generated_at + 14 days`.

   The audit row is the caller's (the action writes `register.report.generate`). */
import { MS_PER_DAY, isoZOfEpochMs } from '@/domain/clock'
import { Decimal, ZERO, dec } from '@/domain/decimal'
import { VERSION as DTOK_VERSION } from '@/domain/dtok'
import type { OrgType, ReportKind } from '@/domain/enums'
import { STRAND_MODEL_VERSION } from '@/domain/strand'
import type { TenantContext } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { withSession, type Tx } from '@/lib/db/withSession'
import { listCommitmentsIn } from '@/lib/queries/register/commitments'
import { commitmentDepartmentsIn, commitmentPasses, type DeptFilter } from '@/lib/queries/register/department-filter'
import { latestForecastsIn, latestLeasesIn, latestSpreadsIn } from '@/lib/queries/register/computations'
import { reconGateIn, type ReconGate } from '@/lib/queries/register/reports'
import { raw, rows, one, toIso, toIsoDate } from '@/lib/queries/register/sql'
import { positionView, priceView } from '@/lib/queries/register/views'
import {
  REPORT_VERSION,
  dayDiff,
  inputHashOf,
  uncommencedSchedule,
  RESULTS_SCHEMA,
  STANDING_GAPS,
  downsample,
  generationBlocked,
  reconVerdict,
  type CommitmentFact,
  type ForecastFact,
  type FrozenResults,
  type Gap,
  type MissingRange,
  type ReportDepartment,
  type ReportLang,
} from './model'
import { REPORT_LINK_DAYS, hashReportToken, newReportToken } from './token'

export type ReportActor = { tenantId: string; userId: string | null; orgType: OrgType; role: string | null }

export type GenerateInput = {
  kind: ReportKind
  lang: ReportLang
  generatedBy: string | null
  /** Seed-only overrides: a stable id, a past generation instant, a revocation. */
  id?: string
  generatedAt?: string
  expiresAt?: string
  revokedAt?: string | null
  token?: string
  asOf?: string
  /** The department the report is for, already resolved to one of this company's LIVE
   *  departments by the caller (`generateReportAction`); absent or null = the whole company. */
  department?: ReportDepartment | null
}

export type GenerateOutcome =
  | { status: 'ok'; id: string; token: string; inputHash: string; gate: ReconGate; results: FrozenResults }
  | { status: 'blocked'; gate: ReconGate }

const SPREAD_VERSION = 'spread-v0.1'
const LEASE_VERSION = 'lease-v0'

function addDaysIso(iso: string, days: number): string {
  return isoZOfEpochMs(Date.parse(iso) + days * MS_PER_DAY)
}


/** Generate and store one report run. Refuses (status `blocked`) over the 2% band. */
export async function generateReport(actor: ReportActor, input: GenerateInput): Promise<GenerateOutcome> {
  const generatedAt = input.generatedAt ?? clock().iso()
  const asOf = input.asOf ?? generatedAt.slice(0, 10)
  const ctx = actor as unknown as TenantContext
  // Two reads that open their own tenant transaction (P5-A's views); same tenant, same clock.
  const [price, position] = await Promise.all([priceView(ctx, asOf), positionView(ctx, asOf)])

  return withSession({ tenantId: actor.tenantId, userId: actor.userId, orgType: actor.orgType, role: actor.role }, async (tx) => {
    const gate = await reconGateIn(tx, asOf)
    const worst = gate.worstDeltaPct ? gate.worstDeltaPct.toString() : null
    if (gate.blocked || generationBlocked(worst)) return { status: 'blocked', gate }

    const department = input.department ?? null
    const results = await collectResultsIn(tx, { asOf, observedAt: generatedAt, gate, price, position, department })
    const inputHash = inputHashOf(results)
    const token = input.token ?? newReportToken()
    const expiresAt = input.expiresAt ?? addDaysIso(generatedAt, REPORT_LINK_DAYS)
    const inserted = await one<{ id: string }>(
      tx,
      raw`insert into register.report_run
            (id, tenant_id, kind, report_lang, params, results, input_hash, recon_delta_pct, url_token_sha256,
             noindex, generated_by, generated_at, expires_at, revoked_at)
          values (coalesce(${input.id ?? null}::uuid, gen_random_uuid()), ${actor.tenantId}::uuid, ${input.kind}::register.report_kind, ${input.lang},
                  ${JSON.stringify({ as_of: asOf, recon_month: gate.month, results_schema: RESULTS_SCHEMA, ...(department ? { departmentId: department.id } : {}) })}::jsonb,
                  ${JSON.stringify(results)}::jsonb, ${inputHash},
                  ${worst === null ? null : dec(worst).toDecimalPlaces(4).toString()}::numeric,
                  ${hashReportToken(token)}, true, ${input.generatedBy}::uuid,
                  ${generatedAt}::timestamptz, ${expiresAt}::timestamptz, ${input.revokedAt ?? null}::timestamptz)
          on conflict (id) do nothing
          returning id::text`,
    )
    return { status: 'ok', id: inserted?.id ?? input.id ?? '', token, inputHash, gate, results }
  })
}

type CollectInput = {
  asOf: string
  observedAt: string
  gate: ReconGate
  price: Awaited<ReturnType<typeof priceView>>
  position: Awaited<ReturnType<typeof positionView>>
  /** debt #84: read only the commitments filed under this department (absent/null = all). */
  department?: ReportDepartment | null
}

/** Everything the ten blocks print, read once. Exported for the seed's re-freeze of rows the
 *  interim generator wrote and for the DB-free golden fixture's shape. */
export async function collectResultsIn(tx: Tx, input: CollectInput): Promise<FrozenResults> {
  const { asOf, observedAt, gate, price, position } = input
  const department = input.department ?? null
  const tenant = await one<{ display_name: string; jurisdiction: string }>(tx, raw`select display_name, jurisdiction from core.tenant where id = core.current_tenant()`)
  const book = await listCommitmentsIn(tx)
  // An umbrella is known by the WHOLE book, so a parent filed in a department whose children are
  // filed elsewhere is still never forecast as a leaf (05 §2.4 ①).
  const isParent = new Set(book.map((c) => c.parentCommitmentId).filter((x): x is string => x !== null))
  const commitments = department ? scopedToDepartment(book, await commitmentDepartmentsIn(tx), department) : book
  const forecasts = await latestForecastsIn(tx)
  const spreads = await latestSpreadsIn(tx)
  const leases = await latestLeasesIn(tx)

  // ── block 1 ──
  const sources = await rows<{ provider: string; display_name: string; adapter: string; last_success_at: string | null; earliest_available: string | null }>(
    tx,
    raw`select provider::text as provider, display_name, adapter, last_success_at::text as last_success_at, earliest_available::text as earliest_available
          from register.provider_account where revoked_at is null order by provider, display_name`,
  )
  const window = await one<{ from: string | null; to: string | null; completeness: string | null }>(
    tx,
    raw`select min(occurred_on)::text as "from", max(occurred_on)::text as "to",
               round(100.0 * count(*) filter (where class is not null) / nullif(count(*), 0), 2)::text as completeness
          from register.usage_line_current where occurred_on <= ${asOf}::date`,
  )
  const missingRows = await rows<{ provider: string; from: string; to: string; days: string }>(
    tx,
    raw`with span as (
          select provider, min(occurred_on) as lo, max(occurred_on) as hi from register.usage_line_current
           where occurred_on <= ${asOf}::date group by provider
        ), days as (
          select s.provider, g::date as d from span s cross join lateral generate_series(s.lo, s.hi, interval '1 day') g
        ), gaps as (
          select d.provider, d.d from days d
           where not exists (select 1 from register.usage_line_current u where u.provider = d.provider and u.occurred_on = d.d)
        ), islands as (
          select provider, d, d - (row_number() over (partition by provider order by d))::int as grp from gaps
        )
        select provider::text as provider, min(d)::text as "from", max(d)::text as "to", count(*)::text as days
          from islands group by provider, grp order by provider, min(d)`,
  )
  const missing: MissingRange[] = missingRows.map((m) => ({ provider: m.provider, from: m.from, to: m.to, days: Number.parseInt(m.days, 10) }))
  const days = window?.from && window?.to ? dayDiff(window.from, window.to) + 1 : 0

  // ── blocks 2–4 ──
  const commitmentFacts: CommitmentFact[] = commitments.map((c) => {
    const fc = forecasts.get(c.id)
    return {
      id: c.id,
      label: c.label,
      provider: c.provider,
      kind: c.kind,
      amount: c.amount ?? '0',
      currency: c.currency,
      amountUsdRef: c.currency === 'USD' ? c.amount : c.amountUsdRef,
      startsOn: c.startsOn,
      endsOn: c.endsOn,
      rollover: c.rollover,
      consumed: fc?.consumedToDate ?? null,
      remaining: fc?.remaining ?? null,
      dataQuality: c.dataQuality,
      parentId: c.parentCommitmentId,
      clauses: Object.entries(c.clauseRefs)
        .filter(([, ref]) => typeof ref?.quote === 'string' && ref.quote.length > 0)
        .map(([field, ref]) => ({ field, quote: String(ref.quote), page: typeof ref.page === 'number' ? ref.page : null })),
    }
  })

  const forecastFacts: ForecastFact[] = []
  for (const c of commitments) {
    if (isParent.has(c.id)) continue // an umbrella is not forecast twice (05 §2.4 ①)
    const fc = forecasts.get(c.id)
    if (!fc) continue
    const usdPerUnit = c.currency === 'USD' ? '1' : c.amountUsdRef && c.amount && dec(c.amount).gt(0) ? dec(c.amountUsdRef).div(dec(c.amount)).toString() : null
    forecastFacts.push({
      commitmentId: c.id,
      label: c.label,
      currency: fc.currency,
      usdPerUnit,
      quality: (['medium', 'low', 'insufficient_history'].includes(fc.quality) ? fc.quality : 'low') as ForecastFact['quality'],
      daysObserved: fc.daysObserved,
      requiredRunRate: fc.requiredRunRate,
      observedRunRate: fc.observedRunRate,
      p10: fc.strandedP10,
      p50: fc.strandedP50,
      p90: fc.strandedP90,
      exhaustionDate: fc.exhaustionDateP50,
      lockDate: fc.lockDate,
      rollover: c.rollover,
      deferredValue: fc.deferredValue,
      ambiguity: fc.ambiguityFlag,
      modelVersion: fc.modelVersion,
      remaining: fc.remaining,
      observedCum: downsample(fc.observedCum),
      p50Cum: downsample(fc.p50Cum),
    })
  }

  // ── block 0 — the one number, in USD, over leaf commitments with a forecast ──
  let expected: Decimal | null = null
  let p10: Decimal | null = null
  let p90: Decimal | null = null
  let lock: string | null = null
  let counted = 0
  let refused = 0
  for (const f of forecastFacts) {
    if (f.quality === 'insufficient_history') {
      refused++
      continue
    }
    if (f.p50 === null || f.usdPerUnit === null) continue
    const k = dec(f.usdPerUnit)
    expected = (expected ?? ZERO).plus(dec(f.p50).times(k))
    p10 = (p10 ?? ZERO).plus(dec(f.p10 ?? f.p50).times(k))
    p90 = (p90 ?? ZERO).plus(dec(f.p90 ?? f.p50).times(k))
    if (f.lockDate && (lock === null || f.lockDate < lock)) lock = f.lockDate
    counted++
  }
  const money = (d: Decimal | null) => (d === null ? null : d.toDecimalPlaces(6).toString())

  // ── block 5 ──
  const shares = await one<{ committed: string | null; total: string | null }>(
    tx,
    raw`select sum(u.cost_usd_ref) filter (where exists (
                 select 1 from register.commitment c where c.provider_account_id = u.provider_account_id
                    and u.occurred_on between c.starts_on and c.ends_on))::text as committed,
               sum(u.cost_usd_ref)::text as total
          from register.usage_line_current u
         where u.occurred_on > (${asOf}::date - ${price.windowDays}::int) and u.occurred_on <= ${asOf}::date`,
  )
  const total = shares?.total ? dec(shares.total) : null
  const committedPct = total && total.gt(0) && shares?.committed ? dec(shares.committed).div(total).times(100) : total && total.gt(0) ? ZERO : null

  // ── block 6 ──
  const positionRows = commitments
    .filter((c) => spreads.has(c.id))
    .map((c) => {
      const s = spreads.get(c.id)!
      return {
        commitmentId: c.id,
        label: c.label,
        realised: s.realisedCommittedRate,
        sameMix: s.sameMixListRate,
        cheapest: s.cheapestEquivalentRate,
        cheapestProvider: s.cheapestEquivalentProvider,
        basisMix: s.referenceBasisMix,
        postedModelledShare: s.postedModelledShare,
        dollarSuppressed: s.dollarHeadlineSuppressed,
        spreadTotalUsd: s.spreadTotalUsd,
        terminationFeeKnown: s.terminationFeeUsd !== null,
      }
    })

  // ── block 7 ──
  const leaseRows = commitments
    .filter((c) => leases.has(c.id))
    .map((c) => {
      const l = leases.get(c.id)!
      return { commitmentId: c.id, label: c.label, verdict: l.verdict, framework: l.framework, precedent: l.precedent, reviewed: l.reviewedBy !== null, reviewedAt: l.reviewedAt }
    })
  const schedule = uncommencedSchedule(
    commitments
      .filter((c) => leases.get(c.id)?.reviewedBy && c.startsOn > asOf)
      .map((c) => ({ startsOn: c.startsOn, endsOn: c.endsOn, amountUsd: c.currency === 'USD' ? c.amount : c.amountUsdRef })),
  )

  // ── block 8 — the named gaps, never omitted ──
  const gaps: Gap[] = [...STANDING_GAPS]
  if (gate.worstDeltaPct === null) gaps.push({ code: 'recon_unknown' })
  for (const m of missing) gaps.push({ code: 'missing_days', subject: m.provider, from: m.from, to: m.to, detail: String(m.days) })
  const failed = await rows<{ n: string; provider: string; month: string }>(
    tx,
    raw`select distinct (c->>'n') as n, coalesce(pa.provider::text, ir.adapter) as provider, to_char(ir.period_start, 'YYYY-MM') as month
          from register.ingest_run ir
          left join register.provider_account pa on pa.id = ir.provider_account_id
          cross join lateral jsonb_array_elements(ir.validation_report) c
         where (c->>'passed')::boolean = false and ir.period_start is not null
         order by 3, 2, 1 limit 50`,
  )
  for (const f of failed) gaps.push({ code: 'validation_failed', subject: f.provider, detail: f.n, from: f.month })
  for (const f of forecastFacts) if (f.quality === 'insufficient_history') gaps.push({ code: 'forecast_refused', subject: f.label, detail: String(f.daysObserved) })
  for (const c of commitments) if (c.dataQuality !== 'verified' && !isParent.has(c.id)) gaps.push({ code: 'forecast_unverified', subject: c.label })
  for (const p of positionRows) {
    if (p.sameMix === null) gaps.push({ code: 'no_list_price', subject: p.label })
    if (!p.terminationFeeKnown) gaps.push({ code: 'exit_cost_unknown', subject: p.label })
  }
  for (const l of leaseRows) if (!l.reviewed) gaps.push({ code: 'lease_unreviewed', subject: l.label })

  return {
    schema: RESULTS_SCHEMA,
    asOf,
    observedAt,
    tenant: { displayName: tenant?.display_name ?? '', jurisdiction: tenant?.jurisdiction ?? '' },
    ...(department ? { department: { id: department.id, name: department.name } } : {}),
    versions: { strand: STRAND_MODEL_VERSION, spread: SPREAD_VERSION, dtok: DTOK_VERSION, lease: LEASE_VERSION, fmt: 'fmt-v0', report: REPORT_VERSION },
    recon: { month: gate.month, deltaPct: gate.worstDeltaPct ? gate.worstDeltaPct.toString() : null, verdict: reconVerdict(gate.worstDeltaPct ? gate.worstDeltaPct.toString() : null) },
    headline: { expectedStranded: money(expected), p10: money(p10), p90: money(p90), lockDate: lock, counted, refused },
    measured: {
      windowFrom: toIsoDate(window?.from ?? null),
      windowTo: toIsoDate(window?.to ?? null),
      days,
      completenessPct: window?.completeness ?? null,
      sources: sources.map((s) => ({ provider: s.provider, displayName: s.display_name, adapter: s.adapter, lastSuccessAt: toIso(s.last_success_at), earliestAvailable: s.earliest_available })),
      missing,
    },
    commitments: commitmentFacts,
    forecasts: forecastFacts,
    price: {
      windowDays: price.windowDays,
      blendedRate: price.blended?.effectiveRate ?? null,
      cacheEfficiency: price.blended?.cacheEfficiency ?? null,
      committedSharePct: committedPct === null ? null : committedPct.toDecimalPlaces(4).toString(),
      onDemandSharePct: committedPct === null ? null : new Decimal(100).minus(committedPct).toDecimalPlaces(4).toString(),
      families: price.byProvider.map((p) => ({ key: p.key, costUsd: p.costUsd, dtok: p.dtok, rate: p.effectiveRate, cacheEfficiency: p.cacheEfficiency })),
    },
    position: {
      rows: positionRows,
      blast: position.blast.map((b) => ({
        provider: b.provider,
        model: b.model,
        effectiveFrom: b.effectiveFrom,
        oldRate: b.oldRate,
        newRate: b.newRate,
        monthlyDeltaUsd: b.monthlyDeltaUsd,
        committedSharePct: b.committedShare === null ? null : dec(b.committedShare).times(100).toString(),
        onDemandSharePct: b.onDemandShare === null ? null : dec(b.onDemandShare).times(100).toString(),
        overageBasis: b.overageBasis,
      })),
    },
    accounting: { rows: leaseRows, schedule },
    gaps,
  }
}

/** The commitments a report for `department` reads: those filed under it, by the commitment's
 *  LIVE department (`filedUnder`: commitment id → live department id), exactly the Commitments
 *  chip's rule (lib/queries/register/department-filter.ts `commitmentPasses`). Pure. */
export function scopedToDepartment<C extends { id: string }>(book: readonly C[], filedUnder: ReadonlyMap<string, string>, department: ReportDepartment): C[] {
  const filter: DeptFilter = { kind: 'one', id: department.id }
  return book.filter((c) => commitmentPasses(filter, filedUnder.get(c.id) ?? null))
}

export { inputHashOf, uncommencedSchedule }
