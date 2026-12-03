/* dtok-v0 — the canonical unit of account. 04 §2.1 owns the unit; this implements it per
   16 §6.1 (verbatim weight table) and 05 §2.3.1–2.3.2 (why tokens cannot be the unit, the
   dtok_consumed / dtok_delivered split, the 5:1 invariance property).

   Pure function over a row. No database, no I/O, fully unit-testable, versioned. Every
   weight below is a published, versioned methodology parameter — never silently changed,
   never forked. */
import { Decimal, dec, type DecimalLike, ZERO } from '@/domain/decimal'
import type { BillingClass } from '@/domain/enums'

export const VERSION = 'dtok-v0' as const

/** doc 04's grades. G2 is the reference grade (differential(G2,t) ≡ 1.000 by construction,
 *  domain/index owns the differential table — dtok only needs the grade to pick R_out). */
export const GRADE = ['G1', 'G2', 'G3', 'G4'] as const
export type Grade = (typeof GRADE)[number]

/** 16 §6.1, verbatim. Output weight is grade-specific and frozen at listing. */
export const R_OUT: Readonly<Record<Grade, Decimal>> = {
  G1: new Decimal('5.0'),
  G2: new Decimal('5.0'),
  G3: new Decimal('4.0'),
  G4: new Decimal('3.0'),
}

/** Reasoning is counted only up to ρ = 4.0× visible output in the *contract* spec (04); v0
 *  does not enforce the cap (see SIMPLIFICATIONS) but the constant is published here so a
 *  later version and the report appendix can cite it without re-deriving it. */
export const RHO_REASONING_CAP = new Decimal('4.0')

/** 16 §6.1 BASE_WEIGHT, verbatim — do not reorder, do not round differently. */
export const BASE_WEIGHT: Readonly<Partial<Record<BillingClass, Decimal>>> = {
  input_uncached: new Decimal('1.00'),
  input_cache_read: new Decimal('0.10'), // 1.00 when `delivered` (the diagnostic weight)
  input_cache_write_5m: new Decimal('1.25'),
  input_cache_write_1h: new Decimal('2.00'),
  embedding_input: new Decimal('1.00'),
  tool_call_metered: new Decimal('1.00'),
}

/** `input_cache_read` re-weighted to 1.00 — the `dtok_delivered` diagnostic only, per
 *  05 §2.3.2. Never a unit of account; never appears in a price, a contract or the index. */
const DELIVERED_CACHE_READ_WEIGHT = new Decimal('1.00')

const LONG_CONTEXT_MULTIPLIER = new Decimal('2.00')
const BATCH_MULTIPLIER = new Decimal('0.50')

const OUTPUT_CLASSES = new Set<BillingClass>(['output_visible', 'output_reasoning'])
/** Classes carrying zero dTok in v0 — cost still counts; dTok does not (16 §6.1 table). */
const UNMETERED_CLASSES = new Set<BillingClass>(['image_input', 'audio_second', 'container_hour'])

export interface DtokOptions {
  /** Async/batch delivery: ×0.50. */
  batch?: boolean
  /** Any request whose context exceeds 200,000 tokens: ×2.00 on input classes only. */
  longContext?: boolean
  /** `dtok_delivered` diagnostic: `input_cache_read` re-weighted to 1.00. Never used for a
   *  price, a contract or the index — 05 §2.3.2. */
  delivered?: boolean
}

/** dtok(cls, qty, grade, opts) — the one weighting function. Returns `dtok_consumed`
 *  unless `delivered: true`, in which case it returns the `dtok_delivered` diagnostic for
 *  `input_cache_read` (every other class is identical under either mode). */
export function dtok(cls: BillingClass, qty: DecimalLike, grade: Grade, opts: DtokOptions = {}): Decimal {
  const q = dec(qty)
  if (!GRADE.includes(grade)) throw new RangeError(`dtok-v0: unknown grade ${JSON.stringify(grade)}`)

  let w: Decimal
  if (OUTPUT_CLASSES.has(cls)) {
    w = R_OUT[grade]
  } else if (cls === 'input_cache_read' && opts.delivered) {
    w = DELIVERED_CACHE_READ_WEIGHT
  } else if (cls in BASE_WEIGHT) {
    w = BASE_WEIGHT[cls] as Decimal
  } else if (UNMETERED_CLASSES.has(cls)) {
    return ZERO
  } else {
    // Unknown to v0 (e.g. a future billing class): unmetered, not an error — cost still
    // counts upstream, dTok does not, exactly like image/audio/container.
    return ZERO
  }

  let v = q.times(w)
  if (opts.longContext && cls.startsWith('input')) v = v.times(LONG_CONTEXT_MULTIPLIER)
  if (opts.batch) v = v.times(BATCH_MULTIPLIER)
  return v
}

/** Look up a model's grade in a caller-supplied map (P1's `model_grade_map`, ~40 rows).
 *  Throws on a miss rather than defaulting silently — a grade is a listing-time fact, and
 *  an unresolved grade must block the computation that needs it, not guess G2 (corpus is
 *  silent on a fallback; this is the P3a choice, see the report). */
export function gradeOf(modelSlug: string, map: Readonly<Record<string, Grade>>): Grade {
  const g = map[modelSlug]
  if (!g) throw new Error(`dtok-v0: no grade for model ${JSON.stringify(modelSlug)} in model_grade_map`)
  return g
}

/** 16 §6.1's method appendix, as data, so the report renderer can print it without
 *  re-deriving the prose. Every dTok number the app shows a human cites this table. */
export interface Simplification {
  readonly simplification: string
  readonly consequence: string
  readonly bias: string
}

export const SIMPLIFICATIONS: readonly Simplification[] = [
  {
    simplification: 'Grade from a static YAML/table map (~40 models), not measured',
    consequence: 'A grade dispute is a config change, not a data problem',
    bias: 'none, but it is an opinion',
  },
  {
    simplification: 'No reference-tokenizer recount; qty_reference is NULL',
    consequence: 'No substitution detection, no cross-tokenizer comparability',
    bias: 'none within a provider',
  },
  {
    simplification: "Reasoning tokens folded into output_visible's weight where not separable (ρ=4.0 cap not enforced)",
    consequence: 'The ρ = 4.0 cap can never bind',
    bias: 'overstates visible output; understates nothing',
  },
  {
    simplification: 'Cache-write TTL defaults to 5m (1.25) where not exposed by the provider',
    consequence: 'Anthropic is exact; everyone else assumes',
    bias: 'understates dTok on 1h-cache workloads by up to 60% of that class',
  },
  {
    simplification: 'context_tier always short — daily aggregates cannot resolve per-request context',
    consequence: 'The ×2 long-context multiplier never fires',
    bias: 'understates dTok for long-context traffic, therefore overstates $/M dTok',
  },
  {
    simplification: 'Image / audio / container-hour carry no dTok',
    consequence: 'Their cost counts, their dTok does not',
    bias: 'overstates $/M dTok on multimodal workloads — print the excluded-cost share',
  },
] as const
