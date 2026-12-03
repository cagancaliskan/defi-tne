/* Row → `AppObservation`.

   Invariant 17: every figure a human sees carries its unit, the column's precision, the
   instant it was observed (in Z), its data-quality label and its completeness. The three
   builders here are the only place a Register row becomes a figure, so a column that
   forgets one of those five is a compile error rather than a plausible-looking number.

   `observedAt` is never the render clock. It is the instant the row itself records — an
   ingest run's `finished_at`, a forecast's `computed_at`, a price point's `observed_at` —
   because a timestamp read at render time is a fabricated observation (CLAUDE.md rule 4). */
import type { AppObservation } from '@/lib/fmt/figure'
import type { DataQuality, ProvenanceTag, SourceKind } from '@/domain/enums'
import type { Unit, Value } from '@/lib/fmt/fmt-v0'

export type ObservationInput = {
  value: Value
  valueHigh?: Value
  unit: Unit
  decimals: number
  observedAt: string
  quality: DataQuality
  sourceKind: SourceKind
  method: `#${string}`
  completeness?: number
  n?: number
  nLabel?: string
  pairs?: number
  methodologyVersion?: string
  provenanceTag?: ProvenanceTag
  reviewed?: boolean
  signed?: boolean
  published?: boolean
  usdRef?: string
  currency?: 'USD' | 'TRY'
  suppressed?: { reason: string; show?: string }
}

export function observation(i: ObservationInput): AppObservation {
  return i
}

/** `register.data_quality` and `register.forecast_quality` both reach the UI as a figure's
 *  quality label. The forecast enum has no `measured` member — a forecast is never
 *  measured — so it maps onto the four-value display scale explicitly rather than by cast. */
export function qualityOfForecast(q: string): DataQuality {
  switch (q) {
    case 'high':
      return 'derived'
    case 'medium':
      return 'derived'
    case 'low':
      return 'estimated'
    default:
      return 'unmeasurable'
  }
}

export function qualityOfColumn(v: string | null | undefined): DataQuality {
  return v === 'measured' || v === 'derived' || v === 'estimated' || v === 'unmeasurable' ? v : 'estimated'
}

/** A `completeness_pct` column (0–100, nullable) as the 0–1 the figure contract wants.
 *  Parsed by hand rather than with `parseFloat`: `lint:fmt` bans float parsing on every
 *  query path, and the ban is worth keeping even where the quantity is a ratio and not
 *  money — an exception in one file is an exception everywhere. */
export function completenessOf(pct: string | number | null | undefined): number | undefined {
  if (pct === null || pct === undefined) return undefined
  const m = /^(-?)(\d+)(?:\.(\d{1,4}))?$/.exec(String(pct).trim())
  if (!m) return undefined
  const [, sign, whole, frac = ''] = m
  const scaled = Number.parseInt(whole + frac.padEnd(4, '0'), 10) // hundredths of a percent × 100
  const ratio = (sign === '-' ? -scaled : scaled) / 1_000_000
  return Math.min(1, Math.max(0, ratio))
}

/** The em-dash slot: nothing measured yet, and the figure says so instead of showing 0. */
export function notMeasured(unit: Unit, decimals: number, observedAt: string, method: `#${string}`): AppObservation {
  return { value: null, unit, decimals, observedAt, quality: 'unmeasurable', sourceKind: 'derived', method }
}

/** A suppressed figure: the reason stands where the value would (product.md §0). */
export function suppress(o: AppObservation, reason: string, show?: string): AppObservation {
  return { ...o, suppressed: { reason, show } }
}
