/* The anonymised stranding curve, as pure arithmetic (no database, no clock) — so the
   k-anonymity and currency rules are unit-testable at the layer they live in.

   Three rules, each a reason the wave-2 briefing was wrong or could leak:

     1. ONE CURRENCY (PRD §6; 05 §6). `register.stranding_forecast.stranded_p50` is in the
        forecast's own `currency`. A TRY figure summed as if it were USD made Anadolu
        Enerji ~72% of the "USD" total and blocked the page (P5-G#2). Every non-USD row is
        converted to a USD reference through `domain/fx.usdRef` with the dated `fx_rate` on
        or before the forecast's `as_of`; a row with no such rate is EXCLUDED and counted —
        never converted at a guessed rate, never summed raw.
     2. k-ANONYMITY ON THE WHOLE CURVE (05 §6; 19 §4 rung 1). ≥5 contributing customer
        tenants, none above 30% of the USD total — `domain/index.kAnon`, the same function
        and thresholds P5-F's `panel_aggregate` uses. Fails ⇒ nothing is returned but the
        reasons.
     3. k-ANONYMITY PER EXPIRY MONTH. A month bucket is a figure too: a month carried by
        one tenant IS that tenant's stranded value. Each month is published only when it
        clears the same rule on its own contributors; the rest are withheld and only their
        COUNT is returned (not the months, not the values). */
import { dec, ZERO, type Decimal, type DecimalLike } from '@/domain/decimal'
import { usdRef, type FxRateRow } from '@/domain/fx'
import { kAnon, type ContributorShare } from '@/domain/index'

export interface ForecastInput {
  tenantId: string
  /** YYYY-MM-DD — the commitment's expiry. */
  endsOn: string
  /** Decimal string in `currency`. */
  strandedP50: string
  currency: string
  /** The dated fx_rate on or before the forecast's as_of, when the currency is not USD. */
  fx: FxRateRow | null
}

export interface CurveMonth {
  /** YYYY-MM */
  month: string
  strandedP50Usd: string
  tenantCount: number
}

export type Curve =
  | {
      ok: true
      tenantCount: number
      maxTenantShare: string
      months: CurveMonth[]
      withheldMonths: number
      excludedNoFx: number
      /** The latest fx rate date used for a conversion, or null when every row was USD. */
      fxRateDate: string | null
    }
  | { ok: false; reasons: string[]; excludedNoFx: number }

function sharesOf(byTenant: Map<string, Decimal>): ContributorShare[] {
  const total = [...byTenant.values()].reduce((s, v) => s.add(v), ZERO)
  return [...byTenant.entries()].map(([contributorId, v]) => ({ contributorId, share: total.isZero() ? ZERO : v.div(total) }))
}

export function assembleCurve(input: readonly ForecastInput[]): Curve {
  let excludedNoFx = 0
  let fxRateDate: string | null = null
  const usd: { tenantId: string; month: string; value: Decimal }[] = []

  for (const r of input) {
    const amount = dec(r.strandedP50)
    if (!amount.gt(ZERO)) continue
    let value: Decimal
    if (r.currency === 'USD') {
      value = amount
    } else if (!r.fx) {
      excludedNoFx += 1
      continue
    } else {
      try {
        const ref = usdRef(amount, r.currency, r.fx)
        value = ref.usdRef
        if (ref.rateDate && (fxRateDate === null || ref.rateDate > fxRateDate)) fxRateDate = ref.rateDate
      } catch {
        // an fx row that does not price this currency against USD is no rate at all
        excludedNoFx += 1
        continue
      }
    }
    usd.push({ tenantId: r.tenantId, month: r.endsOn.slice(0, 7), value })
  }

  const byTenant = new Map<string, Decimal>()
  for (const r of usd) byTenant.set(r.tenantId, (byTenant.get(r.tenantId) ?? ZERO).add(r.value))
  const shares = sharesOf(byTenant)
  const gate = kAnon(shares)
  if (!gate.ok) return { ok: false, reasons: [...gate.reasons], excludedNoFx }

  const byMonth = new Map<string, Map<string, Decimal>>()
  for (const r of usd) {
    const cell = byMonth.get(r.month) ?? new Map<string, Decimal>()
    cell.set(r.tenantId, (cell.get(r.tenantId) ?? ZERO).add(r.value))
    byMonth.set(r.month, cell)
  }

  const months: CurveMonth[] = []
  let withheldMonths = 0
  for (const [month, cell] of [...byMonth.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (!kAnon(sharesOf(cell)).ok) {
      withheldMonths += 1
      continue
    }
    const sum = [...cell.values()].reduce((s, v) => s.add(v), ZERO)
    months.push({ month, strandedP50Usd: sum.toDP(6).toString(), tenantCount: cell.size })
  }

  const maxShare = shares.reduce((m, s) => (s.share.gt(m) ? s.share : m), ZERO)
  return { ok: true, tenantCount: shares.length, maxTenantShare: maxShare.toDP(4).toString(), months, withheldMonths, excludedNoFx, fxRateDate }
}

/* ── publishing a month (SECURITY-R1 SEC-022, 25 Sep 2026) ─────────────────────────────── */

/** A published month's value is rounded to this many US dollars. */
export const BRIEFING_ROUNDING_USD = 10000

/** A month as the provider may read it: rounded to the nearest ten thousand US dollars (the
 *  house rounding, half to even — domain/decimal.ts).

    WHY (SEC-022). The exact month sum let a provider difference its own briefing: the curve
    is recomputed on every read, so a customer whose forecast joins or leaves a month moves it
    by exactly that forecast — day over day, one newcomer's likely-unused value, to the
    dollar. Rounded to ten thousand, a forecast smaller than the step usually moves nothing,
    and a larger one moves the month by a multiple of the step rather than by its value. The
    largest customer's share, which printed beside the total gave that customer's own value
    back (share × total), is no longer returned at all (./briefing.ts). */
export function publishedMonthUsd(v: DecimalLike): string {
  return dec(v).div(BRIEFING_ROUNDING_USD).toDecimalPlaces(0).times(BRIEFING_ROUNDING_USD).toString()
}
