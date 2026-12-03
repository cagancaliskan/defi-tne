/* The index area's action register: every Server Action in lib/actions/index, the permission
   it asserts and the `audit_event.action` it writes (COMMON.md §9). P6's perimeter sweep reads
   it. `index.override` is the four-eyes verb (08 §6): the request and the approval are two
   actions held by two different people. */
import type { Permission } from '@/lib/auth/roles'

export type ActionSpec = { name: string; permission: Permission; auditAction: string }

export const INDEX_ACTIONS: readonly ActionSpec[] = [
  { name: 'index/intake.acceptIntakeAction', permission: 'index.intake.accept', auditAction: 'index.intake.accept' },
  { name: 'index/intake.rejectIntakeAction', permission: 'index.intake.accept', auditAction: 'index.intake.reject' },
  { name: 'index/reference.holdReferenceAction', permission: 'index.reference.hold', auditAction: 'index.point.hold' },
  { name: 'index/series.computeWindowAction', permission: 'index.point.publish', auditAction: 'index.point.assess' },
  { name: 'index/series.publishPointAction', permission: 'index.point.publish', auditAction: 'index.point.publish' },
  // Round 4 · Part 2 (#65): compute + record + publish in one transaction, checked against the
  // hash of the preview the reader saw (`preview_changed`); writes index.point.assess and
  // index.point.publish. The series page's one act; the two above stay for their callers.
  { name: 'index/series.publishTodayAction', permission: 'index.point.publish', auditAction: 'index.point.publish' },
  // Round 3 · Stage 6 (Part 4d): the index administrator opens a new series.
  { name: 'index/series.createSeriesAction', permission: 'index.series.create', auditAction: 'index.series.create' },
  { name: 'index/series.suspendSeriesAction', permission: 'index.series.suspend', auditAction: 'index.point.suspend' },
  { name: 'index/series.requestRestoreAction', permission: 'index.override', auditAction: 'index.series.restore_request' },
  { name: 'index/series.approveRestoreAction', permission: 'index.override', auditAction: 'index.series.restore' },
  // W5-S (w5-staff-lists.md §11.2): a second member returns a restore request (0912).
  { name: 'index/series.returnRestoreAction', permission: 'index.override', auditAction: 'index.series.restore_returned' },
  { name: 'index/publication.revisePointAction', permission: 'index.point.revise', auditAction: 'index.point.revise' },
  { name: 'index/methodology.proposeMethodologyAction', permission: 'index.methodology.propose', auditAction: 'methodology.propose' },
  { name: 'index/oversight.decideOversightAction', permission: 'index.oversight.decide', auditAction: 'index.oversight.decide' },
  { name: 'index/governance.writeEntityAction', permission: 'index.entity.write', auditAction: 'index.entity.write' },
  { name: 'index/governance.recordAttestationAction', permission: 'index.contributor.write', auditAction: 'index.contributor.attest' },
  { name: 'index/governance.addCoiAction', permission: 'index.coi.write', auditAction: 'index.coi.add' },
  { name: 'index/governance.recordBarrierTestAction', permission: 'index.coi.write', auditAction: 'index.barrier_test.record' },
  { name: 'index/governance.grantLicenceAction', permission: 'index.licence.write', auditAction: 'index.licence.write' },
  { name: 'index/governance.publishCessationPolicyAction', permission: 'index.cessation.decide', auditAction: 'index.cessation.publish' },
  { name: 'index/governance.setCessationFallbackAction', permission: 'index.cessation.decide', auditAction: 'index.cessation.fallback' },
]

/** Audit actions this area writes that are not yet in domain/audit/actions.ts
 *  AUDIT_ACTIONS_FIXED (requested from P3e in the P5-F report). */
export const INDEX_AUDIT_ACTIONS_REQUESTED = [
  'index.intake.accept', 'index.intake.reject', 'index.reference.insert', 'index.reference.hold', 'index.reference.release',
  'index.series.restore_request', 'index.series.restore', 'index.oversight.decide', 'index.entity.write',
  'index.contributor.attest', 'index.coi.add', 'index.barrier_test.record', 'index.licence.write',
  'index.cessation.publish', 'index.cessation.fallback', 'index.job.run', 'index.recompute.divergence',
  'index.series.restore_returned', 'index.series.create',
] as const
