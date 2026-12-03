/* WHAT ENDS IN THE NEXT TWELVE MONTHS (W3-L1, 26 Sep 2026; w3-register.md §4.1, §5.5; BUILD-SPEC-W3-7
   V2 — a new page query belongs to the lane that creates it).

   The one chart on Commitments: twelve monthly bars from this month, each the US-dollar reference of
   the commitments ending in it, split into what has been used so far and what has not been used yet.
   It replaces the position page's "committed by expiry" and the timeline's picture of the same thing.

     · LEAVES ONLY. An umbrella's amount is its members' amounts again (05 §2.4 ①), so an umbrella is
       never counted — its members are, each in its own month.
     · US-DOLLAR REFERENCE. Amounts are never summed across currencies in their own units (ADR-06):
       a USD commitment counts its amount, any other its stored `amount_usd_ref`. One with no
       reference is left out rather than guessed.
     · USED SO FAR is the latest forecast's measured `consumed_to_date`, never below zero and never
       above the amount (a draw past the amount is overage, not use of the commitment), converted
       at the commitment's own reference ratio. With no forecast yet, nothing is used so far.

   `endingMonths` is the arithmetic, pure and in Decimal (rule 3), so the unit test proves the window,
   the leaves and the cap without a database. `endingByMonthIn` is the one read, in the
   organisation's own session (RLS: its own rows only). Values leave as decimal strings. */
import type { TenantContext } from '@/lib/auth/session'
import { dec, ZERO, type Decimal } from '@/domain/decimal'
import { asRegisterTenant, raw, rows, toIsoDate, type Num, type Tx } from './sql'

/** How many monthly bars the chart draws, this month first. */
export const ENDING_MONTHS = 12

/** One month of the chart. `month` is `YYYY-MM`; both amounts are US-dollar reference decimals. */
export type EndingMonth = { month: string; endsUsd: string; usedUsd: string }

/** One commitment as the arithmetic needs it. */
export type EndingInput = {
  endsOn: string
  amount: Num
  currency: string
  amountUsdRef: Num
  /** The latest forecast's `consumed_to_date`, in the commitment's own currency, or null. */
  consumed: Num
  /** True for an umbrella (it has members): never counted. */
  umbrella: boolean
}

const YM = /^(\d{4})-(\d{2})/

/** `YYYY-MM` for this month and the `n − 1` after it. `today` is `YYYY-MM-DD` from the business
 *  clock (lib/clock.ts), never read here. */
export function monthsFrom(today: string, n = ENDING_MONTHS): string[] {
  const m = YM.exec(today)
  if (!m) throw new Error(`register/ending: today must be YYYY-MM-DD, got ${JSON.stringify(today)}`)
  const year = Number.parseInt(m[1]!, 10)
  const month = Number.parseInt(m[2]!, 10) - 1
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const k = month + i
    const y = year + Math.floor(k / 12)
    out.push(`${String(y).padStart(4, '0')}-${String((k % 12) + 1).padStart(2, '0')}`)
  }
  return out
}

/** The twelve months, each summed from the leaves that end in it (see the header). */
export function endingMonths(input: readonly EndingInput[], today: string): EndingMonth[] {
  const months = monthsFrom(today)
  const ends = new Map<string, Decimal>(months.map((m) => [m, ZERO]))
  const used = new Map<string, Decimal>(months.map((m) => [m, ZERO]))
  for (const c of input) {
    if (c.umbrella || c.amount === null) continue
    const month = YM.exec(c.endsOn)?.[0]
    if (!month || !ends.has(month)) continue
    const amount = dec(c.amount)
    if (amount.lessThanOrEqualTo(ZERO)) continue
    const usd = c.currency === 'USD' ? amount : c.amountUsdRef === null ? null : dec(c.amountUsdRef)
    if (usd === null) continue
    const consumed = c.consumed === null ? ZERO : dec(c.consumed)
    const capped = consumed.isNegative() ? ZERO : consumed.greaterThan(amount) ? amount : consumed
    const usedUsd = c.currency === 'USD' ? capped : capped.times(usd).dividedBy(amount)
    ends.set(month, ends.get(month)!.plus(usd))
    used.set(month, used.get(month)!.plus(usedUsd))
  }
  return months.map((m) => ({ month: m, endsUsd: ends.get(m)!.toDP(6).toString(), usedUsd: used.get(m)!.toDP(6).toString() }))
}

/** The read: every commitment ending in the window, with its latest forecast's use, in one
 *  statement. Umbrellas come back flagged and are dropped by `endingMonths`. */
export async function endingByMonthIn(tx: Tx, today: string): Promise<EndingMonth[]> {
  const found = await rows<{ ends_on: Date | string; amount: Num; currency: string; amount_usd_ref: Num; consumed: Num; umbrella: boolean }>(
    tx,
    raw`with latest as (
          select distinct on (f.commitment_id) f.commitment_id, f.params->>'consumed_to_date' as consumed
            from register.stranding_forecast f
           order by f.commitment_id, f.as_of desc, f.computed_at desc
        )
        select c.ends_on, c.amount::text as amount, c.currency, c.amount_usd_ref::text as amount_usd_ref, l.consumed,
               exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id) as umbrella
          from register.commitment c
          left join latest l on l.commitment_id = c.id
         where c.ends_on >= date_trunc('month', ${today}::date)
           and c.ends_on < date_trunc('month', ${today}::date) + interval '12 months'`,
  )
  return endingMonths(
    found.map((r) => ({
      endsOn: toIsoDate(r.ends_on) ?? '',
      amount: r.amount ?? null,
      currency: String(r.currency ?? 'USD'),
      amountUsdRef: r.amount_usd_ref ?? null,
      consumed: r.consumed ?? null,
      umbrella: r.umbrella === true,
    })),
    today,
  )
}

export async function endingByMonth(ctx: TenantContext, today: string): Promise<EndingMonth[]> {
  return asRegisterTenant(ctx, (tx) => endingByMonthIn(tx, today))
}
