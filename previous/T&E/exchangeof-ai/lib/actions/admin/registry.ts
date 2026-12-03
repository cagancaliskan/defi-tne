/* P5-I's action register (COMMON.md §9 / WAVE2-COMMON.md): every Server Action in
   `lib/actions/admin/**`, the permission it asserts and the `audit_event.action` it
   writes. Mirrors `lib/actions/auth/registry.ts` (P2)'s shape. Impersonation is P2's own
   action, reused directly on /admin/users — its spec already lives in
   `lib/actions/auth/registry.ts`'s `AUTH_ACTIONS`, not duplicated here. */
import type { ActionSpec } from '@/lib/actions/auth/registry'

export const ADMIN_ACTIONS: readonly ActionSpec[] = [
  { name: 'admin/orgs.suspendOrgAction', permission: 'admin.orgs', auditAction: 'admin.orgs.suspend' },
  { name: 'admin/orgs.restoreOrgAction', permission: 'admin.orgs', auditAction: 'admin.orgs.restore' },
  // Round 3 · Stage 6 (Part 4d): Create organisation — a provider, a regulator, the index administrator.
  { name: 'admin/orgs.createOrgAction', permission: 'admin.orgs', auditAction: 'admin.orgs.create' },

  { name: 'admin/users.setUserStatusAction', permission: 'admin.users', auditAction: 'admin.users.set_status' },
  // SECURITY-R1 SEC-011: the two-step reset for the seats no owner can reset (step-up, required row).
  { name: 'admin/users.resetTwoStepAction', permission: 'admin.users', auditAction: 'auth.mfa.reset' },
  // SECURITY-R1 SEC-037: erasing a person's identity (step-up, required row; the chain stays valid).
  { name: 'admin/erasure.anonymiseUserAction', permission: 'admin.users', auditAction: 'admin.users.anonymise' },
  // LP-3 (founder answer Q-F2): one masked email shown in full, with a reason (required row first).
  { name: 'admin/users.revealEmailAction', permission: 'admin.users', auditAction: 'admin.users.reveal_email' },

  { name: 'admin/instruments.changeInstrumentModeAction', permission: 'admin.instruments', auditAction: 'admin.instruments.mode_changed' },
  // Round 3 · Stage 6 (Part 4d): Add instrument rule — the first row of a new rule, market_form assignment.
  { name: 'admin/instruments.addInstrumentRuleAction', permission: 'admin.instruments', auditAction: 'admin.instruments.rule_added' },

  { name: 'admin/flags.setFlagAction', permission: 'admin.flags', auditAction: 'admin.flags.set' },

  { name: 'admin/clock.advanceClockAction', permission: 'admin.clock', auditAction: 'admin.clock.advance' },
  { name: 'admin/clock.resetClockAction', permission: 'admin.clock', auditAction: 'admin.clock.reset' },
  { name: 'admin/clock.setClockAction', permission: 'admin.clock', auditAction: 'admin.clock.set' },

  { name: 'admin/jobs.runJobNowAction', permission: 'admin.jobs', auditAction: 'admin.jobs.run_now' },
  // Round 3 Part 4a: Test tools › "Run every job now" — every registered kind (step-up).
  { name: 'admin/jobs.runAllJobsAction', permission: 'admin.jobs', auditAction: 'admin.jobs.run_all' },
]
