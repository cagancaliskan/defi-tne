/* The frozen sample the landing's pictures read (Round 4 · landing part 1c, lane L-TILES, 16 Oct 2026): the hero's five
   tiles until part 8 (18 Oct 2026), and since then the index the chart draws, the how frames and the who screens.

   A TYPED VIEW OF lib/landing/sample.json, NOTHING MORE. The JSON is written by
   scripts/landing-sample-snapshot.ts (lane L-SNAP) from the seed's own pure functions and cited constants, on the
   seed's epoch: synthetic values, never a published price (its own `source` line says so). The brief for this lane
   names a reader at `lib/landing/sample.ts` (`sampleSeries(code)`, `sampleTicket()`, `sampleQuotes()`,
   `sampleConsent()`, `SAMPLE_FROZEN_AT`); that file did not exist when the tiles were written, and lib/landing/** is
   not this lane's to create. So the same five names are defined here over the same JSON, and when the shared reader
   lands this file becomes one line: `export * from '@/lib/landing/sample'`.

   Words are not read from the JSON's `text` copies: a tile asks the product's own messages for the key the JSON
   names (`ns` + `key`), so the reader's language and the product's wording are the messages', never a snapshot's. */
import raw from '@/lib/landing/sample.json'
import type { Currency } from '@/lib/fmt/fmt-v0'

type Locale = 'en' | 'tr'

/** A word the product already says: its namespace (messages/<locale>/<ns>.json) and its key there. */
export type SampleWord = { ns: string; key: string; text: Record<Locale, string> }
/** A state as the product records it: the table it belongs to (`slice`, `listing`), its code, its gloss key. */
export type SampleState = { kind: string; code: string; gloss: SampleWord; tone: string }

export type SampleSeries = {
  code: string
  displayName: string
  provider: string
  instrument: string
  currency: string
  /** The fmt-v0 unit the figure is drawn in (`seriesUnit`), e.g. `per_unit`, `$/PTU-mo`. */
  unit: string
  /** What one unit is called (`PTU-month`, `USD`, `GPU-hour`). */
  unitLabel: string
  /** The column precision (`decimalsFor`). */
  decimals: number
  methodologyVersion: string
  latest: { day: string; value: string; kind: string; nTx: number; nPairs: number; flagged: boolean; publishedAt: string; revisionNo: number }
  chartable: boolean
  history: { day: string; value: string; kind: string }[]
}

export type SampleTicket = {
  seller: SampleWord
  buyer: SampleWord
  instrument: string
  provider: string
  units: string
  unitLabel: string
  pricePerUnit: string
  currency: string
  decimals: number
  state: SampleState
  matchedAt: string
}

export type SampleQuote = {
  /** `ask` (a posted price on an offer) or `matched_price` (the price a buyer and a seller agreed). */
  kind: string
  instrument: string
  units: string
  unitLabel: string
  price: string
  currency: string
  decimals: number
  state: SampleState
}

export type SampleConsent = { provider: string; instrument: string; state: SampleState; signedOn: string; signedAt: string }

type Sample = { frozenAt: string; source: string; series: SampleSeries[]; ticket: SampleTicket; quotes: SampleQuote[]; consent: SampleConsent }

const SAMPLE: Sample = raw

/** When the sample was frozen: the seed's epoch, ISO Z. */
export const SAMPLE_FROZEN_AT: string = SAMPLE.frozenAt

/** The series the first screen draws and the index tile states: OpenAI GC, US-East, 6 to 12 months. */
export const HERO_SERIES_CODE = 'TE.openai_gc.us-east.D2.6-12'

export function sampleSeries(code: string): SampleSeries {
  const s = SAMPLE.series.find((x) => x.code === code)
  if (!s) throw new Error(`landing sample: no series ${code} in lib/landing/sample.json`)
  return s
}

export const sampleTicket = (): SampleTicket => SAMPLE.ticket
/** Unread on the page since part 8 (the quotes tile is retired); kept with the sample's quotes, which a test reads. */
export const sampleQuotes = (): readonly SampleQuote[] => SAMPLE.quotes
export const sampleConsent = (): SampleConsent => SAMPLE.consent

/** The two settlement currencies fmt-v0 draws (ADR-06). Anything else is a sample error, said loudly. */
export function currencyOf(code: string): Currency {
  if (code === 'USD' || code === 'TRY') return code
  throw new Error(`landing sample: currency ${code} is neither USD nor TRY`)
}

/** The product's "per <unit>" word for an instrument unit (`register.form.unit.*`, the commitment form's own), or
 *  null when it has none. */
export function perUnitKey(unitLabel: string): string | null {
  switch (unitLabel) {
    case 'PTU-month':
      return 'form.unit.ptuMonth'
    case 'GSU-month':
      return 'form.unit.gsuMonth'
    case 'GPU-hour':
      return 'form.unit.gpuHour'
    default:
      return null
  }
}
