/* The arithmetic between the stored reference rows and `domain/index.assessPoint`. Pure: no
   database, no clock — the caller hands in rows and instants, so the nightly recompute and
   the publish action run exactly the same code over exactly the same inputs.

   Four decisions live here, each one a place the corpus gives the rule but not the recipe:

   1. WHO IS A CANDIDATE. A window candidate is a print (`desk_brokered` or `venue_print`,
      04 §8.2 ranks 1a/1b) on the series key (instrument · region · data class · tenor
      bucket, 20 §9) observed inside the assessment window. Lower ranks (observed_bilateral,
      venue_quote) are visible on /index/reference and are not series inputs in v0 — a lower
      rank "is used only after the rank above fails its threshold", and below threshold the
      point is flagged anyway. [decision, reported]

   2. WHY A CANDIDATE IS EXCLUDED. Held for review (20 §5 (ii)), not a print (UBO overlap,
      Invariant 10), desk principal (Invariant 10), parties unknown. Every exclusion is a
      `series_point_input` row with its reason and its author (04 §8.4 P18).

   3. WEIGHTS. Volume-weighted (04 §8.2). The volume is the slice's units when the barrier
      view shows them, else 1 [EST]. Weights are stored as shares at numeric(5,4), rounded by
      largest remainder so they sum to exactly 1.0000 — and the published value is computed
      FROM THE STORED SHARES, so a recompute from the trail reproduces it to the last digit
      (05 §5 "recomputation of any historic value must be possible from (methodology_version,
      input snapshot) alone").

   4. ATTRIBUTION SEGMENTS. Pricing / Mix / Composition (04 §8.5) needs segments; the series
      key already fixes instrument, region, class and tenor, so the segment is the reference
      basis (rank). Mix is a shift between ranks, composition a rank entering or leaving.
      [decision, reported] */
import { dec, Decimal, ZERO } from '@/domain/decimal'
import type { ReferenceBasis } from '@/domain/enums'
import { assessPoint, attribution, tenorBucket, type AssessCaps, type Attribution, type Basket, type PrintInput, type SeriesPointDraft } from '@/domain/index'
import { dateOfZ, diffDays, isIsoZ } from '@/domain/lifecycle/time'

/** A Decimal as a plain (never exponent) decimal string at full precision — the machine form
 *  a numeric column and a JSON body take. Not a displayed figure: display is fmt-v0's. */
export function decStr(d: Decimal, places?: number): string {
  // lint-fmt-allow: machine-precision string for SQL/JSON, formatted for no human
  return places === undefined ? d.toFixed() : d.toFixed(places)
}

export const PRINT_BASES: readonly ReferenceBasis[] = ['venue_print', 'desk_brokered']

/** 05 §5 names a trailing-30-day recompute and no assessment window; the window is the same
 *  thirty days until a methodology record says otherwise. [EST] */
export const DEFAULT_WINDOW_DAYS = 30

export type ReferenceRow = {
  id: string
  basis: ReferenceBasis
  rate: string
  observedAt: string
  tenorEnd: string | null
  sellerTenantId: string | null
  buyerTenantId: string | null
  isPrint: boolean
  deskPrincipal: boolean
  heldForReview: boolean
  /** Units from `market.v_slice_for_index` when visible; null otherwise. */
  units: string | null
}

export type ExclusionReason = 'held_for_review' | 'not_a_print' | 'desk_principal' | 'parties_unknown'

export type CandidateDecision = {
  referenceId: string
  included: boolean
  exclusionReason: ExclusionReason | null
  /** numeric(5,4) share as a decimal string, included rows only. */
  weight: string | null
}

export type MethodologyParams = {
  version: string
  caps: AssessCaps
  outlierBand: Decimal
  revisionHours: number
  consultationDays: number
  windowDays: number
}

/** Read the signed params jsonb into the caps `assessPoint` takes. Missing fields fall back
 *  to the corpus defaults (04 §8.3: 5 / 3 / 0.40 / 0.30). */
export function methodologyParams(version: string, params: Record<string, unknown> | null): MethodologyParams {
  const p = params ?? {}
  const t = (p.thresholds ?? {}) as Record<string, unknown>
  const str = (v: unknown, fallback: string) => (v === undefined || v === null ? fallback : String(v))
  const int = (v: unknown, fallback: number) => {
    const d = dec(str(v, String(fallback)))
    return d.isInteger() ? d.toNumber() : fallback
  }
  return {
    version,
    caps: {
      nTx: int(t.n_tx, 5),
      nPairs: int(t.n_pairs, 3),
      pair: dec(str(t.max_pair_share, '0.40')),
      contributor: dec(str(t.max_contributor_share, '0.30')),
    },
    outlierBand: dec(str(p.outlier_band, '0.30')),
    revisionHours: int(p.revision_hours, 48),
    consultationDays: int(p.consultation_days, 60),
    windowDays: int(p.assessment_window_days, DEFAULT_WINDOW_DAYS),
  }
}

/** True when the row belongs to the series' tenor bucket. A print with no tenor end cannot
 *  be placed and is not a candidate for any bucketed series. */
export function inTenorBucket(row: Pick<ReferenceRow, 'observedAt' | 'tenorEnd'>, bucket: string): boolean {
  if (!row.tenorEnd || !isIsoZ(row.tenorEnd) || !isIsoZ(row.observedAt)) return false
  const days = Math.max(0, diffDays(dateOfZ(row.observedAt), dateOfZ(row.tenorEnd)))
  return tenorBucket(days) === bucket
}

export function exclusionOf(row: ReferenceRow): ExclusionReason | null {
  if (row.heldForReview) return 'held_for_review'
  if (row.deskPrincipal) return 'desk_principal'
  if (!row.isPrint) return 'not_a_print'
  if (!row.sellerTenantId || !row.buyerTenantId) return 'parties_unknown'
  return null
}

/** Largest-remainder rounding of volume shares to 4 dp, summing to exactly 1. */
export function shares(volumes: readonly Decimal[]): Decimal[] {
  if (volumes.length === 0) return []
  const total = volumes.reduce((s, v) => s.add(v), ZERO)
  const scale = new Decimal(10000)
  if (total.isZero()) {
    const even = volumes.map(() => ZERO)
    return even
  }
  const exact = volumes.map((v) => v.div(total).mul(scale))
  const floors = exact.map((x) => x.floor())
  let remaining = scale.sub(floors.reduce((s, v) => s.add(v), ZERO)).toNumber()
  const order = exact
    .map((x, i) => ({ i, frac: x.sub(x.floor()) }))
    .sort((a, b) => b.frac.cmp(a.frac) || a.i - b.i)
  const out = [...floors]
  for (const { i } of order) {
    if (remaining <= 0) break
    out[i] = out[i]!.add(1)
    remaining -= 1
  }
  return out.map((x) => x.div(scale))
}

export type Assessment = {
  draft: SeriesPointDraft
  decisions: CandidateDecision[]
  counterparties: number
  basket: Basket
}

/** Decide every candidate, weight the included ones, and run the domain assessment over the
 *  stored shares. */
export function assessWindow(rows: readonly ReferenceRow[], caps: AssessCaps): Assessment {
  const included = rows.filter((r) => exclusionOf(r) === null)
  const w = shares(included.map((r) => (r.units !== null ? dec(r.units).abs() : new Decimal(1))))
  const weightOf = new Map(included.map((r, i) => [r.id, w[i]!]))

  const decisions: CandidateDecision[] = rows.map((r) => {
    const reason = exclusionOf(r)
    return { referenceId: r.id, included: reason === null, exclusionReason: reason, weight: reason === null ? decStr(weightOf.get(r.id)!, 4) : null }
  })
  return fromStoredInputs(rows, decisions, caps)
}

/** The same assessment from rows + the decisions already stored — what the nightly recompute
 *  runs. Identical arithmetic to `assessWindow`, by construction. */
export function fromStoredInputs(rows: readonly ReferenceRow[], decisions: readonly CandidateDecision[], caps: AssessCaps): Assessment {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const prints: PrintInput[] = []
  const parties = new Set<string>()
  for (const d of decisions) {
    const r = byId.get(d.referenceId)
    if (!r) continue
    prints.push({
      sellerId: r.sellerTenantId ?? `unknown-seller:${r.id}`,
      buyerId: r.buyerTenantId ?? `unknown-buyer:${r.id}`,
      price: dec(r.rate),
      units: d.included && d.weight !== null ? dec(d.weight) : ZERO,
      basis: r.basis,
      isPrint: d.included && r.isPrint,
      deskPrincipal: r.deskPrincipal,
      heldForReview: !d.included || r.heldForReview,
      occurredAt: r.observedAt,
    })
    if (d.included) {
      if (r.sellerTenantId) parties.add(r.sellerTenantId)
      if (r.buyerTenantId) parties.add(r.buyerTenantId)
    }
  }
  const draft = assessPoint(prints, caps)
  return { draft, decisions: [...decisions], counterparties: parties.size, basket: basketOf(rows, decisions) }
}

/** Segment = basis. Weight = Σ share; price = share-weighted mean rate inside the segment. */
export function basketOf(rows: readonly ReferenceRow[], decisions: readonly CandidateDecision[]): Basket {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const seg = new Map<string, { w: Decimal; wp: Decimal }>()
  for (const d of decisions) {
    if (!d.included || d.weight === null) continue
    const r = byId.get(d.referenceId)
    if (!r) continue
    const cur = seg.get(r.basis) ?? { w: ZERO, wp: ZERO }
    const w = dec(d.weight)
    seg.set(r.basis, { w: cur.w.add(w), wp: cur.wp.add(w.mul(dec(r.rate))) })
  }
  return [...seg.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([segment, { w, wp }]) => ({ segment, weight: w, price: w.isZero() ? ZERO : wp.div(w) }))
}

export type StoredAttribution = { pricing: string; mix: string; composition: string; previous_as_of: string | null }

export function attributionJson(prev: Basket | null, curr: Basket, previousAsOf: string | null): StoredAttribution {
  const a: Attribution = prev ? attribution(prev, curr) : { pricing: ZERO, mix: ZERO, composition: ZERO }
  return { pricing: decStr(a.pricing), mix: decStr(a.mix), composition: decStr(a.composition), previous_as_of: previousAsOf }
}

/** basis → share, as decimal strings, for `basis_composition` (rank composition %). */
export function compositionJson(draft: SeriesPointDraft): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(draft.basisComposition)) if (v) out[k] = decStr(v, 4)
  return out
}

/** numeric(5,4) for the two share columns. */
export function share4(d: Decimal): string {
  return decStr(d.toDecimalPlaces(4), 4)
}
