/* The three computed rows that hang off a commitment — forecast, spread, lease — read as
   the job wrote them (immutable, one per as_of), plus the two facts the commitment pages
   need beside them: who entered the terms (the verify page's "second human", 16 §4.4) and
   whether a Desk engagement is open (alerts are suppressed while one is, PRD §2.8).

   Every value leaves here as a decimal string or null. Nothing is recomputed at render. */
import type { TenantContext } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { asRegisterTenant, one, raw, rows, toIso, toIsoDate, type Num, type Tx } from './sql'

export type ForecastRow = {
  id: string
  commitmentId: string
  asOf: string
  horizonDays: number
  observedRunRate: Num
  requiredRunRate: Num
  strandedP10: Num
  strandedP50: Num
  strandedP90: Num
  currency: string
  pStrand: Num
  exhaustionDateP50: string | null
  lockDate: string | null
  deferredValue: Num
  ambiguityFlag: boolean
  quality: string
  modelVersion: string
  computedAt: string
  daysObserved: number
  unverified: boolean
  remaining: Num
  consumedToDate: Num
  optimisticBound: Num
  observedCum: [string, string][]
  p50Cum: [string, string][]
  stepChanges: { from_day_offset: number; factor: string }[]
}

export type SpreadRow = {
  id: string
  commitmentId: string
  asOf: string
  realisedCommittedRate: Num
  sameMixListRate: Num
  cheapestEquivalentRate: Num
  cheapestEquivalentProvider: string | null
  obligedUnitsRemaining: Num
  spreadTotalUsd: Num
  referenceBasisMix: Record<string, string>
  postedModelledShare: Num
  dollarHeadlineSuppressed: boolean
  provisionRelevantUsd: Num
  terminationFeeUsd: Num
  onerousIndicated: boolean
  routingSignal: string
  engineVersion: string
  computedAt: string
}

export type LeaseRow = {
  id: string
  commitmentId: string
  asOf: string
  verdict: string
  framework: string
  precedent: string[]
  engineVersion: string
  reviewedBy: string | null
  reviewedByName: string | null
  reviewedAt: string | null
  createdAt: string
}

function intOf(v: unknown, fallback = 0): number {
  if (v === null || v === undefined) return fallback
  const n = Number.parseInt(String(v), 10)
  return Number.isNaN(n) ? fallback : n
}

function mapForecast(x: Record<string, unknown>): ForecastRow {
  const p = (x.params as Record<string, unknown> | null) ?? {}
  return {
    id: String(x.id),
    commitmentId: String(x.commitment_id),
    asOf: toIsoDate(x.as_of as string) ?? '',
    horizonDays: intOf(x.horizon_days),
    observedRunRate: (x.observed_run_rate as Num) ?? null,
    requiredRunRate: (x.required_run_rate as Num) ?? null,
    strandedP10: (x.stranded_p10 as Num) ?? null,
    strandedP50: (x.stranded_p50 as Num) ?? null,
    strandedP90: (x.stranded_p90 as Num) ?? null,
    currency: String(x.currency ?? 'USD'),
    pStrand: (x.p_strand as Num) ?? null,
    exhaustionDateP50: toIsoDate((x.exhaustion_date_p50 as string | null) ?? null),
    lockDate: toIsoDate((x.lock_date as string | null) ?? null),
    deferredValue: (x.deferred_value as Num) ?? null,
    ambiguityFlag: Boolean(x.ambiguity_flag),
    quality: String(x.quality),
    modelVersion: String(x.model_version),
    computedAt: toIso(x.computed_at as string) ?? '',
    daysObserved: intOf(p.days_observed),
    unverified: Boolean(p.unverified),
    remaining: (p.remaining as string | undefined) ?? null,
    consumedToDate: (p.consumed_to_date as string | undefined) ?? null,
    optimisticBound: (p.optimistic_bound as string | null | undefined) ?? null,
    observedCum: Array.isArray(p.observed_cum) ? (p.observed_cum as [string, string][]) : [],
    p50Cum: Array.isArray(p.p50_cum) ? (p.p50_cum as [string, string][]) : [],
    stepChanges: Array.isArray(p.step_changes) ? (p.step_changes as { from_day_offset: number; factor: string }[]) : [],
  }
}

const FORECAST_COLUMNS = raw`f.id::text, f.commitment_id::text, f.as_of::text as as_of, f.horizon_days,
  f.observed_run_rate::text as observed_run_rate, f.required_run_rate::text as required_run_rate,
  f.stranded_p10::text as stranded_p10, f.stranded_p50::text as stranded_p50, f.stranded_p90::text as stranded_p90,
  f.currency, f.p_strand::text as p_strand, f.exhaustion_date_p50::text as exhaustion_date_p50, f.lock_date::text as lock_date,
  f.deferred_value::text as deferred_value, f.ambiguity_flag, f.quality::text as quality, f.model_version, f.params, f.computed_at`

/** The latest forecast per commitment. */
export async function latestForecastsIn(tx: Tx): Promise<Map<string, ForecastRow>> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select distinct on (f.commitment_id) ${FORECAST_COLUMNS}
          from register.stranding_forecast f
         order by f.commitment_id, f.as_of desc, f.computed_at desc`,
  )
  return new Map(r.map((x) => [String(x.commitment_id), mapForecast(x)]))
}

/** Every forecast for one commitment, newest first — the quarter-on-quarter comparison reads the history. */
export async function forecastHistoryIn(tx: Tx, commitmentId: string): Promise<ForecastRow[]> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select ${FORECAST_COLUMNS} from register.stranding_forecast f where f.commitment_id = ${commitmentId}::uuid order by f.as_of desc, f.computed_at desc`,
  )
  return r.map(mapForecast)
}

export async function latestSpreadsIn(tx: Tx): Promise<Map<string, SpreadRow>> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select distinct on (s.commitment_id)
               s.id::text, s.commitment_id::text, s.as_of::text as as_of,
               s.realised_committed_rate::text as realised_committed_rate, s.same_mix_list_rate::text as same_mix_list_rate,
               s.cheapest_equivalent_rate::text as cheapest_equivalent_rate, s.cheapest_equivalent_provider,
               s.obliged_units_remaining::text as obliged_units_remaining, s.spread_total_usd::text as spread_total_usd,
               s.reference_basis_mix, s.posted_modelled_share::text as posted_modelled_share, s.dollar_headline_suppressed,
               s.provision_relevant_usd::text as provision_relevant_usd, s.termination_fee_usd::text as termination_fee_usd,
               s.onerous_indicated, s.routing_signal, s.engine_version, s.computed_at
          from register.commitment_spread s
         order by s.commitment_id, s.as_of desc, s.computed_at desc`,
  )
  return new Map(
    r.map((x) => [
      String(x.commitment_id),
      {
        id: String(x.id),
        commitmentId: String(x.commitment_id),
        asOf: toIsoDate(x.as_of as string) ?? '',
        realisedCommittedRate: (x.realised_committed_rate as Num) ?? null,
        sameMixListRate: (x.same_mix_list_rate as Num) ?? null,
        cheapestEquivalentRate: (x.cheapest_equivalent_rate as Num) ?? null,
        cheapestEquivalentProvider: (x.cheapest_equivalent_provider as string | null) ?? null,
        obligedUnitsRemaining: (x.obliged_units_remaining as Num) ?? null,
        spreadTotalUsd: (x.spread_total_usd as Num) ?? null,
        referenceBasisMix: (x.reference_basis_mix as Record<string, string> | null) ?? {},
        postedModelledShare: (x.posted_modelled_share as Num) ?? null,
        dollarHeadlineSuppressed: Boolean(x.dollar_headline_suppressed),
        provisionRelevantUsd: (x.provision_relevant_usd as Num) ?? null,
        terminationFeeUsd: (x.termination_fee_usd as Num) ?? null,
        onerousIndicated: Boolean(x.onerous_indicated),
        routingSignal: String(x.routing_signal),
        engineVersion: String(x.engine_version),
        computedAt: toIso(x.computed_at as string) ?? '',
      } satisfies SpreadRow,
    ]),
  )
}

export async function latestLeasesIn(tx: Tx): Promise<Map<string, LeaseRow>> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select distinct on (l.commitment_id)
               l.id::text, l.commitment_id::text, l.as_of::text as as_of, l.verdict::text as verdict, l.framework::text as framework,
               l.precedent, l.engine_version, l.reviewed_by::text as reviewed_by, register.member_name(l.reviewed_by) as reviewed_by_name, l.reviewed_at, l.created_at
          from register.lease_assessment l
         order by l.commitment_id, l.created_at desc`,
  )
  return new Map(
    r.map((x) => [
      String(x.commitment_id),
      {
        id: String(x.id),
        commitmentId: String(x.commitment_id),
        asOf: toIsoDate(x.as_of as string) ?? '',
        verdict: String(x.verdict),
        framework: String(x.framework),
        precedent: (x.precedent as string[] | null) ?? [],
        engineVersion: String(x.engine_version),
        reviewedBy: (x.reviewed_by as string | null) ?? null,
        reviewedByName: (x.reviewed_by_name as string | null) ?? null,
        reviewedAt: toIso((x.reviewed_at as string | null) ?? null),
        createdAt: toIso(x.created_at as string) ?? '',
      } satisfies LeaseRow,
    ]),
  )
}

/** The person whose save produced the current terms: the latest `register.commitment.save`
 *  audit row for this commitment (the audit chain is the record of who typed what). */
export async function enteredByIn(tx: Tx, commitmentId: string): Promise<{ userId: string | null; name: string | null; at: string | null }> {
  // 16 §4.4 / 0033: the same row the database trigger reads, so the action's
  // `verifier_must_differ` refusal and the DB backstop can never disagree. For a commitment at
  // version V, the person who last saved it wrote `commitment_revision` version V-1 — version 0
  // being the creation marker `commitment_creation_revision` writes. The audit event is the
  // fallback for rows written before 0033 whose marker carries no actor (the seed).
  const x = await one<{ actor_user_id: string | null; name: string | null; at: string }>(
    tx,
    raw`select coalesce(r.changed_by, e.actor_user_id)::text as actor_user_id,
                register.member_name(coalesce(r.changed_by, e.actor_user_id)) as name,
                coalesce(r.at, e.at) as at
           from register.commitment c
           left join register.commitment_revision r
                  on r.commitment_id = c.id and r.version = c.version - 1 and r.changed_by is not null
           left join lateral (
                select a.actor_user_id, a.at
                  from ops.audit_event a
                 where a.resource_type = 'commitment' and a.resource_id = ${commitmentId}
                   and a.action = 'register.commitment.save'
                 order by a.id desc limit 1
           ) e on true
          where c.id = ${commitmentId}::uuid`,
  )
  return { userId: x?.actor_user_id ?? null, name: x?.name ?? null, at: toIso(x?.at ?? null) }
}

/** Everyone who entered or changed ANY of this commitment's terms — the people who may not
 *  verify it (16 §4.4: the verifier is a second person; tightened by 0101, W2-L1).
 *
 *  Two sources, united, so the TypeScript refusal is never weaker than the database backstop:
 *    · `register.commitment_term_authors()` (0101) — every revision that moved a term, the
 *      creation marker (version 0) included; the very function
 *      `register.assert_second_person_verification()` reads;
 *    · every `register.commitment.save` audit actor for the commitment — the record of who typed
 *      what before 0033 wrote creation markers (the seed's rows carry no revision actor).
 *  Verification-only revisions are not authorship. Read in the caller's transaction: the tenant
 *  session reads its own commitment's revisions and its own audit chain. Sorted, distinct. */
export async function termAuthorsIn(tx: Tx, commitmentId: string): Promise<string[]> {
  const found = await rows<{ user_id: string }>(
    tx,
    raw`select distinct a.user_id::text as user_id
          from (
            select t.user_id from register.commitment_term_authors(${commitmentId}::uuid) as t(user_id)
            union
            select e.actor_user_id
              from ops.audit_event e
             where e.resource_type = 'commitment' and e.resource_id = ${commitmentId}
               and e.action = 'register.commitment.save'
               and e.actor_user_id is not null
          ) a
         where a.user_id is not null
         order by 1`,
  )
  return found.map((r) => r.user_id)
}

/* WHY THESE TWO READS SWALLOW THEIR ERROR, AND WHY THEY MAY NOT SWALLOW ALL OF IT.

   A customer seat holds no grant on `desk.deal` or `market.listing`; asking anyway is a
   legitimate empty answer, and the savepoint is there so that one refused read does not
   abort the surrounding transaction. That much is correct.

   What the bare `catch {}` also hid, for the whole life of this file: `listingsByCommitmentIn`
   ordered `market.listing` by `created_at`, a column that table does not have — it has
   `intake_at` (db/migrations/0007_market.sql). Every call raised 42703 into the catch and
   returned an empty Map, so the commitment page's "this commitment is listed" chip
   (app/[locale]/(customer)/register/commitments/[id]/page.tsx:143) never rendered once, and
   the first hop of the register → market chain was dead with nothing to show for it.

   So: 42501 is expected and stays silent. Anything else is a defect and is logged. */
const INSUFFICIENT_PRIVILEGE = '42501'

function emptyOnRefusal<T>(where: string, e: unknown): Map<string, T> {
  const code = (e as { code?: unknown } | null)?.code
  if (code !== INSUFFICIENT_PRIVILEGE) {
    log.error('query.swallowed', { where, code: typeof code === 'string' ? code : 'unknown', message: String((e as Error)?.message ?? e) })
  }
  return new Map()
}

export type DeskEngagement = { dealId: string; stage: string; openedAt: string }

/** PRD §2.8: every commitment alert is suppressed while a Layer 1 engagement is open. */
export async function openEngagementsIn(tx: Tx): Promise<Map<string, DeskEngagement>> {
  try {
    const r = await tx.transaction((sp) => rows<{ commitment_id: string; id: string; stage: string; opened_at: string }>(
      sp,
      raw`select distinct on (commitment_id) commitment_id::text, id::text, stage::text as stage, opened_at
            from desk.deal
           where commitment_id is not null and closed_at is null and stage not in ('realised', 'closed_lost')
           order by commitment_id, opened_at desc`,
    ))
    return new Map(r.map((x) => [x.commitment_id, { dealId: x.id, stage: x.stage, openedAt: toIso(x.opened_at) ?? '' }]))
  } catch (e) {
    return emptyOnRefusal('openEngagementsIn', e)
  }
}

export type ListingLink = { listingId: string; state: string }

export async function listingsByCommitmentIn(tx: Tx): Promise<Map<string, ListingLink>> {
  try {
    const r = await tx.transaction((sp) => rows<{ commitment_id: string; id: string; state: string }>(
      sp,
      raw`select distinct on (commitment_id) commitment_id::text, id::text, state::text as state
            from market.listing order by commitment_id, intake_at desc`,
    ))
    return new Map(r.map((x) => [x.commitment_id, { listingId: x.id, state: x.state }]))
  } catch (e) {
    return emptyOnRefusal('listingsByCommitmentIn', e)
  }
}

export type CommitmentBundle = {
  forecasts: Map<string, ForecastRow>
  spreads: Map<string, SpreadRow>
  leases: Map<string, LeaseRow>
  engagements: Map<string, DeskEngagement>
}

export async function computationBundle(ctx: TenantContext): Promise<CommitmentBundle> {
  return asRegisterTenant(ctx, async (tx) => ({
    forecasts: await latestForecastsIn(tx),
    spreads: await latestSpreadsIn(tx),
    leases: await latestLeasesIn(tx),
    engagements: await openEngagementsIn(tx),
  }))
}
