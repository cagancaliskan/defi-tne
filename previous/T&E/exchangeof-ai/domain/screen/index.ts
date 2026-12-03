/* screen — the price-floor circuit breaker. ADR-02 (plan `docs/adr/0003-panel-decisions.md`
   #2); exact bands and arithmetic at corpus 08 §2.4; `docs/design/panel/integrity.md` §3.7.

   A listing priced too far below its comparator is presumptively stolen inventory —
   rejected at entry, not queued, not reviewed, not overridable by a salesperson (08 §2.4).
   The comparator has TWO shapes, and ADR-02 draws a hard line between them:

     'list_rate_equivalent' — no unflagged index series exists yet for this
       (instrument, region, data class, tenor bucket). Only the 60%-below-list
       stolen-inventory floor (20 §5 "two limits") and the own-rate limb apply; the
       08 §2.4 amber/green bands do NOT — applying index-shaped bands to list would
       reject legitimate deeply-below-list prepaid inventory that is completely
       ordinary in this market (a real seller's own cost basis is already ~0.30× list —
       08 §2.4's own arithmetic on why list can never be the index baseline).

     'index' — an unflagged series exists. The full 08 §2.4 bands apply: green ≥0.65 I,
       amber 0.45–0.65 I (held), red <0.45 I.

   Both comparator kinds always carry the second red limb: `P < 0.45 × the seller's own
   attested commitment rate` — possible only because §2.2's attestation gives T&E the
   seller's actual rate, and it is what makes "a seller offering below its own attested
   cost basis is lying about one or the other" a testable rule (08 §2.4). */
import { Decimal, dec, type DecimalLike } from '@/domain/decimal'
import type { ComparatorKind, ScreenBand } from '@/domain/enums'

export interface ScreenComparator {
  kind: ComparatorKind
  /** list_rate_equivalent per unit, or the unflagged index level I for the same
   *  (instrument, region, data class, tenor bucket) series. */
  value: DecimalLike
  /** `price_point.id` (list) or the series key (index) the comparator was read from. */
  ref: string
  observedAt: string
  /** The list-rate-equivalent was derived across grades (20 §5) — a blended number
   *  never travels without its mix; carried through onto `screenBasis`. */
  derived?: boolean
}

export interface ScreenBasis {
  comparatorKind: ComparatorKind
  comparatorValue: Decimal
  comparatorRef: string
  observedAt: string
  derived: boolean
  ratio: Decimal
  ratioRedThreshold: Decimal
  ratioAmberThreshold: Decimal | null
  ownRateFactor: Decimal
  sellerAttestedRate: Decimal
  ratioLimbTriggered: boolean
  ownRateLimbTriggered: boolean
}

export interface ScreenResult {
  band: ScreenBand
  ratio: Decimal
  reasonCode?: string
  /** Always populated — a rejection or hold is never shown without the number and
   *  comparator that produced it (ADR-02: `screen_basis jsonb stored on every
   *  rejection and hold`). */
  screenBasis: ScreenBasis
  // amber (index comparator only) hold terms — 08 §2.4.
  requiresDistressAttestation?: boolean
  reviewDueHours?: number
  collateralNote?: string
  amberCapShare?: Decimal
}

const RATIO_RED_LIST = new Decimal('0.40') // 20 §5: >60% below list ⇒ stolen inventory
const RATIO_RED_INDEX = new Decimal('0.45') // 08 §2.4
const RATIO_AMBER_INDEX = new Decimal('0.65') // 08 §2.4
const OWN_RATE_RED_FACTOR = new Decimal('0.45') // 08 §2.4 second red limb, both kinds
const AMBER_CAP_SHARE = new Decimal('0.20') // 08 §2.4: seller capped at 20% of trailing-90d attested notional in this band
const AMBER_REVIEW_DUE_HOURS = 4 // 08 §2.4
const AMBER_COLLATERAL_NOTE = '10% → 25%' // 08 §2.4

export function screen(pAllIn: DecimalLike, comparator: ScreenComparator, sellerAttestedRate: DecimalLike): ScreenResult {
  const P = dec(pAllIn)
  const comparatorValue = dec(comparator.value)
  const attested = dec(sellerAttestedRate)
  const ratio = P.div(comparatorValue)
  const ownRateLimbTriggered = P.lt(attested.times(OWN_RATE_RED_FACTOR))

  let band: ScreenBand
  let ratioLimbTriggered: boolean
  let ratioAmberThreshold: Decimal | null

  if (comparator.kind === 'list_rate_equivalent') {
    ratioAmberThreshold = null
    ratioLimbTriggered = ratio.lt(RATIO_RED_LIST)
    band = ratioLimbTriggered || ownRateLimbTriggered ? 'red' : 'green'
  } else {
    ratioAmberThreshold = RATIO_AMBER_INDEX
    ratioLimbTriggered = ratio.lt(RATIO_RED_INDEX)
    if (ratioLimbTriggered || ownRateLimbTriggered) band = 'red'
    else if (ratio.lt(RATIO_AMBER_INDEX)) band = 'amber'
    else band = 'green'
  }

  const screenBasis: ScreenBasis = {
    comparatorKind: comparator.kind,
    comparatorValue,
    comparatorRef: comparator.ref,
    observedAt: comparator.observedAt,
    derived: comparator.derived ?? false,
    ratio,
    ratioRedThreshold: comparator.kind === 'list_rate_equivalent' ? RATIO_RED_LIST : RATIO_RED_INDEX,
    ratioAmberThreshold,
    ownRateFactor: OWN_RATE_RED_FACTOR,
    sellerAttestedRate: attested,
    ratioLimbTriggered,
    ownRateLimbTriggered,
  }

  const result: ScreenResult = { band, ratio, screenBasis }

  if (band === 'red') {
    result.reasonCode =
      ratioLimbTriggered && ownRateLimbTriggered
        ? 'ratio_and_own_rate_floor'
        : ratioLimbTriggered
          ? comparator.kind === 'list_rate_equivalent'
            ? 'stolen_inventory_floor_list'
            : 'index_floor'
          : 'below_own_attested_rate'
  } else if (band === 'amber') {
    result.reasonCode = 'distressed_hold'
    result.requiresDistressAttestation = true
    result.reviewDueHours = AMBER_REVIEW_DUE_HOURS
    result.collateralNote = AMBER_COLLATERAL_NOTE
    result.amberCapShare = AMBER_CAP_SHARE
  }

  return result
}

export interface RedScreenEvent {
  at: Date
}

export interface RedCounterResult {
  in30d: number
  action: 'reaudit' | 'suspend' | null
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000
const REAUDIT_THRESHOLD = 3
const SUSPEND_THRESHOLD = 5

/** 08 §2.4: 3 red attempts in 30 days → provenance re-audit; 5 → suspension. */
export function redCounter(events: readonly RedScreenEvent[], now: Date): RedCounterResult {
  const cutoff = now.getTime() - THIRTY_DAYS_MS
  const in30d = events.filter((e) => e.at.getTime() >= cutoff && e.at.getTime() <= now.getTime()).length
  const action = in30d >= SUSPEND_THRESHOLD ? 'suspend' : in30d >= REAUDIT_THRESHOLD ? 'reaudit' : null
  return { in30d, action }
}
