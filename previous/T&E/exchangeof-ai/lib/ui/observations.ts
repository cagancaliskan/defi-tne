/* When a chart may draw (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC §2.2 item 9,
   DESIGN-DIRECTION AM-W1-2 and principle 10: "A chart earns its place").

   A chart of five points is a picture of five numbers, and a chart whose points are all the
   same value is a flat line that says one sentence. Neither earns the room a chart takes, so
   every house chart asks this module first and draws nothing when the answer is no; the call
   site then drops the whole titled region, so no empty heading is left behind.

   What counts as one observation is the chart's own unit:
     · area / line chart — a distinct x that has a non-null y in any series (zero and a
       negative count: an observed zero is data, an unmeasured month is not);
     · stacked bars — a row (its total is the value);
     · band — a row (its low/high pair is the value);
     · timeline — a span (its from/to pair is the value).
   Pure: no clock, no formatting, no I/O. */

/** The fewest observations a chart needs before it is drawn. */
export const MIN_OBSERVATIONS = 6

/** True when `n` observations are enough to draw a chart. */
export function enoughObservations(n: number): boolean {
  return Number.isFinite(n) && n >= MIN_OBSERVATIONS
}

/** True when at least two of the values differ. `null`, `undefined` and non-finite values
 *  are not observations and are ignored. Strings compare by value, so a caller can pass a
 *  composite key (a band's `lo:hi`, a span's `from/to`). */
export function varies(values: readonly (number | string | null | undefined)[]): boolean {
  const seen = new Set<number | string>()
  for (const v of values) {
    if (v === null || v === undefined) continue
    if (typeof v === 'number' && !Number.isFinite(v)) continue
    seen.add(v)
    if (seen.size >= 2) return true
  }
  return false
}

/** The gate every house chart applies (AM-W1-2): at least `MIN_OBSERVATIONS` non-null values
 *  AND at least two distinct values. Six equal values draw nothing; six that vary draw. */
export function chartable(values: readonly (number | null | undefined)[]): boolean {
  const observed = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  return enoughObservations(observed.length) && varies(observed)
}
