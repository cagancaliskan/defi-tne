/* /regulator's own reads — every one through `app_regulator` (`readAsRegulator`), which the
   grants table gives SELECT everywhere and nothing else (0012_grants.sql: "read
   everything, write nothing"). This is the proof, not a convention: the page never
   imports a write helper at all. Each read names its verb (`regulator.read`,
   lib/queries/staff-reads.ts) and refuses any other seat before the transaction (ADR-0012). */
import { SLICE_STATE } from '@/domain/enums'
import type { AppObservation } from '@/lib/fmt/figure'
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { countObs, raw, readAsRegulator, rows, toIso, toIsoDate } from './sql'

/** A participant as the Regulator's Participants view shows it (Wave 6, W6-L3): its name, type
 *  and identity tier, since when it is on the venue (`createdAt`), and whether the operator's
 *  suspension is in force (`suspended`, `core.tenant.admin_suspended_at`). */
export type RegulatorTenantRow = { id: string; slug: string; displayName: string; orgType: string; kybTier: string; createdAt: string | null; suspended: boolean }

export async function regulatorTenants(session: AppSession): Promise<RegulatorTenantRow[]> {
  const found = await readAsRegulator(session, needOf('admin/regulator.regulatorTenants'), (tx) =>
    rows<{ id: string; slug: string; display_name: string; org_type: string; kyb_tier: string; created_at: string | null; suspended: boolean }>(
      tx,
      raw`select id::text, slug, display_name, org_type::text, kyb_tier::text, created_at::text,
                 (admin_suspended_at is not null) as suspended
            from core.tenant order by org_type, display_name`,
    ),
  )
  return found.map((r) => ({
    id: r.id,
    slug: r.slug,
    displayName: r.display_name,
    orgType: r.org_type,
    kybTier: r.kyb_tier,
    createdAt: toIso(r.created_at),
    suspended: r.suspended === true,
  }))
}

export type RegulatorHaltRow = { id: string; scope: string; scopeRef: string | null; trigger: string; haltedAt: string | null; restoredAt: string | null }

export async function regulatorHalts(session: AppSession): Promise<RegulatorHaltRow[]> {
  const found = await readAsRegulator(session, needOf('admin/regulator.regulatorHalts'), (tx) =>
    rows<{ id: string; scope: string; scope_ref: string | null; trigger: string; halted_at: string; restored_at: string | null }>(
      tx,
      raw`select id::text, scope::text, scope_ref, trigger, halted_at::text, restored_at::text from ops.halt order by halted_at desc limit 50`,
    ),
  )
  return found.map((r) => ({ id: r.id, scope: r.scope, scopeRef: r.scope_ref, trigger: r.trigger, haltedAt: toIso(r.halted_at), restoredAt: toIso(r.restored_at) }))
}

export type RegulatorSeriesRow = { series: string; state: string; asOf: string | null }

export async function regulatorSeries(session: AppSession): Promise<RegulatorSeriesRow[]> {
  const found = await readAsRegulator(session, needOf('admin/regulator.regulatorSeries'), (tx) =>
    rows<{ series: string; state: string; as_of: string | null }>(
      tx,
      raw`select code as series, state::text, (select max(p.as_of) from index.published_series_point p where p.code = s.code)::text as as_of
          from index.series s order by s.code`,
    ),
  )
  return found.map((r) => ({ series: r.series, state: r.state, asOf: toIsoDate(r.as_of) }))
}

/** `count` is an `AppObservation`, not a bare number (was embedded as a raw digit inside a
 *  `<StateChip>` gloss string on `/regulator` — wave-3 sweep, P5-I). */
export type RegulatorSliceSummary = { state: string; count: AppObservation }

/** EVERY STATE AND EVERY EXIT, ZEROS INCLUDED (Wave 6, W6-L3; w6-staff-merges.md §6.8; plan rule
 *  4: the examiner pages keep their zeros). `regulatorSliceSummary` returns only the states some
 *  slice is in; the Transfers view and its CSV draw one row per `SLICE_STATE` in the enum's
 *  order — the lifecycle, then the exits (withdrawn, expired, refused, failed delivery,
 *  refunded) — with 0 where no slice is. A state the database returns that the enum does not
 *  know (a migration ahead of this build) is kept, after them. Pure. */
export function everySliceState(found: readonly RegulatorSliceSummary[], observedAt?: string): RegulatorSliceSummary[] {
  const byState = new Map(found.map((r) => [r.state, r]))
  const known = SLICE_STATE.map((state) => byState.get(state) ?? { state, count: countObs(0, observedAt) })
  const extra = found.filter((r) => !(SLICE_STATE as readonly string[]).includes(r.state))
  return [...known, ...extra]
}

export async function regulatorSliceSummary(session: AppSession): Promise<RegulatorSliceSummary[]> {
  const found = await readAsRegulator(session, needOf('admin/regulator.regulatorSliceSummary'), (tx) => rows<{ state: string; n: string }>(tx, raw`select state::text, count(*)::text as n from market.slice group by state order by state`))
  return found.map((r) => ({ state: r.state, count: countObs(Number(r.n)) })) // lint-fmt-allow: integer count, not money
}
