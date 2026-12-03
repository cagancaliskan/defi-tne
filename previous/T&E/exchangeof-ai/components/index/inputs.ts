/* Index › Inputs, as data (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.16): the three states a
   transfer in is read in, and the two a reference point is — each with its chip's words and tone.
   Shared by the Inputs table and the intake sheet, so the list and the record never disagree. */
import type { ChipTone } from '@/components/figure/state-chip'
import type { IntakeRow } from '@/lib/queries/index/read'
import { packPending } from '@/lib/queries/staff/index-today'

export type IntakeState = 'waiting' | 'accepted' | 'rejected'

/** The chip per state: `index.inputs.state.*`. Waiting is work for this area: the "needs you" group. */
export const INTAKE_STATE: Record<IntakeState, { gloss: string; tone: ChipTone }> = {
  waiting: { gloss: 'inputs.state.waiting', tone: 'action' },
  accepted: { gloss: 'inputs.state.accepted', tone: 'done' },
  rejected: { gloss: 'inputs.state.rejected', tone: 'refused' },
}

/** Waiting is the pack Today counts (`packPending`); a printed pack is accepted; the rest were
 *  returned against their current hash. */
export function intakeState(r: IntakeRow): IntakeState {
  if (packPending(r)) return 'waiting'
  return r.referenceId ? 'accepted' : 'rejected'
}

export const REFERENCE_STATE: Record<'inSet' | 'held', { code: string; gloss: string; tone: ChipTone }> = {
  inSet: { code: 'in_set', gloss: 'inputs.state.inSet', tone: 'neutral' },
  held: { code: 'held_for_review', gloss: 'inputs.state.held', tone: 'progress' },
}
