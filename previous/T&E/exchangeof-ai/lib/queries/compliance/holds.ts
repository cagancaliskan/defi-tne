/* View-model for `/compliance/holds` — the amber band (ADR-02: comparator = 'index' only).
   08 §2.4: listing, P/I ratio, band, distress attestation present?, the 10%→25% collateral
   note, the 4-business-hour SLA countdown, and the seller's 20% amber-cap usage this
   window. `market.listing.screen_basis` (jsonb) already carries the ratio, thresholds and
   collateral note `domain/screen` computed at screen time — read back rather than
   recomputed, so the hold always shows exactly what produced it (ADR-02). */
import { businessHoursBetween } from '@/domain/clock'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface AmberHoldRow {
  reviewId: string
  listingId: string
  tenantId: string
  tenantName: string
  instrument: string
  ratio: string | null
  band: string
  openedAt: string
  dueAt: string
  hoursLeft: number
  distressAttested: boolean
  collateralNote: string | null
  amberCapUsagePct: string | null
  screenBasis: unknown
}

export async function amberHolds(session: AppSession): Promise<{ asOf: string; open: AmberHoldRow[]; decided: AmberHoldRow[] }> {
  const now = clock().iso()
  return readAsCompliance(session, needOf('compliance/holds.amberHolds'), async (tx) => {
    const base = raw`
      select r.id as review_id, r.listing_id, l.tenant_id, t.display_name as tenant_name,
             i.instrument::text as instrument, l.screen_ratio::text as ratio, r.band::text as band,
             r.opened_at, r.due_at, l.screen_basis,
             exists(select 1 from compliance.distress_attestation a where a.listing_id = l.id) as distress_attested
        from compliance.screen_review r
        join market.listing l on l.id = r.listing_id
        join core.tenant t on t.id = l.tenant_id
        join market.instrument_rule i on i.id = l.instrument_rule_id
    `
    const openRows = await rows<{
      review_id: string; listing_id: string; tenant_id: string; tenant_name: string; instrument: string
      ratio: string | null; band: string; opened_at: unknown; due_at: unknown; screen_basis: unknown; distress_attested: boolean
    }>(tx, raw`${base} where r.outcome is null order by r.due_at asc`)
    const decidedRows = await rows<typeof openRows[number]>(tx, raw`${base} where r.outcome is not null order by r.opened_at desc limit 30`)

    // 20% amber-cap usage: this seller's trailing-90d screened-amber notional as a share of
    // its trailing-90d attested notional (08 §2.4) — best-effort from listing rows already
    // on hand, since no dedicated snapshot table owns this ratio outside a job run.
    /* DOCUMENTED DEGRADE (debt register #37, Round 4 · Part 2): the capacity-use column is the one
       read on this list that degrades. When it cannot be read every row's cell shows the em dash
       (`amberCapUsagePct: null`), never a guessed percentage, and the failure is logged — the hold
       list itself, which is the work, still throws on any failure of its own. The read runs in its
       own savepoint, so its failure leaves the transaction usable. */
    const capUsage = await tx.transaction((sp) => rows<{ tenant_id: string; used_pct: string | null }>(
      sp,
      raw`
        select tenant_id, case when sum(units * committed_rate) filter (where true) > 0
               then round(100 * sum(units * committed_rate) filter (where screen_band = 'amber') / nullif(sum(units * committed_rate), 0), 2)::text
               else null end as used_pct
          from market.listing
         where intake_at > ops.now() - interval '90 days'
         group by tenant_id
      `,
    )).catch((e: unknown) => {
      log.warn('compliance.holds.cap_usage_unread', { error: e })
      return [] as { tenant_id: string; used_pct: string | null }[]
    })
    const capByTenant = new Map(capUsage.map((c) => [c.tenant_id, c.used_pct]))

    const toRow = (r: (typeof openRows)[number]): AmberHoldRow => {
      const dueAtIso = toIso(r.due_at as never) as string
      const basis = (r.screen_basis ?? {}) as Record<string, unknown>
      return {
        reviewId: r.review_id, listingId: r.listing_id, tenantId: r.tenant_id, tenantName: r.tenant_name, instrument: r.instrument,
        ratio: r.ratio, band: r.band, openedAt: toIso(r.opened_at as never) as string, dueAt: dueAtIso,
        hoursLeft: Math.round(businessHoursBetween(now as never, dueAtIso as never, 'UTC', 'US') * 10) / 10,
        distressAttested: r.distress_attested,
        collateralNote: typeof basis.collateralNote === 'string' ? basis.collateralNote : null,
        amberCapUsagePct: capByTenant.get(r.tenant_id) ?? null,
        screenBasis: r.screen_basis,
      }
    }

    return { asOf: now, open: openRows.map(toRow), decided: decidedRows.map(toRow) }
  })
}
