/* What a sheet says once its decision is recorded (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md
   §3.3). The form puts `done=<outcome>` on the sheet's address (components/compliance/sheet-done.tsx);
   the sheet reads it before it reads the record — a decided record has usually left the open list —
   and draws one status line with the next row one link away (<Decided>).

   A CLOSED LIST. `done` is read from the URL, so only these words are ever printed: each outcome is
   the notice the queue pages already said in place ("Released. Labelled distressed."), or, for a
   two-person check, "Applied. Recorded at 14:02 UTC." (`common.staff.decided`). Anything else is not
   an outcome and the sheet opens as usual. */

/** outcome → the message key of its status line (a full path). */
export const DONE_NOTICE: Readonly<Record<string, string>> = {
  approved: 'compliance.waitlist.approvedNotice',
  declined: 'compliance.waitlist.declinedNotice',
  kyb_approved: 'compliance.kyb.approvedNotice',
  kyb_deferred: 'compliance.kyb.deferredNotice',
  kyb_rejected: 'compliance.kyb.rejectedNotice',
  disposed: 'compliance.sanctions.disposedNotice',
  disposed_halted: 'compliance.sanctions.disposedHalted',
  cleared: 'compliance.provenance.clearedNotice',
  provenance_rejected: 'compliance.provenance.rejectedNotice',
  released: 'compliance.holds.releasedNotice',
  hold_rejected: 'compliance.holds.rejectedNotice',
  triaged: 'compliance.tm.triagedNotice',
  upheld: 'compliance.appeals.upheldNotice',
  overturned: 'compliance.appeals.overturnedNotice',
  lift_requested: 'compliance.ladder.requestedNotice',
  stepped: 'compliance.ladder.steppedNotice',
  requested: 'compliance.halts.requestedNotice',
  // Round 4 · Part 3 (lane L3a; F7): the first half of a two-person "refund now".
  refund_requested: 'compliance.refund.requestedNotice',
  // Round 4 · Part 3 (the SEAMS lane, item 8; F8 pending): a dispute recorded as the processor closed it.
  dispute_won: 'compliance.dispute.settledWon',
  dispute_lost: 'compliance.dispute.settledLost',
  confirmed: 'compliance.terms.confirmed',
  terms_returned: 'compliance.terms.returned',
}

/** The two-person outcomes, said as "{outcome}. Recorded at {time}." (`common.staff.decided`). */
export const DONE_FOUR_EYES: Readonly<Record<string, string>> = {
  applied: 'common.staff.fourEyes.applied',
  returned: 'common.staff.fourEyes.returned',
}

/** True for an outcome this sheet can say. */
export function isDone(outcome: string | null): outcome is string {
  return outcome !== null && (Object.hasOwn(DONE_NOTICE, outcome) || Object.hasOwn(DONE_FOUR_EYES, outcome))
}
