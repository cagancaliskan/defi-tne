/* P5-H's action register (COMMON.md §9 / WAVE2-COMMON.md): every Server Action in
   `lib/actions/compliance/**`, the permission it asserts, and the `audit_event.action` it
   writes. Mirrors `lib/actions/desk/registry.ts` (P5-B)'s shape. The three waitlist
   decision actions (approve/decline/verify domain) are P2's own
   (`lib/actions/auth/waitlist.ts`, already carrying `compliance.waitlist.approve`) — reused
   from `/compliance/waitlist`, not re-registered here. */
import type { ActionSpec } from '@/lib/actions/auth/registry'

export const COMPLIANCE_ACTIONS: readonly ActionSpec[] = [
  // guarded()'s own wrapper writes this action on every call (kyb.ts: `guarded({ action:
  // 'compliance.kyb.decide', ... })`); the handler's inner audit() additionally writes
  // compliance.kyb.approve/reject/defer per branch — both already in the catalogue
  // (domain/audit/actions.ts AUDIT_ACTIONS_AREA.compliance) — but a registry row names one
  // action, so this names the one every invocation writes regardless of branch.
  { name: 'compliance/kyb.decideKybAction', permission: 'compliance.kyb.decide', auditAction: 'compliance.kyb.decide' },

  { name: 'compliance/sanctions.disposeScreenAction', permission: 'compliance.sanctions.review', auditAction: 'compliance.sanctions.dispose' },

  { name: 'compliance/provenance.decideProvenanceAction', permission: 'compliance.provenance.decide', auditAction: 'compliance.provenance.decide' },

  // SECURITY-R1 SEC-052: a refusal only (`attestation_from_seller`) — the seller signs the
  // statement in the wizard. The row and the export go together once W1-L6 removes the form
  // from components/compliance/holds-decision.tsx.
  { name: 'compliance/holds.recordDistressAttestationAction', permission: 'compliance.hold.release', auditAction: 'compliance.holds.distress_attestation_recorded' },
  { name: 'compliance/holds.decideHoldAction', permission: 'compliance.hold.release', auditAction: 'compliance.holds.decided' },

  { name: 'compliance/tm.triageTmAlertAction', permission: 'compliance.tm.tune', auditAction: 'compliance.tm.triaged' },
  { name: 'compliance/tm.tuneTmRuleAction', permission: 'compliance.tm.tune', auditAction: 'compliance.tm.rule_tuned' },

  { name: 'compliance/ladder.stepLadderAction', permission: 'compliance.ladder.step', auditAction: 'compliance.ladder.step_applied' },
  { name: 'compliance/ladder.requestLadderLiftAction', permission: 'compliance.ladder.lift', auditAction: 'compliance.four_eyes.requested' },
  // W5-S (w5-staff-lists.md §11.2): one press approves and lifts; Return… closes the request (0912).
  { name: 'compliance/ladder.approveAndApplyLadderLiftAction', permission: 'compliance.ladder.lift', auditAction: 'compliance.ladder.lifted' },
  { name: 'compliance/ladder.returnLadderLiftAction', permission: 'compliance.ladder.lift', auditAction: 'compliance.four_eyes.returned' },

  { name: 'compliance/appeals.fileAppealAction', permission: 'compliance.appeal.decide', auditAction: 'compliance.appeals.filed' },
  { name: 'compliance/appeals.decideAppealAction', permission: 'compliance.appeal.decide', auditAction: 'compliance.appeals.decided' },
  // The appeal's own request for the `lift_suspension` four-eyes verdict (appeals.ts) — same kind,
  // same audit action as /compliance/ladder's own request above. The separate approve/apply rows
  // of the three two-person checks are deleted (debt register #63, Round 4 · Part 2).
  { name: 'compliance/appeals.requestAppealLiftAction', permission: 'compliance.ladder.lift', auditAction: 'compliance.four_eyes.requested' },
  // W5-S: the appeal's lift as one press, and its Return… (0912).
  { name: 'compliance/appeals.approveAndApplyAppealLiftAction', permission: 'compliance.ladder.lift', auditAction: 'compliance.ladder.lifted' },
  { name: 'compliance/appeals.returnAppealLiftAction', permission: 'compliance.ladder.lift', auditAction: 'compliance.four_eyes.returned' },

  // One step (Wave 0, 24 Sep 2026): the owner requests on /settings/payout
  // (register/payout.requestPayoutChangeAction); compliance approves and applies at once.
  { name: 'compliance/payouts.approveAndApplyPayoutChangeAction', permission: 'compliance.payout_destination.approve', auditAction: 'compliance.payouts.destination_changed' },
  // W5-S: compliance returns an owner's change with a reason (0912); the account does not move.
  { name: 'compliance/payouts.returnPayoutChangeAction', permission: 'compliance.payout_destination.approve', auditAction: 'compliance.four_eyes.returned' },

  // haltAction's actual gate is scope-dependent (halts.ts HALT_PERMISSION, asserted inside
  // the handler itself — guarded() is called with permission: null there because no single
  // static verb covers every scope). The perimeter sweep's null-permission allowlist is auth-
  // fragment-only, so a bare `null` row here can't stand; these seven rows are the exact
  // scope → permission map from HALT_PERMISSION, so the registry still names every real gate
  // this one action can require, truthfully, without a static permission that would either
  // over- or under-state who may call it.
  { name: 'compliance/halts.haltAction', permission: 'halt.seller', auditAction: 'compliance.halts.halted' },
  { name: 'compliance/halts.haltAction', permission: 'halt.settlement_run', auditAction: 'compliance.halts.halted' },
  { name: 'compliance/halts.haltAction', permission: 'halt.index_publication', auditAction: 'compliance.halts.halted' },
  { name: 'compliance/halts.haltAction', permission: 'halt.provider_listings', auditAction: 'compliance.halts.halted' },
  { name: 'compliance/halts.haltAction', permission: 'halt.instrument_listings', auditAction: 'compliance.halts.halted' },
  { name: 'compliance/halts.haltAction', permission: 'halt.secret_reads', auditAction: 'compliance.halts.halted' },
  { name: 'compliance/halts.haltAction', permission: 'halt.all', auditAction: 'compliance.halts.halted' },
  { name: 'compliance/halts.requestHaltRestoreAction', permission: 'halt.restore', auditAction: 'compliance.four_eyes.requested' },
  // W5-S: one press approves and restores; Return… closes the request (0912).
  { name: 'compliance/halts.approveAndApplyHaltRestoreAction', permission: 'halt.restore', auditAction: 'compliance.halts.restored' },
  { name: 'compliance/halts.returnHaltRestoreAction', permission: 'halt.restore', auditAction: 'compliance.four_eyes.returned' },
  // Round 4 · Part 3 (lane L3a, migration 0614; founder F7): the two-person refund of a day-28 collection a halt
  // covers — requested and approved under the verb that approves money the venue pays. One press writes the refund
  // intent with the approval and asks the processor after the commit (refund-now.ts).
  { name: 'compliance/refund-now.requestRefundNowAction', permission: 'compliance.payout.approve', auditAction: 'compliance.four_eyes.requested' },
  { name: 'compliance/refund-now.approveAndApplyRefundNowAction', permission: 'compliance.payout.approve', auditAction: 'compliance.refund.now' },
  { name: 'compliance/refund-now.returnRefundNowAction', permission: 'compliance.payout.approve', auditAction: 'compliance.four_eyes.returned' },
  // Round 4 · Part 3 (the SEAMS lane, item 8; founder F8 pending): "Dispute settled: won | lost" — the manual close of a
  // processor dispute, by a seat that approves money the venue pays, after a fresh step-up (dispute.ts).
  { name: 'compliance/dispute.settleDisputeAction', permission: 'compliance.payout.approve', auditAction: 'compliance.dispute.settled' },
  // W2-L6 (DECISIONS-SPEC D8): a compliance seat confirms a customer's commitment terms against its
  // Order Form, or returns them with one reason — the terms check a customer asked for.
  { name: 'compliance/terms-check.confirmTermsAction', permission: 'register.commitment.verify_assisted', auditAction: 'register.terms_check.confirm' },
  { name: 'compliance/terms-check.returnTermsAction', permission: 'register.commitment.verify_assisted', auditAction: 'register.terms_check.return' },
]
