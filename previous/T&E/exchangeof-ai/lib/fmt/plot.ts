/* lib/fmt/plot.ts — fmt-v0 for canvases and axes (charts spec §5.1).

   A chart engine draws in pixels, so a value has to become a JavaScript number somewhere. That
   somewhere is `plotY`, and only `plotY`: it is the one place in the product where a published
   decimal string turns into a float, and the float is used for a pixel position and nothing else.
   Every string the engine prints back — an axis tick, the crosshair's price tag, a date — goes
   through the functions below, which hand the number straight back to fmt-v0 as a Decimal. So the
   canvas prints the same bytes a <Figure> prints, rounded ROUND_HALF_EVEN at the column's
   precision, with U+2212 for a minus.

   No Intl and no ambient locale, exactly like fmt-v0: EN and TR render identical strings
   (tests/unit/charts/format.test.ts runs the same vector under en_US and tr_TR and byte-compares).
   Words ("Day", "All times UTC") never come from here: they come from messages/{en,tr}/charts.json.

   These run inside the engine's paint loop, so a formatter never throws on a number: a value that
   is not finite prints the em dash. A malformed DATE is a programming error and does throw.

   Client-safe: imports only fmt-v0, domain/decimal and domain/clock's pure calendar. It never
   imports `lightweight-charts` (only components/charts/technical/engine/** may; spec §1.2), so the
   engine's TickMarkType is mirrored in `TICK_MARK` and lane C's engine test pins the mirror. */
import { dec } from '@/domain/decimal'
import { epochDayOf, formatIsoDate, isoDateOfEpochDay } from '@/domain/clock/civil'
import { isIsoDate, type IsoDate } from '@/domain/clock/types'
import { EM_DASH, dateOnly, money, num, pct, ratio, unitCurrency, withUnit, type Unit } from './fmt-v0'

/** lightweight-charts' `TickMarkType`, mirrored so this module never imports the engine. */
export const TICK_MARK = { Year: 0, Month: 1, DayOfMonth: 2, Time: 3, TimeWithSeconds: 4 } as const
/** One of `TICK_MARK`'s values; any other number is formatted as a day. */
export type TickMarkType = number

const SECONDS_PER_DAY = 86_400

/** The ONE decimal-string → number conversion, for pixel positions only. Throws on anything that
 *  is not a finite decimal: a series that cannot be placed must not be placed somewhere. */
export function plotY(v: string): number {
  const n = dec(v).toNumber()
  if (!Number.isFinite(n)) throw new RangeError(`fmt/plot: not a finite value: ${JSON.stringify(v)}`)
  return n
}

/**
 * The price axis and the crosshair's price tag: the value at the column's precision with the
 * unit's MARK — `$118.40`, `TRY 71.23`, `29.0%`, `1.20×`, `1,200` — never the rate's denominator
 * (`/PTU-mo`), which the header's figure carries and which would make every tick 14 characters wide.
 * A money or rate unit keeps its currency mark so a price axis can never be read as an RSI scale.
 */
export function plotLabel(v: number, unit: Unit, decimals: number): string {
  if (!Number.isFinite(v)) return EM_DASH
  const d = dec(v)
  const cur = unitCurrency(unit)
  if (cur) return money(d, cur, decimals)
  if (unit === '%') return pct(d, decimals)
  if (unit === '×') return ratio(d, decimals)
  return num(d, unit === 'count' ? 0 : decimals)
}

/** A plain number at a fixed precision: the RSI axis (whole numbers, as the legend prints it), Indexed to 100. */
export function plotNum(v: number, decimals: number): string {
  if (!Number.isFinite(v)) return EM_DASH
  return num(dec(v), decimals)
}

/** A signed percentage at 1 dp: `+4.2%`, `−3.1%`, `0.0%` (ROC, the % scale, spread in %). */
export function plotPct(v: number): string {
  if (!Number.isFinite(v)) return EM_DASH
  return withUnit(dec(v), '%', 1, true)
}

/** A count at 0 dp. The crosshair can stand between two whole counts; its tag then prints the
 *  count's column precision (0 dp), the way every other axis prints its own. */
export function plotCount(v: number): string {
  if (!Number.isFinite(v)) return EM_DASH
  return num(dec(v), 0)
}

/** A published day: `2 Sep 2026` (fmt-v0 `dateOnly`). */
export function plotDate(iso: IsoDate): string {
  return dateOnly(iso)
}

/**
 * A time-axis tick: a string for EVERY tick-mark type, so the engine never falls back to its own
 * locale formatter (spec §1.3). Year → `2026`, Month → `Sep`, anything else → `2 Sep`. A daily
 * series has no time of day, so Time and TimeWithSeconds print the day.
 */
export function plotTick(iso: IsoDate, type: TickMarkType): string {
  const [day, month, year] = dateOnly(iso).split(' ')
  if (type === TICK_MARK.Year) return year!
  if (type === TICK_MARK.Month) return month!
  return `${day} ${month}`
}

/** A real calendar day (`2026-02-30` and month 13 are not): it survives the epoch-day round trip. */
function realDay(d: string): boolean {
  return isIsoDate(d) && isoDateOfEpochDay(epochDayOf(d)) === d
}

/** The engine's `Time` → a published day. Accepts the three shapes lightweight-charts uses: a
 *  `YYYY-MM-DD` string, a business day `{ year, month, day }`, and a UTC timestamp in seconds. */
export function isoOfTime(t: unknown): IsoDate {
  if (typeof t === 'string') {
    const d = t.slice(0, 10)
    if (realDay(d)) return d
  } else if (typeof t === 'number' && Number.isFinite(t)) {
    return isoDateOfEpochDay(Math.floor(t / SECONDS_PER_DAY))
  } else if (t !== null && typeof t === 'object') {
    const { year, month, day } = t as { year?: unknown; month?: unknown; day?: unknown }
    if (Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)) {
      const d = formatIsoDate(year as number, month as number, day as number)
      if (realDay(d)) return d
    }
  }
  throw new TypeError(`fmt/plot: not a chart time: ${JSON.stringify(t)}`)
}
