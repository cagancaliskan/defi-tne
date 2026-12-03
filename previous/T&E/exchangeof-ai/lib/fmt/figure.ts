/* The Observation contract for the app. Inherited from İşler/TnE/website/lib/observation.ts
   and generalised to `AppObservation` exactly as docs/design/panel/product.md §4 specifies.

   Two things fall out of these types, and they are the whole point:

   ONE — a figure that cannot prove itself is a compile error or a render-time throw, never
   a warning. `assertObservation` runs in every <Figure>; `display()` runs the same guards.

   TWO — sourceKind drives the colour. ADR-07: ONLY 'transacted' renders in --signal amber:
   settled transfer prices, accepted prints, published series points. Corridor, list-
   equivalent, quotes, forecasts, estimates are --accent. AMBER MEANS WE SAW THE
   TRANSACTION, and reserving it makes it a promise the design system keeps. */
import type { DataQuality, ProvenanceTag, SourceKind } from '@/domain/enums'
import { isIsoZ, type FigureLike } from './fmt-v0'

export type { SourceKind, DataQuality, ProvenanceTag }

export type AppObservation = FigureLike & {
  /** Shown beside non-USD money where 03 §4 / 20 §7 require a USD reference. Already
   *  formatted? No — a decimal string; the component formats it as USD. */
  usdRef?: string
  sourceKind: SourceKind
  /** What n counts, with `{n}` as the placeholder: "{n} transactions". */
  nLabel?: string
  /** Distinct counterparty pairs behind a published point. */
  pairs?: number
  /** 'strand-v0.1' | 'spread-v0.1' | 'dtok-v0' | 'ref-v0' | 'corridor-v0' | 'screen-v0' | 'fee-v0' */
  methodologyVersion?: string
  /** Anchor into /[locale]/method. Required. */
  method: `#${string}`
  /** Corpus-sourced figures only (content/facts.ts). */
  provenanceTag?: ProvenanceTag
  /** Lease verdicts: false ⇒ a DRAFT chip; export reads reviewed rows only. */
  reviewed?: boolean
  /** The founder has not closed this input yet (plan "Before P0 starts" #3; ADR-0003
   *  footer "Open founder inputs (rendered in-app as [FOUNDER INPUT] badges)"). Set by
   *  `content/facts.factFigure()` from `Fact.founderInput`; <Figure> and <FigureCell>
   *  render a visible [FOUNDER INPUT] badge. A reader must never take one of these three
   *  numbers for a settled rate. */
  founderInput?: boolean
}

/** Build-time / render-time validation. Throws rather than warns. */
export function assertObservation(o: AppObservation, where: string): void {
  const fail = (msg: string): never => {
    throw new Error(`<Figure> at ${where}: ${msg}`)
  }
  if (!isIsoZ(o.observedAt)) {
    fail(`observedAt must be ISO 8601 ending in Z, got ${JSON.stringify(o.observedAt)}. A value derived from Date.now() is a fabricated observation and must be impossible.`)
  }
  if (typeof o.method !== 'string' || !o.method.startsWith('#') || o.method.length < 2) {
    fail(`method must be an anchor into /method such as "#strand-v0.1", got ${JSON.stringify(o.method)}.`)
  }
  if (o.n !== undefined && (o.n < 0 || !Number.isInteger(o.n))) fail(`n must be a non-negative integer, got ${o.n}.`)
  if (o.pairs !== undefined && (o.pairs < 0 || !Number.isInteger(o.pairs))) fail(`pairs must be a non-negative integer, got ${o.pairs}.`)
  if (o.n !== undefined && o.pairs !== undefined && o.pairs > o.n) fail(`pairs (${o.pairs}) cannot exceed n (${o.n}).`)
  if (o.completeness !== undefined && (o.completeness < 0 || o.completeness > 1)) fail(`completeness must be between 0 and 1, got ${o.completeness}.`)
  if (o.published && !o.n) fail(`a published price must carry n (PRD §2.11 rule 5).`)
  // ADR-07: amber means we saw the transactions. A transacted figure must say how many —
  // except the honest empty slot (value null, n 0): no print yet, and the slot says so.
  if (o.sourceKind === 'transacted' && (o.n === undefined || (o.n === 0 && o.value !== null))) {
    fail(`sourceKind is transacted but n is missing — amber means we saw the transactions (ADR-07).`)
  }
  if (o.n === 0 && o.value !== null && o.value !== 'unmeasurable' && !o.suppressed) {
    fail(`n is 0 but value is ${JSON.stringify(String(o.value))}. A figure with no observations behind it renders the em dash.`)
  }
  if (o.quality === 'unmeasurable' && o.value !== 'unmeasurable' && o.value !== null) {
    fail(`quality is unmeasurable but a value is given; use value: 'unmeasurable'.`)
  }
  if (o.valueHigh !== undefined && o.value === null) fail(`valueHigh given with a null value.`)
  if (!Number.isInteger(o.decimals) || o.decimals < 0) fail(`decimals must be a non-negative integer, got ${o.decimals}.`)
}

/* The colour rule, and it matters more than it looks.

     sourceKind === 'transacted'   ->  --signal   (amber)
     everything else               ->  --accent   (blue)
     value === null | suppressed   ->  --ghost frame, --mut glyph (never a ghost glyph:
                                       --ghost measures 1.61:1 and is invisible)          */
export type Tone = 'signal' | 'accent' | 'none'

export function figureTone(o: AppObservation): Tone {
  if (o.value === null || o.suppressed) return 'none'
  return o.sourceKind === 'transacted' ? 'signal' : 'accent'
}

/** PRD §2.4 quality as a glyph for table cells; the word travels in the legend. */
export const QUALITY_GLYPH: Record<DataQuality, string> = {
  measured: '●',
  derived: '◐',
  estimated: '○',
  unmeasurable: '⊘',
}

/** Provenance tag rendering: HARD/MED/SOFT in accent, EST and UNVERIFIED in --mut. Never
 *  a colour that means transacted. */
export const PROVENANCE_TONE: Record<ProvenanceTag, 'accent' | 'mut'> = {
  HARD: 'accent',
  MED: 'accent',
  SOFT: 'accent',
  EST: 'mut',
  UNVERIFIED: 'mut',
}
