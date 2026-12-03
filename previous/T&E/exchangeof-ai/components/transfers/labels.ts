/* Shared helpers for the Transfers widgets: the refusal sentence for a reason code and the
   unit a per-unit price is shown in. Enum codes are never translated (CLAUDE.md rule 10) —
   only the gloss beside them is. A chip's group comes from the per-domain helpers in
   components/figure/state-groups.ts (sliceTone, consentRequestTone, settlementTone,
   reconTone): one mixed table gave `consented` one answer for a slice and a consent request. */
import type { Unit } from '@/lib/fmt/fmt-v0'

/** The `{tier}` placeholder the two KYB reason sentences take — an enum code, not a number. */
export function reasonValues(code: string): Record<string, string> {
  if (code === 'kyb_failed') return { tier: 'T2' }
  if (code === 'buyer_tier_required') return { tier: 'T1' }
  return {}
}

/** A per-unit price's display unit. PTU/GSU months and GPU-hours have their own units in
 *  fmt-v0; everything else is shown as `per_unit` with the listing's unit beside it. */
export function perUnit(unit: string, currency: string): Unit {
  if (currency !== 'USD') return 'per_unit'
  if (unit === 'PTU-month') return '$/PTU-mo'
  if (unit === 'GSU-month') return '$/GSU-mo'
  if (unit === 'GPU-hour') return '$/GPU-hr'
  return 'per_unit'
}
