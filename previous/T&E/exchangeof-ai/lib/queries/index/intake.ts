/* The index intake hold's vocabulary (Round 3 · Stage 4, plan 3b; migration 1004).

   `index.market_reference.hold_reason` is free text: an administrator's own hold carries the
   reason they typed (lib/actions/index/reference.ts), a release reads 'released: …'. The holds the
   INTAKE takes on its own are two codes, and a row held for both carries them comma-joined in
   this order — the database writes the same strings (1004 §2, §3):

     commitment_unverified   the offer was made on a commitment only the automatic committed-rate
                             check stood behind (`market.listing.commitment_check = 'auto'`, 0402)
                             and nobody has verified it yet. Taken at the print by the 1004 trigger;
                             lifted by `index.release_commitment_holds()` (the `listing_advance`
                             job) once a person verifies the commitment.
     outlier_band            20 §5 (ii): the price is outside the methodology band of the last
                             unflagged published point (lib/actions/index/intake.ts).

   Each code has a sentence in both locales at `index.reference.heldBecause.<code>`, for the
   index pages that list held rows. Pure: no database, safe to import from a page. */

export const INTAKE_HOLD_REASONS = ['commitment_unverified', 'outlier_band'] as const
export type IntakeHoldReason = (typeof INTAKE_HOLD_REASONS)[number]

function isIntakeHoldReason(v: string): v is IntakeHoldReason {
  return (INTAKE_HOLD_REASONS as readonly string[]).includes(v)
}

/** The intake codes a `hold_reason` carries, in canonical order; [] for an administrator's free
 *  text, a release, or null. Only a reason made of intake codes alone is read as codes. */
export function holdReasonsOf(reason: string | null | undefined): IntakeHoldReason[] {
  if (!reason) return []
  const parts = reason.split(',').map((p) => p.trim())
  if (!parts.every(isIntakeHoldReason)) return []
  return INTAKE_HOLD_REASONS.filter((c) => parts.includes(c))
}

/** The `hold_reason` a row gets when the intake adds `add` to its hold. A row already held for
 *  intake codes keeps them beside the new one; a row not held starts from `add` alone. */
export function withHoldReason(current: { held: boolean; reason: string | null | undefined }, add: IntakeHoldReason): string {
  const codes = new Set<IntakeHoldReason>(current.held ? holdReasonsOf(current.reason) : [])
  codes.add(add)
  return INTAKE_HOLD_REASONS.filter((c) => codes.has(c)).join(',')
}

/** The message key of each intake code a reason carries (`index` namespace). */
export function holdReasonKeys(reason: string | null | undefined): `reference.heldBecause.${IntakeHoldReason}`[] {
  return holdReasonsOf(reason).map((c) => `reference.heldBecause.${c}` as const)
}
