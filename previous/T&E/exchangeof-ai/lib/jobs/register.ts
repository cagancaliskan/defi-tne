/* `nightly_refresh` — the Register's nightly pipeline (P5-A brief §4; plan ADR-17).

   For every customer tenant, as that tenant (RLS, `withSession`):
     1. INGEST   each connected source: fetch the window from the connector (mock, fixture
                 backed), validate checks 1–10 per month against the stated invoice, load
                 through the one loader (`lib/actions/register/ingest.ts`), prove the
                 replay is 0 new rows / 0 cost delta.
     2. ATTRIBUTE usage to commitments (`domain/attribution`): model lock, window, drawdown
                 order, pro-rata marked `derived`; umbrellas never double-count (05 §2.4 ①).
     3. FORECAST `strand-v0.1` per commitment — refused under 28 days of history, rollover
                 rules applied, lock date and exhaustion date searched (16 §6.2).
     4. SPREAD   `spread-v0.1` — realised committed rate vs same-mix list vs cheapest
                 equivalent grade; basis mix always; dollar headline suppressed above 0.80
                 posted/modelled (16 §6.3, Invariant 18).
     5. LEASE    the screen (05 §2.7): service / judgement_required, draft until reviewed —
                 and none at all for a commitment whose terms are not all entered yet
                 (plan F5; B1-S N-8, w3-register.md §5.7): the screen reads the instrument, the
                 hardware and the exits, and an accounting check of terms nobody has entered
                 would be a verdict about nothing. The forecast still runs: it needs only the
                 amount, the dates and the usage.
     6. RECONCILE one `ops.reconciliation_run(kind='connector_invoice')` per tenant.
   then refreshes the materialised views (as app_migrator — 0014).

   The same functions run from the seed (`db/seed/register.ts`), the connect flow (an
   immediate backfill of the new account) and P5-I's runner, which registers
   `registerJobs` under the `nightly_refresh` kind. Nothing here reads the ambient clock:
   `today` comes from `lib/clock.ts`, which follows `ops.clock_override`. */
import { adapters } from '@/adapters'
import type { CanonicalRow as ConnectorRow, ProviderConnection, ProviderConnector } from '@/adapters/types'
import { Decimal, ZERO, dec } from '@/domain/decimal'
import { attribute, type CommitmentWindow, type UsageLine } from '@/domain/attribution'
import type { Grade } from '@/domain/dtok'
import type { CanonicalUnit } from '@/domain/ingest'
import { leaseScreen, type CommitmentInstrumentKind } from '@/domain/lease'
import type { CommitmentKind, LeaseFramework, ProviderKind, RolloverTreatment } from '@/domain/enums'
import {
  basisMix,
  cheapestEquivalentGrade,
  obligedUnitsRemaining,
  onerousIndicated,
  provisionRelevant,
  realisedCommittedRate,
  routingSignal,
  sameMixListBenchmark,
  spreadTotals,
  type ListPricePoint,
  type MarketReference,
  type UsageAgg,
} from '@/domain/spread'
import {
  DEFAULT_STRAND_PARAMS,
  STRAND_MODEL_VERSION,
  applyRollover,
  calendarDateMath,
  centralPath,
  exhaustionDateP50,
  isStrandRefusal,
  strandLockDate,
  strandV0,
  type StepChange,
} from '@/domain/strand'
import {
  CONNECTOR_SCHEMA,
  groupByMonth,
  loadIngestContext,
  loadIngestRun,
  usdRef,
  type IngestLine,
  type IngestRunResult,
} from '@/lib/actions/register/ingest'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asRegisterStaff, asTenantId, one, raw, rows, toIsoDate, type Tx } from '@/lib/queries/register/sql'

export const SPREAD_ENGINE_VERSION = 'spread-v0.1'
export const LEASE_ENGINE_VERSION = 'lease-v0'
/** 16 §2.2.2: "attempt 400 days, degrade gracefully". */
export const BACKFILL_DAYS = 400
/** 16 §6.3 (1): the realised committed rate is taken over the trailing 90 days. */
export const REALISED_RATE_WINDOW_DAYS = 90

const MILLION = new Decimal(1_000_000)

/* The fixture manifest (P4a, `adapters/fixtures`) and the seeded tenants (P1,
   `db/seed/tenants.ts`) spell a slug differently. The secret NAME is the only coupling
   between the app and the mock vault (`te/<slug>/<adapter>`), so the connect flow names the
   secret with the fixture's slug for it. Since the demo set (round 3, Stage 3) only Bosphorus
   differs — Northwind and Anadolu Enerji are spelled alike, and Lakeshore, Meridian and
   Harbourline are no longer seeded. */
const FIXTURE_SLUG: Readonly<Record<string, string>> = {
  bosphorus: 'bosphorus-yazilim',
}

export function fixtureSlugFor(tenantSlug: string): string {
  return FIXTURE_SLUG[tenantSlug] ?? tenantSlug
}

// ── dates (no Date objects: calendar arithmetic on YYYY-MM-DD) ─────────────────────────
export function addDays(iso: string, days: number): string {
  return calendarDateMath.addDays(iso, days)
}
export function diffDays(from: string, to: string): number {
  return calendarDateMath.diffDays(from, to)
}
function firstOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

// ── 1 · ingest ─────────────────────────────────────────────────────────────────────────

export type AccountRow = {
  id: string
  provider: ProviderKind
  externalAccountId: string
  adapter: string
  secretName: string | null
  /** The keyless grant (0211; Round 4 · Part 3, lane L10): Azure/AWS/GCP read it instead of a secret. Optional so a
   *  row built before 0211 (and a test's literal) still reads as "no grant". */
  connection?: ProviderConnection | null
  earliestAvailable: string | null
  ingestEnabled: boolean
  revokedAt: string | null
}

export async function accountsOf(tenantId: string): Promise<AccountRow[]> {
  return asTenantId(tenantId, async (tx) => {
    const r = await rows<Record<string, unknown>>(
      tx,
      raw`select id::text, provider::text as provider, external_account_id, adapter, secret_name, connection,
                 earliest_available::text as earliest_available, ingest_enabled, revoked_at::text as revoked_at
            from register.provider_account order by created_at`,
    )
    return r.map((x) => ({
      id: String(x.id),
      provider: x.provider as ProviderKind,
      externalAccountId: String(x.external_account_id),
      adapter: String(x.adapter),
      secretName: (x.secret_name as string | null) ?? null,
      connection: connectionOf(x.connection),
      earliestAvailable: toIsoDate((x.earliest_available as string | null) ?? null),
      ingestEnabled: Boolean(x.ingest_enabled),
      revokedAt: (x.revoked_at as string | null) ?? null,
    }))
  })
}

/** The 0211 column as the connector takes it (postgres.js may hand jsonb back as an object or, double-encoded, a string). */
function connectionOf(v: unknown): ProviderConnection | null {
  const o = typeof v === 'string' ? (JSON.parse(v) as unknown) : v
  return o && typeof o === 'object' && 'mode' in o ? (o as ProviderConnection) : null
}

const UNITS: readonly CanonicalUnit[] = ['token', 'second', 'request', 'hour', 'usd']

/** A connector's row as the loader's canonical line (16 §5.2's ten columns + provenance). */
export function connectorLine(row: ConnectorRow, account: AccountRow, windowVersion: number): IngestLine {
  const unit = (UNITS as readonly string[]).includes(row.quantityUnit) ? (row.quantityUnit as CanonicalUnit) : 'usd'
  return {
    occurredOn: row.occurredAt.slice(0, 10),
    provider: row.provider,
    accountRef: account.externalAccountId,
    projectRef: row.dimensions?.project_ref ?? null,
    model: row.model ? row.model : null,
    billingClass: row.billingClass ?? null,
    quantity: row.quantity,
    unit,
    cost: row.cost,
    currency: String(row.currency),
    sourceLineId: row.sourceLineId ?? `${account.id}:${row.occurredAt}:${row.model}:${row.billingClass ?? ''}`,
    statementVersion: row.statementVersion ?? windowVersion,
    servedProvider: row.servedProvider ?? null,
    qtyReference: row.quantityReference ?? null,
  }
}

export type AccountRefresh = {
  accountId: string
  provider: ProviderKind
  status: 'loaded' | 'skipped' | 'refused' | 'failed'
  code?: string
  runs: IngestRunResult[]
  earliestAvailable: string | null
}

/** Fetch, validate and load one account's window, one ingest run per calendar month. */
export async function refreshAccount(
  tenantId: string,
  account: AccountRow,
  opts: { today?: string; from?: string; to?: string } = {},
): Promise<AccountRefresh> {
  const base: AccountRefresh = { accountId: account.id, provider: account.provider, status: 'skipped', runs: [], earliestAvailable: account.earliestAvailable }
  // A pasted key (its secret's NAME) or a keyless grant (0211) — an account with neither has nothing to read with.
  if (account.revokedAt || !account.ingestEnabled || (!account.secretName && !account.connection)) return base
  const secretName = account.secretName ?? ''

  const a = await adapters()
  const connector: ProviderConnector | undefined = a.connectors[account.provider]
  if (!connector) return { ...base, code: 'no_connector' }

  const today = opts.today ?? clock().today()
  const to = opts.to ?? addDays(today, -1)
  let from = opts.from
  if (!from) {
    const last = await asTenantId(tenantId, (tx) =>
      one<{ period_end: string | null }>(
        tx,
        raw`select max(period_end)::text as period_end from register.ingest_run
             where provider_account_id = ${account.id}::uuid and status <> 'failed'`,
      ),
    )
    from = last?.period_end ? firstOfMonth(last.period_end) : firstOfMonth(addDays(today, -BACKFILL_DAYS))
  }
  if (account.earliestAvailable && account.earliestAvailable > from) from = account.earliestAvailable

  let window
  try {
    window = await connector.fetchWindow(secretName, from, to, account.connection ?? null)
  } catch (e) {
    const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : 'fetch_failed'
    await asTenantId(tenantId, (tx) =>
      tx.execute(raw`update register.provider_account set last_error = ${JSON.stringify({ code, at: clock().iso() })}::jsonb where id = ${account.id}::uuid`),
    )
    log.warn('register.connector.fetch_failed', { accountId: account.id, provider: account.provider, code })
    return { ...base, status: code.includes('refused') || code.endsWith('_key') ? 'refused' : 'failed', code }
  }

  const lines = window.rows.map((r) => connectorLine(r, account, window.statementVersion))
  const runs: IngestRunResult[] = []
  for (const [month, monthLines] of groupByMonth(lines)) {
    const stated = await connector.statedInvoiceTotal(secretName, month, account.connection ?? null)
    const result = await asTenantId(tenantId, async (tx) => {
      const ctx = await loadIngestContext(tx, tenantId, today)
      return loadIngestRun(
        tx,
        ctx,
        {
          providerAccountId: account.id,
          adapter: account.adapter,
          sourceId: `provider_account:${account.id}`,
          statementVersion: window.statementVersion,
          adapterSchema: CONNECTOR_SCHEMA(account.adapter),
          header: CONNECTOR_SCHEMA(account.adapter).header,
        },
        monthLines,
        stated ? { total: stated.total, currency: stated.currency } : null,
      )
    })
    runs.push(result)
  }

  await asTenantId(tenantId, (tx) =>
    tx.execute(
      raw`update register.provider_account
             set last_success_at = ops.now(), last_error = null,
                 earliest_available = coalesce(${window.earliestAvailable}::date, earliest_available)
           where id = ${account.id}::uuid`,
    ),
  )
  await writeAudit({
    tenantId,
    actorUserId: null,
    action: 'register.connector.run',
    resource: `provider_account:${account.id}`,
    meta: { provider: account.provider, from, to, runs: runs.length, rows_new: runs.reduce((n, r) => n + r.rowsNew, 0) },
  })
  return { ...base, status: 'loaded', runs, earliestAvailable: window.earliestAvailable ?? account.earliestAvailable }
}

// ── 2–5 · attribution, forecast, spread, lease ────────────────────────────────────────

export type ComputeCommitment = {
  id: string
  provider: ProviderKind
  providerAccountId: string | null
  kind: CommitmentKind
  label: string
  amount: Decimal
  currency: string
  startsOn: string
  endsOn: string
  rollover: RolloverTreatment
  modelLocked: boolean
  lockedModels: string[]
  terminationFee: Decimal | null
  terminationFeeCurrency: string | null
  parentCommitmentId: string | null
  dedicatedHardware: boolean
  instrument: string | null
  dataQuality: string
  overageRateBasis: string | null
  /** How many terms are still "Not entered yet" (0206 `cardinality(terms_pending)`; plan F5). */
  termsPending: number
}

/** B1-S N-8 (plan F5; w3-register.md §5.7): no lease screen for a commitment with a term still to
 *  enter. `reviewLeaseAction` refuses `terms_not_entered` for the same commitment, so a draft
 *  written here could never be reviewed; none is written, and the next run after the last term is
 *  entered writes it. */
export function leaseScreenWaits(c: Pick<ComputeCommitment, 'termsPending'>): boolean {
  return c.termsPending > 0
}

type UsageAggRow = {
  providerAccountId: string | null
  occurredOn: string
  model: string | null
  projectRef: string | null
  workloadRef: string | null
  currency: string
  cost: Decimal
  costUsd: Decimal | null
  dtok: Decimal | null
}

/** 05 §2.5 step 1: "apply the provider's own drawdown ordering" — reserved capacity draws
 *  before prepaid credit, credit before a spend minimum, a spend minimum before an umbrella
 *  cloud commit. [EST] ordering; the corpus names the rule, not the table. */
const DRAWDOWN_PRIORITY: Record<CommitmentKind, number> = {
  reserved_throughput: 1,
  guaranteed_capacity: 1,
  priority_tier: 1,
  prepaid_credit: 2,
  spend_minimum: 3,
  cloud_commit: 4,
}

export function leaseKindOf(c: Pick<ComputeCommitment, 'kind' | 'dedicatedHardware' | 'instrument'>): CommitmentInstrumentKind {
  if (c.dedicatedHardware) return 'dedicated_hardware'
  switch (c.kind) {
    case 'reserved_throughput':
      return c.instrument === 'vertex_gsu' ? 'gsu' : 'ptu'
    case 'guaranteed_capacity':
      return 'guaranteed_capacity'
    case 'priority_tier':
      return 'priority_tier'
    case 'prepaid_credit':
      return 'prepaid_credit'
    case 'spend_minimum':
    case 'cloud_commit':
      return 'spend_minimum'
  }
}

/** 05 §2.7: "the framework is a column, not a fork". A US filer reads ASC 842, everyone else
 *  IFRS 16 — the tenant's tax residency stands in until onboarding stores the framework. */
export function frameworkFor(taxResidency: string): LeaseFramework {
  return taxResidency === 'US' ? 'asc842' : 'ifrs16'
}

async function commitmentsIn(tx: Tx): Promise<ComputeCommitment[]> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select id::text, provider::text as provider, provider_account_id::text as provider_account_id, kind::text as kind,
               label, amount::text as amount, currency, starts_on::text as starts_on, ends_on::text as ends_on,
               rollover::text as rollover, model_locked, locked_models, termination_fee::text as termination_fee,
               termination_fee_currency, parent_commitment_id::text as parent_commitment_id, dedicated_hardware,
               instrument::text as instrument, data_quality::text as data_quality, overage_rate_basis,
               cardinality(terms_pending)::int as terms_pending
          from register.commitment order by ends_on, label`,
  )
  return r.map((x) => ({
    id: String(x.id),
    provider: x.provider as ProviderKind,
    providerAccountId: (x.provider_account_id as string | null) ?? null,
    kind: x.kind as CommitmentKind,
    label: String(x.label),
    amount: dec(String(x.amount)),
    currency: String(x.currency),
    startsOn: String(x.starts_on),
    endsOn: String(x.ends_on),
    rollover: x.rollover as RolloverTreatment,
    modelLocked: Boolean(x.model_locked),
    lockedModels: (x.locked_models as string[] | null) ?? [],
    terminationFee: x.termination_fee === null ? null : dec(String(x.termination_fee)),
    terminationFeeCurrency: (x.termination_fee_currency as string | null) ?? null,
    parentCommitmentId: (x.parent_commitment_id as string | null) ?? null,
    dedicatedHardware: Boolean(x.dedicated_hardware),
    instrument: (x.instrument as string | null) ?? null,
    dataQuality: String(x.data_quality),
    overageRateBasis: (x.overage_rate_basis as string | null) ?? null,
    // A count of term keys (int4), never money: read as the driver's number.
    termsPending: (x.terms_pending as number | null) ?? 0,
  }))
}

async function usageAggIn(tx: Tx): Promise<UsageAggRow[]> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select provider_account_id::text as provider_account_id, occurred_on::text as occurred_on, model, project_ref,
               workload_ref, currency, sum(cost)::text as cost, sum(cost_usd_ref)::text as cost_usd, sum(dtok)::text as dtok
          from register.usage_line_current
         group by 1, 2, 3, 4, 5, 6`,
  )
  return r.map((x) => ({
    providerAccountId: (x.provider_account_id as string | null) ?? null,
    occurredOn: String(x.occurred_on),
    model: (x.model as string | null) ?? null,
    projectRef: (x.project_ref as string | null) ?? null,
    workloadRef: (x.workload_ref as string | null) ?? null,
    currency: String(x.currency),
    cost: dec(String(x.cost)),
    costUsd: x.cost_usd === null ? null : dec(String(x.cost_usd)),
    dtok: x.dtok === null ? null : dec(String(x.dtok)),
  }))
}

type FxRow = { rateDate: string; rate: Decimal; id: string }

/** A usage aggregate's value in the commitment's own currency (16 §6.2 works in the
 *  commitment currency; USD reference beside it). */
function inCurrency(u: UsageAggRow, currency: string, fx: readonly FxRow[]): Decimal | null {
  if (u.currency === currency) return u.cost
  if (currency === 'USD') return u.costUsd
  if (currency === 'TRY' && u.costUsd) {
    const r = latestFx(fx, u.occurredOn)
    return r ? u.costUsd.times(r.rate) : null
  }
  return null
}

function latestFx(fx: readonly FxRow[], onDate: string): FxRow | null {
  let best: FxRow | null = null
  for (const r of fx) if (r.rateDate <= onDate && (!best || r.rateDate > best.rateDate)) best = r
  return best
}

function toUsd(v: Decimal, currency: string, onDate: string, fx: readonly FxRow[]): Decimal | null {
  return usdRef(v, currency, onDate, fx).usd
}

function strOrNull(d: Decimal | null | undefined, dp?: number): string | null {
  if (d === null || d === undefined) return null
  return (dp === undefined ? d : d.toDecimalPlaces(dp)).toString()
}

export type CommitmentComputation = {
  commitmentId: string
  forecast: 'written' | 'refused' | 'expired' | 'exists' | 'no_series'
  spread: 'written' | 'exists' | 'skipped'
  /** `skipped`: a term is still to be entered (`leaseScreenWaits`, B1-S N-8). */
  lease: 'written' | 'exists' | 'skipped'
}

type Series = { byDay: Map<string, Decimal>; consumed: Decimal; aggs: { u: UsageAggRow; share: Decimal }[] }

/** Forecast, spread and lease for every commitment of one tenant, as of `asOf`. */
export async function computeTenant(tenantId: string, asOf: string, taxResidency: string): Promise<CommitmentComputation[]> {
  return asTenantId(tenantId, async (tx) => {
    const commitments = await commitmentsIn(tx)
    if (commitments.length === 0) return []
    const usage = await usageAggIn(tx)
    const ctx = await loadIngestContext(tx, tenantId, asOf)
    const fx = ctx.fx
    const accounts = await rows<{ id: string; provider: string }>(tx, raw`select id::text, provider::text from register.provider_account where revoked_at is null order by created_at`)
    const stepRows = await rows<{ commitment_id: string; effective_on: string; factor: string }>(
      tx,
      raw`select commitment_id::text, effective_on::text, factor::text from register.commitment_step_change order by effective_on`,
    )
    const priceRows = await rows<{ provider: string; model: string; region: string; rate: string }>(
      tx,
      raw`select provider::text as provider, model, region, rate::text as rate
            from register.price_point
           where tenant_id is null and rate_basis = 'list' and class = 'input_uncached'
             and effective_from <= ${asOf}::date and (effective_to is null or effective_to > ${asOf}::date)`,
    )
    const listPoints: ListPricePoint[] = priceRows
      .map((p) => ({ provider: p.provider, grade: ctx.grades.get(p.model) ?? '', region: p.region, ratePerMillionDtok: dec(p.rate), effectiveFrom: asOf }))
      .filter((p) => p.grade !== '')

    const parents = new Set(commitments.map((c) => c.parentCommitmentId).filter((x): x is string => !!x))
    const firstAccountOf = (provider: string) => accounts.find((a) => a.provider === provider)?.id ?? null

    // ── attribution over leaves only (05 §2.4 ①) ──
    const windows: CommitmentWindow[] = commitments
      .filter((c) => !parents.has(c.id))
      .map((c) => ({ c, account: c.providerAccountId ?? firstAccountOf(c.provider) }))
      .filter((x): x is { c: ComputeCommitment; account: string } => !!x.account)
      .map(({ c, account }) => ({
        commitmentId: c.id,
        providerAccountId: account,
        modelLock: c.modelLocked ? c.lockedModels : null,
        startsOn: c.startsOn,
        endsOn: c.endsOn,
        parentCommitmentId: c.parentCommitmentId,
        drawdownPriority: DRAWDOWN_PRIORITY[c.kind],
      }))
    const usageLines: UsageLine[] = usage
      .map((u, i) => ({ u, i }))
      .filter(({ u }) => u.providerAccountId !== null && u.occurredOn < asOf)
      .map(({ u, i }) => ({
        id: String(i),
        providerAccountId: u.providerAccountId as string,
        occurredOn: u.occurredOn,
        model: u.model,
        projectRef: u.projectRef,
        workload: u.workloadRef,
        cost: u.costUsd ?? u.cost,
      }))
    const attribution = attribute(usageLines, windows, [])

    const series = new Map<string, Series>()
    for (const c of commitments) {
      const s: Series = { byDay: new Map(), consumed: ZERO, aggs: [] }
      const entries = attribution.attributed.get(c.id) ?? []
      for (const e of entries) {
        const u = usage[Number.parseInt(e.line.id, 10)]
        const v = inCurrency(u, c.currency, fx)
        if (!v) continue
        const part = v.times(e.share)
        s.byDay.set(u.occurredOn, (s.byDay.get(u.occurredOn) ?? ZERO).plus(part))
        s.consumed = s.consumed.plus(part)
        s.aggs.push({ u, share: e.share })
      }
      series.set(c.id, s)
    }
    // Umbrellas: the sum of their leaves, never their own attribution.
    for (const parent of parents) {
      const s = series.get(parent)
      if (!s) continue
      for (const leaf of commitments.filter((c) => c.parentCommitmentId === parent)) {
        const ls = series.get(leaf.id)
        if (!ls) continue
        for (const [day, v] of ls.byDay) s.byDay.set(day, (s.byDay.get(day) ?? ZERO).plus(v))
        s.consumed = s.consumed.plus(ls.consumed)
      }
    }

    const out: CommitmentComputation[] = []
    for (const c of commitments) {
      const s = series.get(c.id) as Series
      const result: CommitmentComputation = { commitmentId: c.id, forecast: 'no_series', spread: 'skipped', lease: 'exists' }

      // ── forecast (16 §6.2) ──
      const horizon = diffDays(asOf, c.endsOn)
      const days = [...s.byDay.keys()].filter((d) => d >= c.startsOn && d < asOf).sort()
      const daily = days.map((d) => s.byDay.get(d) as Decimal)
      const remaining = Decimal.max(ZERO, c.amount.minus(s.consumed))
      let expectedStranded: Decimal | null = null
      let pStrandValue: number | null = null
      if (horizon <= 0) {
        result.forecast = 'expired'
      } else {
        const steps: StepChange[] = stepRows
          .filter((r) => r.commitment_id === c.id && r.effective_on > asOf && r.effective_on <= c.endsOn)
          .map((r) => ({ fromDayOffset: diffDays(asOf, r.effective_on), factor: dec(r.factor), label: `×${r.factor} from ${r.effective_on}` }))
        const outcome = strandV0(daily, remaining, horizon, steps)
        const params: Record<string, unknown> = {
          L: DEFAULT_STRAND_PARAMS.L.toString(),
          days_observed: daily.length,
          remaining: remaining.toString(),
          consumed_to_date: s.consumed.toString(),
          amount: c.amount.toString(),
          horizon_days: horizon,
          rollover: c.rollover,
          step_changes: steps.map((st) => ({ from_day_offset: st.fromDayOffset, factor: st.factor.toString() })),
          // PRD §2.2.3: the forecast refuses to run on an unverified commitment for REPORTING;
          // it runs internally and says so.
          unverified: c.dataQuality !== 'verified',
          series_start: days[0] ?? null,
        }
        let row: Record<string, string | number | boolean | null>
        if (isStrandRefusal(outcome)) {
          result.forecast = 'refused'
          row = {
            observed: strOrNull(outcome.observedRunRate, 6),
            required: strOrNull(outcome.requiredRunRate, 6),
            p10: null, p50: null, p90: null, p: null, exhaustion: null, lock: null, deferred: null, ambiguity: false,
            quality: 'insufficient_history',
          }
        } else {
          const rolled = applyRollover(outcome, c.rollover)
          const head = isStrandRefusal(rolled.headline) ? outcome : rolled.headline
          const lock = strandLockDate(daily, remaining, c.endsOn, asOf, calendarDateMath, steps)
          const exhaustion = exhaustionDateP50(daily, remaining, asOf, calendarDateMath, steps, DEFAULT_STRAND_PARAMS, horizon)
          expectedStranded = head.expectedStranded
          pStrandValue = head.pStrand
          // The two cumulative paths the consumption chart draws (05 §2.4 ②), weekly.
          const observedCum: [string, string][] = []
          let acc = ZERO
          for (const d of days) {
            acc = acc.plus(s.byDay.get(d) as Decimal)
            if (observedCum.length === 0 || diffDays(observedCum[observedCum.length - 1][0], d) >= 7) observedCum.push([d, acc.toDecimalPlaces(2).toString()])
          }
          const consumedAtAsOf = s.consumed
          const p50Cum: [string, string][] = [[asOf, consumedAtAsOf.toDecimalPlaces(2).toString()]]
          for (let k = 7; k < horizon + 7; k += 7) {
            const kk = Math.min(k, horizon)
            p50Cum.push([addDays(asOf, kk), consumedAtAsOf.plus(centralPath(daily, kk, steps)).toDecimalPlaces(2).toString()])
            if (kk === horizon) break
          }
          params.observed_cum = observedCum
          params.p50_cum = p50Cum
          params.cum_p50 = outcome.cum.toDecimalPlaces(2).toString()
          params.sd = outcome.sd.toDecimalPlaces(2).toString()
          params.optimistic_bound = rolled.optimisticBound && !isStrandRefusal(rolled.optimisticBound) ? rolled.optimisticBound.expectedStranded.toString() : null
          result.forecast = 'written'
          row = {
            observed: strOrNull(outcome.observedRunRate, 6),
            required: strOrNull(outcome.requiredRunRate, 6),
            p10: strOrNull(head.strandedP10, 6),
            p50: strOrNull(head.expectedStranded, 6),
            p90: strOrNull(head.strandedP90, 6),
            p: new Decimal(head.pStrand).toDecimalPlaces(4).toString(),
            exhaustion,
            lock,
            deferred: strOrNull(rolled.deferredValue ?? null, 6),
            ambiguity: rolled.ambiguityFlag,
            quality: outcome.quality,
          }
        }
        const inserted = await one<{ id: string }>(
          tx,
          raw`insert into register.stranding_forecast
                (tenant_id, commitment_id, as_of, horizon_days, observed_run_rate, required_run_rate,
                 stranded_p10, stranded_p50, stranded_p90, currency, p_strand, exhaustion_date_p50, lock_date,
                 deferred_value, ambiguity_flag, quality, model_version, params)
              values (${tenantId}::uuid, ${c.id}::uuid, ${asOf}::date, ${horizon}, ${row.observed}::numeric, ${row.required}::numeric,
                      ${row.p10}::numeric, ${row.p50}::numeric, ${row.p90}::numeric, ${c.currency}, ${row.p}::numeric,
                      ${row.exhaustion}::date, ${row.lock}::date, ${row.deferred}::numeric, ${row.ambiguity},
                      ${row.quality}::register.forecast_quality, ${STRAND_MODEL_VERSION}, ${JSON.stringify(params)}::jsonb)
              on conflict (commitment_id, as_of, model_version) do nothing
              returning id::text`,
        )
        if (!inserted && result.forecast === 'written') result.forecast = 'exists'
      }

      // ── spread (16 §6.3), leaves with usage only ──
      if (!parents.has(c.id) && horizon > 0) {
        const start = addDays(asOf, -REALISED_RATE_WINDOW_DAYS)
        const aggs: UsageAgg[] = s.aggs
          .filter(({ u }) => u.occurredOn >= start && u.dtok !== null && u.costUsd !== null && u.model !== null && ctx.grades.has(u.model))
          .map(({ u, share }) => ({
            costUsd: (u.costUsd as Decimal).times(share),
            dtokConsumed: (u.dtok as Decimal).times(share),
            rateBasis: 'committed' as const,
            grade: ctx.grades.get(u.model as string) as Grade,
            region: 'global',
            observedAt: u.occurredOn,
          }))
        const realised = aggs.length ? realisedCommittedRate(aggs) : ZERO
        const sameMix = aggs.length ? sameMixListBenchmark(aggs, listPoints) : ZERO
        const gradeTotals = new Map<string, Decimal>()
        for (const g of aggs) gradeTotals.set(g.grade, (gradeTotals.get(g.grade) ?? ZERO).plus(g.dtokConsumed))
        const dominant = [...gradeTotals.entries()].sort((a, b) => b[1].comparedTo(a[1]))[0]?.[0] ?? null
        const cheapest = dominant ? cheapestEquivalentGrade(dominant, listPoints) : null
        const refs: MarketReference[] = dominant ? listPoints.filter((p) => p.grade === dominant).map((p) => ({ basis: 'posted_rate', rate: p.ratePerMillionDtok })) : []
        const mix = basisMix(refs)
        const postedShare = refs.length ? mix.posted_rate.plus(mix.modelled) : null
        const haveRates = realised.greaterThan(ZERO) && sameMix.greaterThan(ZERO)
        const remainingUsd = toUsd(remaining, c.currency, asOf, fx)
        const obliged = haveRates && remainingUsd ? obligedUnitsRemaining(remainingUsd, realised) : null
        const totals = haveRates && obliged
          ? spreadTotals({ committedRate: realised, marketRateP10: sameMix, marketRateP50: sameMix, marketRateP90: sameMix, obligedUnitsRemainingM: obliged.dividedBy(MILLION) })
          : null
        const spreadTotal = totals ? totals.spreadTotalP50 : null
        const feeUsd = c.terminationFee && c.terminationFeeCurrency ? toUsd(c.terminationFee, c.terminationFeeCurrency, asOf, fx) : null
        // Invariant 18 / 0005 CHECK: provision_relevant_usd is NULL ⇔ termination_fee_usd is
        // NULL. Where the spread itself cannot be computed, both stay NULL and the exit cost
        // is read from the commitment's own terms on the page.
        const provisionUsd = spreadTotal !== null && feeUsd ? provisionRelevant(spreadTotal, feeUsd) : null
        const feeForRow = provisionUsd !== null ? feeUsd : null
        const above = haveRates ? onerousIndicated(realised, sameMix, mix) : null
        const volumeProblem = expectedStranded !== null && expectedStranded.greaterThan(ZERO) && (pStrandValue ?? 0) >= 0.5
        const routing = routingSignal(volumeProblem, above?.flag ?? false)
        const mixJson: Record<string, string> = {}
        for (const [k, v] of Object.entries(mix)) if (!v.isZero()) mixJson[k] = v.toDecimalPlaces(4).toString()
        const inserted = await one<{ id: string }>(
          tx,
          raw`insert into register.commitment_spread
                (tenant_id, commitment_id, as_of, realised_committed_rate, same_mix_list_rate, cheapest_equivalent_rate,
                 cheapest_equivalent_provider, obliged_units_remaining, spread_total_usd, currency, reference_basis_mix,
                 posted_modelled_share, provision_relevant_usd, termination_fee_usd, onerous_indicated, onerous_reason,
                 routing_signal, engine_version)
              values (${tenantId}::uuid, ${c.id}::uuid, ${asOf}::date,
                      ${realised.greaterThan(ZERO) ? strOrNull(realised, 10) : null}::numeric,
                      ${sameMix.greaterThan(ZERO) ? strOrNull(sameMix, 10) : null}::numeric,
                      ${cheapest ? strOrNull(cheapest.rate, 10) : null}::numeric, ${cheapest?.provider ?? null},
                      ${obliged ? strOrNull(obliged, 4) : null}::numeric, ${spreadTotal ? strOrNull(spreadTotal, 6) : null}::numeric, 'USD',
                      ${JSON.stringify(mixJson)}::jsonb, ${postedShare ? strOrNull(postedShare, 4) : null}::numeric,
                      ${strOrNull(provisionUsd, 6)}::numeric, ${strOrNull(feeForRow, 6)}::numeric,
                      ${above?.flag ?? false}, ${above?.reason ?? null}, ${routing}, ${SPREAD_ENGINE_VERSION})
              on conflict (commitment_id, as_of, engine_version) do nothing
              returning id::text`,
        )
        result.spread = inserted ? 'written' : 'exists'
      }

      // ── lease screen (05 §2.7) — none while a term is still to be entered (F5; B1-S N-8) ──
      if (leaseScreenWaits(c)) {
        result.lease = 'skipped'
        out.push(result)
        continue
      }
      const screen = leaseScreen({ instrumentKind: leaseKindOf(c), framework: frameworkFor(taxResidency) })
      const existing = await one<{ id: string }>(
        tx,
        raw`select id::text from register.lease_assessment
             where commitment_id = ${c.id}::uuid and framework = ${screen.framework}::register.lease_framework
               and verdict = ${screen.verdict}::register.lease_verdict and engine_version = ${LEASE_ENGINE_VERSION}
             limit 1`,
      )
      if (!existing) {
        await tx.execute(
          raw`insert into register.lease_assessment (tenant_id, commitment_id, as_of, verdict, framework, precedent, rationale, engine_version)
              values (${tenantId}::uuid, ${c.id}::uuid, ${asOf}::date, ${screen.verdict}::register.lease_verdict,
                      ${screen.framework}::register.lease_framework, array(select jsonb_array_elements_text(${JSON.stringify([...screen.precedent])}::jsonb)),
                      ${screen.rationale}, ${LEASE_ENGINE_VERSION})`,
        )
        result.lease = 'written'
      }
      out.push(result)
    }
    return out
  })
}

// ── 6 · reconciliation run ────────────────────────────────────────────────────────────

export async function recordConnectorRecon(tenantId: string, refreshes: readonly AccountRefresh[]): Promise<void> {
  const breaks = refreshes.flatMap((r) =>
    r.runs
      .filter((run) => run.reconVerdict === 'warn' || run.reconVerdict === 'block')
      .map((run) => ({
        provider_account_id: r.accountId,
        month: run.periodStart?.slice(0, 7) ?? null,
        verdict: run.reconVerdict,
        delta_pct: run.reconDeltaPct?.toDecimalPlaces(4).toString() ?? null,
        stated: run.statedInvoiceTotal?.toString() ?? null,
        abs_break: run.statedInvoiceTotal && run.reconDeltaPct ? run.statedInvoiceTotal.times(run.reconDeltaPct).dividedBy(100).abs().toDecimalPlaces(6).toString() : null,
        currency: run.currency,
      })),
  )
  const reconciled = refreshes.some((r) => r.runs.some((run) => run.reconVerdict !== null))
  if (!reconciled) return
  const maxAbs = breaks.reduce((m, b) => (b.abs_break && dec(b.abs_break).greaterThan(m) ? dec(b.abs_break) : m), ZERO)
  const sev = breaks.length === 0 ? null : breaks.some((b) => b.verdict === 'block') ? 2 : 3
  await asRegisterStaff((tx) =>
    tx.execute(
      raw`insert into ops.reconciliation_run (kind, scope_ref, break_count, breaks, max_break_abs, currency, status, sev)
          values ('connector_invoice', ${`tenant:${tenantId}`}, ${breaks.length}, ${JSON.stringify(breaks)}::jsonb,
                  ${maxAbs.toString()}::numeric, 'USD', ${breaks.length ? 'breaks_open' : 'clean'}, ${maxAbs.greaterThan('0.01') ? (sev ?? 3) : sev})`,
    ),
  )
}

// ── the job ───────────────────────────────────────────────────────────────────────────

export type TenantRefresh = { tenantId: string; accounts: AccountRefresh[]; commitments: CommitmentComputation[] }
export type RefreshSummary = { asOf: string; tenants: TenantRefresh[]; viewsRefreshed: boolean }

export async function refreshableTenants(only?: readonly string[]): Promise<{ id: string; slug: string; taxResidency: string }[]> {
  const r = await asRegisterStaff((tx) =>
    rows<{ id: string; slug: string; tax_residency: string }>(
      tx,
      raw`select t.id::text, t.slug, t.tax_residency
            from core.tenant t
           where t.org_type = 'customer'
             and (exists (select 1 from register.provider_account pa where pa.tenant_id = t.id)
                  or exists (select 1 from register.commitment c where c.tenant_id = t.id))
           order by t.slug`,
    ),
  )
  return r
    .filter((x) => !only || only.includes(x.id) || only.includes(x.slug))
    .map((x) => ({ id: x.id, slug: x.slug, taxResidency: x.tax_residency }))
}

export async function refreshMaterialisedViews(): Promise<boolean> {
  try {
    // As app_staff through the SECURITY DEFINER door (1019): the deployed runtime has no migrator connection.
    await asRegisterStaff((tx) => rows(tx, raw`select ops.refresh_all()`))
    return true
  } catch (e) {
    log.error('register.refresh_views.failed', { error: e })
    return false
  }
}

/** The whole nightly pass. `registerRefresh()` is what P5-I's `nightly_refresh` kind calls. */
export async function registerRefresh(opts: { tenants?: readonly string[]; asOf?: string; refreshViews?: boolean } = {}): Promise<RefreshSummary> {
  const asOf = opts.asOf ?? clock().today()
  const tenants = await refreshableTenants(opts.tenants)
  const out: TenantRefresh[] = []
  for (const t of tenants) {
    const accounts = await accountsOf(t.id)
    const refreshes: AccountRefresh[] = []
    for (const a of accounts) {
      try {
        refreshes.push(await refreshAccount(t.id, a, { today: asOf }))
      } catch (e) {
        log.error('register.refresh.account_failed', { tenantId: t.id, accountId: a.id, error: e })
        refreshes.push({ accountId: a.id, provider: a.provider, status: 'failed', code: 'account_failed', runs: [], earliestAvailable: a.earliestAvailable })
      }
    }
    await recordConnectorRecon(t.id, refreshes)
    let commitments: CommitmentComputation[] = []
    try {
      commitments = await computeTenant(t.id, asOf, t.taxResidency)
    } catch (e) {
      log.error('register.refresh.compute_failed', { tenantId: t.id, error: e })
    }
    await writeAudit({
      tenantId: t.id,
      actorUserId: null,
      action: 'register.forecast.recompute',
      resource: `tenant:${t.id}`,
      meta: { as_of: asOf, commitments: commitments.length, model_version: STRAND_MODEL_VERSION, engine_version: SPREAD_ENGINE_VERSION },
    })
    out.push({ tenantId: t.id, accounts: refreshes, commitments })
  }
  const viewsRefreshed = opts.refreshViews === false ? false : await refreshMaterialisedViews()
  return { asOf, tenants: out, viewsRefreshed }
}

/** P5-I's registry reads this: `{ kind, run }` per job kind this package owns. */
export const registerJobs = [
  {
    kind: 'nightly_refresh' as const,
    run: async (): Promise<{ ok: true; detail: Record<string, number | string | boolean> }> => {
      const s = await registerRefresh()
      return {
        ok: true,
        detail: {
          as_of: s.asOf,
          tenants: s.tenants.length,
          accounts: s.tenants.reduce((n, t) => n + t.accounts.length, 0),
          rows_new: s.tenants.reduce((n, t) => n + t.accounts.reduce((m, a) => m + a.runs.reduce((k, r) => k + r.rowsNew, 0), 0), 0),
          views_refreshed: s.viewsRefreshed,
        },
      }
    },
  },
]
