/* lib/queries/charts/pick-series.ts — which published series a "Price chart" link names
   (decisions/charts-audience.md §7.2; decisions A-CA3).

   A chart link sits on a surface about an instrument in a region — the Market's capacity region
   and activity sheet, a commitment page — never about a series. So the surface names the
   instrument, region and data class it shows, and this picks the series, in the order the Market
   already calls one "the published reference" (lib/queries/market-buyer/instruments.ts
   `referenceFor`):

     1. the reference's own code, when the surface already shows one;
     2. then the series of the surface's data class;
     3. then the lowest code.

   The first CHARTABLE one wins — `chartableSeriesIn` (lib/queries/charts/index.ts) answered, in
   the caller's own tenant session, which codes that session could chart. So the link normally
   names the series the Market calls the published reference, and never a series the reader would
   open to "not enough days" or to no chart at all.

   Pure: no I/O, no session. `published` is the `publishedSeries()` list the caller already holds
   (the free headline, `asPublicReader`), so picking reads nothing new. */

/** The fields of a published series this needs (a `PublicPoint` has them). */
export type PublishedSeriesRow = { code: string; instrument: string; region: string; dataClass: string }

/** What a surface knows about the thing it shows. */
export type ChartCard = { instrument: string; region: string; dataClass?: string | null; referenceCode?: string | null }

/** The codes of every published series for the card's instrument and region, best first. */
export function candidatesOf(card: ChartCard, published: readonly PublishedSeriesRow[]): string[] {
  const rank = (p: PublishedSeriesRow): [number, number, string] => [
    card.referenceCode && p.code === card.referenceCode ? 0 : 1,
    card.dataClass && p.dataClass === card.dataClass ? 0 : 1,
    p.code,
  ]
  const same = published.filter((p) => p.instrument === card.instrument && p.region === card.region)
  const ordered = [...same].sort((a, b) => {
    const [a1, a2, a3] = rank(a)
    const [b1, b2, b3] = rank(b)
    return a1 - b1 || a2 - b2 || (a3 < b3 ? -1 : a3 > b3 ? 1 : 0)
  })
  return [...new Set(ordered.map((p) => p.code))]
}

/** The series a chart link for this card names: the first candidate in `chartable`, or null — and
 *  on null the link is not drawn. */
export function chartSeriesFor(card: ChartCard, published: readonly PublishedSeriesRow[], chartable: ReadonlySet<string>): string | null {
  return candidatesOf(card, published).find((code) => chartable.has(code)) ?? null
}
