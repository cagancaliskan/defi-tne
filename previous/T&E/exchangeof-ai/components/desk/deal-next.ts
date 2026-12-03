/* A deal's next step, read off its record (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.2).

     state                                   sentence (desk.deals.next.*)   the one action
     no baseline document                    generate                       Generate the baseline
     document not countersigned              freeze                         Freeze the baseline (confirm)
     a recovery waits for a second person    confirm                        Confirm the recovery (never its recorder)
     frozen, nothing recovered yet           recover                        Record a recovery
     a fee is due                            invoice                        Issue the invoice (confirm)
     otherwise, while open                   recover                        Record a recovery
     realised / closed as lost               realised / lost                none

   The same table the old deal page decided with (its panels drew the Generate, Freeze, Confirm,
   Record and Issue controls under the same conditions), now one step at a time so the sheet shows
   exactly one sentence and one action, and the Deals table's "Next step" says the same thing. Pure:
   no I/O, no clock. */
import { dec } from '@/domain/decimal'
import type { DealDetail } from '@/lib/queries/desk/deals'

export type DealStep = 'generate' | 'freeze' | 'confirm' | 'recover' | 'invoice' | 'realised' | 'lost'

export type DealNextFacts = Pick<DealDetail, 'stage' | 'baselineGuard' | 'baselineDocumentId' | 'baselineSignedAt' | 'recoveryEvents' | 'feeDue'>

export function dealStep(d: DealNextFacts): DealStep {
  if (d.stage === 'realised') return 'realised'
  if (d.stage === 'closed_lost') return 'lost'
  if (!d.baselineGuard.passed) return d.baselineDocumentId && !d.baselineSignedAt ? 'freeze' : 'generate'
  if (d.recoveryEvents.some((r) => !r.confirmed)) return 'confirm'
  if (d.recoveryEvents.length > 0 && d.feeDue !== null && dec(d.feeDue).gt(0)) return 'invoice'
  return 'recover'
}

/** The recovery a reader may confirm now: the first unconfirmed one somebody else recorded. */
export function confirmableRecovery(d: Pick<DealDetail, 'recoveryEvents'>, userId: string): DealDetail['recoveryEvents'][number] | null {
  return d.recoveryEvents.find((r) => !r.confirmed && r.recordedBy !== userId) ?? null
}
