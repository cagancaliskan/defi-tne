/* The reads behind the four numbers and their pages (05 §2.4; 16 §6.2–§6.3; product.md §1.3).

   ① position   `register.v_committed_position` (the matview wrapper, 0014) + what is
                 already consumed from the latest forecasts + the blast radius of recent
                 list moves against the tenant's own 30-day mix.
   ② consumption the two cumulative paths the job stored on the forecast row, and spend by
                 team / project / workload with the attribution residual shown.
   ③ stranding  latest forecasts (computations.ts).
   ④ price      effective $/M dTok per provider / model / team / blended with the three
                 diagnostics beside it — cache efficiency, reasoning ratio, committed share.

   Every amount leaves as a decimal string. Derived ratios are computed with Decimal here,
   once, so the page only formats.

   SPEND (W3-L4, 26 Sep 2026; w3-register.md §5.5). /register/spend reads through
   lib/queries/register/spend.ts, which REUSES what is here rather than restating it: the price
   aggregate (`PRICE_AGG`, `priceRow`), the attribution arithmetic (`attributionTotalsIn`) and the
   announced list moves on the tenant's own mix (`listPriceChanges`, the position page's blast
   radius). Each was lifted out of the function that held it with its SQL and its arithmetic
   unchanged, so `positionView`, `priceView` and `attributionView` answer exactly what they did
   while a caller remains (the report reads the first two). */
import { attribute, type CommitmentWindow, type UsageLine } from '@/domain/attribution'
import { Decimal, ZERO, dec } from '@/domain/decimal'
import { blastRadius, type ListPricePoint, type UsageAgg } from '@/domain/spread'
import type { TenantContext } from '@/lib/auth/session'
import { asRegisterTenant, one, raw, rows, toIso, toIsoDate, type Num, type Tx } from './sql'

const MILLION = new Decimal(1_000_000)

function s(v: Decimal | null): Num {
  return v === null ? null : v.toString()
}

// ── ① committed position ─────────────────────────────────────────────────────────────

export type PositionCell = { bucket: string; kind: string; modelLocked: boolean; commitments: number; committedUsd: Num; dataQuality: string; completenessPct: Num }

export type BlastRow = { provider: string; model: string; effectiveFrom: string; oldRate: Num; newRate: Num; monthlyDeltaUsd: Num; committedShare: Num; onDemandShare: Num; overageBasis: 'committed_rate' | 'list_rate' }

export type Position = {
  cells: PositionCell[]
  consumedByBucket: Record<string, Num>
  umbrellas: { label: string; amountUsd: Num; leaves: number }[]
  blast: BlastRow[]
  observedAt: string | null
}

export async function positionView(ctx: TenantContext, today: string): Promise<Position> {
  return asRegisterTenant(ctx, async (tx) => {
    const cells = await rows<Record<string, unknown>>(
      tx,
      raw`select bucket, kind::text as kind, model_locked, commitments::int as commitments, committed_amount_usd_ref::text as committed,
                 data_quality, completeness_pct::text as completeness_pct
            from register.v_committed_position order by bucket::int, kind`,
    )
    const consumed = await rows<{ bucket: string; consumed: string | null }>(
      tx,
      raw`with latest as (
            select distinct on (f.commitment_id) f.commitment_id, (f.params->>'consumed_to_date')::numeric as consumed, f.currency
              from register.stranding_forecast f order by f.commitment_id, f.as_of desc, f.computed_at desc
          )
          select case when c.ends_on - ops.today() <= 30 then '30' when c.ends_on - ops.today() <= 60 then '60'
                      when c.ends_on - ops.today() <= 90 then '90' when c.ends_on - ops.today() <= 180 then '180' else '365' end as bucket,
                 sum(case when c.currency = 'USD' then least(l.consumed, c.amount)
                          else least(l.consumed, c.amount) * coalesce(c.amount_usd_ref / nullif(c.amount, 0), 0) end)::text as consumed
            from register.commitment c
            join latest l on l.commitment_id = c.id
           where not exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id)
           group by 1`,
    )
    const umbrellas = await rows<{ label: string; amount: string | null; leaves: string }>(
      tx,
      raw`select c.label, c.amount_usd_ref::text as amount, (select count(*) from register.commitment ch where ch.parent_commitment_id = c.id)::text as leaves
            from register.commitment c
           where exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id)`,
    )
    const stamp = await one<{ at: string | null }>(tx, raw`select max(computed_at) as at from register.stranding_forecast`)
    return {
      cells: cells.map((x) => ({
        bucket: String(x.bucket),
        kind: String(x.kind),
        modelLocked: Boolean(x.model_locked),
        commitments: Number.parseInt(String(x.commitments), 10),
        committedUsd: (x.committed as string | null) ?? null,
        dataQuality: String(x.data_quality ?? 'unverified'),
        completenessPct: (x.completeness_pct as string | null) ?? null,
      })),
      consumedByBucket: Object.fromEntries(consumed.map((c) => [c.bucket, c.consumed])),
      umbrellas: umbrellas.map((u) => ({ label: u.label, amountUsd: u.amount, leaves: Number.parseInt(u.leaves, 10) })),
      blast: await blastIn(tx, today),
      observedAt: toIso(stamp?.at ?? null),
    }
  })
}

/** 16 §6.3 (5): announced list moves covering ≥5% of trailing-30-day spend, applied to the
 *  tenant's own mix, split committed / on-demand by `overage_rate_basis`. The window takes
 *  moves effective from thirty days back onward, so a move that has just landed is still
 *  shown against the month it is about to change. */
async function blastIn(tx: Tx, today: string): Promise<BlastRow[]> {
  const moves = await rows<{ provider: string; model: string; effective_from: string; new_rate: string; old_rate: string | null; grade: string | null }>(
    tx,
    raw`select p.provider::text as provider, p.model, p.effective_from, p.rate::text as new_rate,
               (select q.rate::text from register.price_point q
                 where q.tenant_id is null and q.provider = p.provider and q.model = p.model and q.class = p.class
                   and q.rate_basis = p.rate_basis and q.effective_to = p.effective_from limit 1) as old_rate,
               g.grade
          from register.price_point p
          left join register.model_grade_map g on g.model_slug = p.model
         where p.tenant_id is null and p.class = 'input_uncached' and p.rate_basis = 'list'
           and p.effective_from >= ${today}::date - 30`,
  )
  if (moves.length === 0) return []
  const usage = await rows<{ model: string | null; committed: boolean; cost: string | null; dtok: string | null; overage: string | null; grade: string | null }>(
    tx,
    raw`select x.model, x.committed, sum(x.cost_usd_ref)::text as cost, sum(x.dtok)::text as dtok, x.overage, x.grade
          from (
            select u.model, u.cost_usd_ref, u.dtok, g.grade,
                   exists (select 1 from register.commitment c where c.provider_account_id = u.provider_account_id
                            and u.occurred_on between c.starts_on and c.ends_on) as committed,
                   (select c.overage_rate_basis from register.commitment c where c.provider_account_id = u.provider_account_id
                     and ops.today() between c.starts_on and c.ends_on order by c.ends_on limit 1) as overage
              from register.usage_line_current u
              left join register.model_grade_map g on g.model_slug = u.model
             where u.occurred_on >= ${today}::date - 30 and u.dtok is not null
          ) x
         group by x.model, x.committed, x.overage, x.grade`,
  )
  const out: BlastRow[] = []
  for (const m of moves) {
    if (!m.grade) continue
    // Every 30-day line is in the denominator (coverage is a share of ALL spend); only the
    // moved model's lines carry the grade the move is filed under, so only they are repriced.
    const lines: UsageAgg[] = usage
      .filter((u) => u.cost !== null && u.dtok !== null)
      .map((u) => ({
        costUsd: dec(u.cost as string),
        dtokConsumed: dec(u.dtok as string),
        rateBasis: u.committed ? 'committed' : 'list',
        grade: u.model === m.model ? (m.grade as string) : `other:${u.grade ?? ''}`,
        region: 'global',
        observedAt: today,
      }))
    const overageBasis = usage.some((u) => u.model === m.model && u.overage === 'list') ? 'list_rate' : 'committed_rate'
    const point: ListPricePoint = { provider: m.provider, grade: m.grade, region: 'global', ratePerMillionDtok: dec(m.new_rate), effectiveFrom: toIsoDate(m.effective_from) ?? today }
    const r = blastRadius(lines, [point], overageBasis)
    out.push({
      provider: m.provider,
      model: m.model,
      effectiveFrom: toIsoDate(m.effective_from) ?? '',
      oldRate: m.old_rate,
      newRate: m.new_rate,
      monthlyDeltaUsd: r.monthlyDeltaUsd.toDecimalPlaces(6).toString(),
      committedShare: r.committedShare.toDecimalPlaces(4).toString(),
      onDemandShare: r.onDemandShare.toDecimalPlaces(4).toString(),
      overageBasis,
    })
  }
  return out
}

/** The announced list moves on the tenant's own mix (16 §6.3 item 5), for Spend's "Upcoming
 *  list-price changes" — the same rows `positionView` carries as `blast`. */
export async function listPriceChanges(ctx: TenantContext, today: string): Promise<BlastRow[]> {
  return asRegisterTenant(ctx, (tx) => blastIn(tx, today))
}

// ── ② attribution ────────────────────────────────────────────────────

export const ATTRIBUTION_WINDOW_DAYS = 90

/** The attribution arithmetic over the window (05 §2.10 criterion 4): the total, the share of it
 *  attributed to a commitment or to on-demand use, the residual, and the committed share. Spend's
 *  sentence (spend.ts) reads it; the attribution page's own view went with the page (B1-R). */
export type AttributionTotals = {
  total: Decimal
  coverage: Num
  onDemandUsd: Num
  unattributedUsd: Num
  committedShare: Num
  observedAt: string | null
}

export async function attributionTotalsIn(tx: Tx, today: string): Promise<AttributionTotals> {
  const since = raw`(${today}::date - ${ATTRIBUTION_WINDOW_DAYS}::int)`
  const agg = await rows<{ provider_account_id: string | null; occurred_on: string; model: string | null; project_ref: string | null; workload_ref: string | null; cost: string | null }>(
    tx,
    raw`select provider_account_id::text, occurred_on::text, model, project_ref, workload_ref, sum(cost_usd_ref)::text as cost
          from register.usage_line_current where occurred_on >= ${since} group by 1, 2, 3, 4, 5`,
  )
  const commitments = await rows<{ id: string; provider_account_id: string | null; model_locked: boolean; locked_models: string[]; starts_on: string; ends_on: string; parent: boolean }>(
    tx,
    raw`select c.id::text, c.provider_account_id::text, c.model_locked, c.locked_models, c.starts_on::text, c.ends_on::text,
               exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id) as parent
          from register.commitment c`,
  )
  const stamp = await one<{ at: string | null }>(tx, raw`select max(finished_at) as at from register.ingest_run`)
  const windows: CommitmentWindow[] = commitments
    .filter((c) => !c.parent && c.provider_account_id)
    .map((c) => ({ commitmentId: c.id, providerAccountId: c.provider_account_id as string, modelLock: c.model_locked ? c.locked_models : null, startsOn: c.starts_on, endsOn: c.ends_on }))
  const lines: UsageLine[] = agg
    .filter((a) => a.provider_account_id && a.cost)
    .map((a, i) => ({ id: String(i), providerAccountId: a.provider_account_id as string, occurredOn: a.occurred_on, model: a.model, projectRef: a.project_ref, workload: a.workload_ref, cost: a.cost as string }))
  const result = attribute(lines, windows, [])
  const total = lines.reduce((t, l) => t.plus(dec(l.cost)), ZERO)
  const onDemand = result.onDemand.reduce((t, l) => t.plus(dec(l.cost)), ZERO)
  const unattributed = result.unattributed.reduce((t, l) => t.plus(dec(l.cost)), ZERO)
  const committed = total.minus(onDemand).minus(unattributed)
  return {
    total,
    coverage: lines.length ? result.coverage.toDecimalPlaces(4).toString() : null,
    onDemandUsd: onDemand.toDecimalPlaces(6).toString(),
    unattributedUsd: unattributed.toDecimalPlaces(6).toString(),
    committedShare: total.isZero() ? null : committed.dividedBy(total).toDecimalPlaces(4).toString(),
    observedAt: toIso(stamp?.at ?? null),
  }
}

// ── ④ effective price ────────────────────────────────────────────────────────────────

export type PriceRow = {
  key: string
  costUsd: Num
  dtok: Num
  /** Σ cost_usd_ref ÷ (Σ dtok_consumed ÷ 1e6) — 05 §2.4 ④. */
  effectiveRate: Num
  /** dtok_delivered ÷ dtok_consumed — 05 §2.3.2. */
  cacheEfficiency: Num
  /** output_reasoning ÷ output_visible. */
  reasoningRatio: Num
  completenessPct: Num
}

export type PriceView = { byProvider: PriceRow[]; byModel: PriceRow[]; byTeam: PriceRow[]; blended: PriceRow | null; observedAt: string | null; windowDays: number }

/** 05 §2.3.2: cache reads count 0.10 dTok consumed and 1.00 delivered, so delivered adds
 *  0.90 per cache-read token on every graded line. */
const CACHE_READ_DELIVERED_UPLIFT = new Decimal('0.90')

/** One aggregate row of `PRICE_AGG` as a `PriceRow` — the ratios taken in Decimal, once. */
export function priceRow(key: string, x: Record<string, unknown>): PriceRow {
  const cost = x.cost ? dec(String(x.cost)) : null
  const dt = x.dtok ? dec(String(x.dtok)) : null
  const cacheRead = x.cache_read ? dec(String(x.cache_read)) : ZERO
  const visible = x.visible ? dec(String(x.visible)) : ZERO
  const reasoning = x.reasoning ? dec(String(x.reasoning)) : ZERO
  const rate = cost && dt && dt.greaterThan(0) ? cost.dividedBy(dt.dividedBy(MILLION)) : null
  const cache = dt && dt.greaterThan(0) ? dt.plus(cacheRead.times(CACHE_READ_DELIVERED_UPLIFT)).dividedBy(dt) : null
  const reason = visible.greaterThan(0) ? reasoning.dividedBy(visible) : null
  return {
    key,
    costUsd: s(cost ? cost.toDecimalPlaces(6) : null),
    dtok: s(dt),
    effectiveRate: s(rate ? rate.toDecimalPlaces(10) : null),
    cacheEfficiency: s(cache ? cache.toDecimalPlaces(4) : null),
    reasoningRatio: s(reason ? reason.toDecimalPlaces(4) : null),
    completenessPct: (x.completeness as string | null) ?? null,
  }
}

export const PRICE_WINDOW_DAYS = 90

/** The aggregate columns every price row is read from (cost, dTok, cache reads, visible and
 *  reasoning output, completeness), over `register.usage_line_current`. `priceRow` reads them. */
export const PRICE_AGG = raw`sum(cost_usd_ref)::text as cost, sum(dtok)::text as dtok,
      sum(quantity) filter (where class = 'input_cache_read' and dtok is not null)::text as cache_read,
      sum(quantity) filter (where class = 'output_visible')::text as visible,
      sum(quantity) filter (where class = 'output_reasoning')::text as reasoning,
      round(100.0 * count(*) filter (where dtok is not null) / nullif(count(*), 0), 2)::text as completeness`

export async function priceView(ctx: TenantContext, today: string): Promise<PriceView> {
  return asRegisterTenant(ctx, async (tx) => {
    const cols = PRICE_AGG
    const where = raw`occurred_on >= (${today}::date - ${PRICE_WINDOW_DAYS}::int)`
    const byProvider = await rows<Record<string, unknown>>(tx, raw`select provider::text as key, ${cols} from register.usage_line_current where ${where} group by 1 order by 1`)
    const byModel = await rows<Record<string, unknown>>(tx, raw`select coalesce(model, '(unclassified)') as key, ${cols} from register.usage_line_current where ${where} group by 1 order by 1`)
    const byTeam = await rows<Record<string, unknown>>(tx, raw`select coalesce(team_ref, '(unattributed)') as key, ${cols} from register.usage_line_current where ${where} group by 1 order by 1`)
    const blended = await one<Record<string, unknown>>(tx, raw`select ${cols} from register.usage_line_current where ${where}`)
    const stamp = await one<{ at: string | null }>(tx, raw`select max(finished_at) as at from register.ingest_run`)
    return {
      byProvider: byProvider.map((x) => priceRow(String(x.key), x)),
      byModel: byModel.map((x) => priceRow(String(x.key), x)),
      byTeam: byTeam.map((x) => priceRow(String(x.key), x)),
      blended: blended && blended.cost ? priceRow('blended', blended) : null,
      observedAt: toIso(stamp?.at ?? null),
      windowDays: PRICE_WINDOW_DAYS,
    }
  })
}
