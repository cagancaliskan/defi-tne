/* P5-A's action register: every Server Action in the Register area, the permission it
   asserts and the `audit_event.action` it writes (COMMON.md §9). P6's perimeter sweep reads
   the generated `lib/actions/registry.ts` and checks each module against a row here. */
import type { Permission } from '@/lib/auth/roles'

export type ActionSpec = { name: string; permission: Permission | null; auditAction: string }

export const REGISTER_ACTIONS: readonly ActionSpec[] = [
  { name: 'register/sources.connectSourceAction', permission: 'register.source.connect', auditAction: 'register.source.connect' },
  { name: 'register/sources.revokeSourceAction', permission: 'register.source.revoke', auditAction: 'register.source.revoke' },
  // The LOAD step only since Round 4 · Part 2 (#56): the file itself posts to the route handler
  // `POST /[locale]/register/usage-csv` (csv-handler.ts), which writes `register.csv.validate`.
  { name: 'register/csv.csvAction', permission: 'register.source.connect', auditAction: 'register.csv.load' },
  { name: 'register/commitments.saveCommitmentAction', permission: 'register.commitment.write', auditAction: 'register.commitment.save' },
  { name: 'register/commitments.verifyCommitmentAction', permission: 'register.commitment.verify', auditAction: 'register.commitment.verify' },
  { name: 'register/lease.reviewLeaseAction', permission: 'register.lease.review', auditAction: 'register.lease.review' },
  { name: 'register/attribution.saveWorkloadAction', permission: 'register.commitment.write', auditAction: 'register.attribution.workload' },
  { name: 'register/attribution.saveRuleAction', permission: 'register.commitment.write', auditAction: 'register.attribution.rule' },
  { name: 'register/attribution.toggleRuleAction', permission: 'register.commitment.write', auditAction: 'register.attribution.toggle' },
  { name: 'register/alerts.acknowledgeAlertAction', permission: 'register.alert.prefs', auditAction: 'register.alert.acknowledge' },
  // Round 4 · Part 2 (#84): optionally FOR one live department (`departmentId`, params.departmentId).
  { name: 'register/reports.generateReportAction', permission: 'register.report.generate', auditAction: 'register.report.generate' },
  { name: 'register/reports.revokeReportAction', permission: 'register.report.revoke', auditAction: 'register.report.revoke' },
  { name: 'register/payout.requestPayoutChangeAction', permission: 'settings.payout.write', auditAction: 'settings.payout.change_requested' },
  // W2-L6 (DECISIONS-SPEC D8): the customer asks Exchange of AI to check a commitment's terms, or withdraws the request.
  { name: 'register/terms-check.requestTermsCheckAction', permission: 'register.commitment.write', auditAction: 'register.terms_check.request' },
  { name: 'register/terms-check.withdrawTermsCheckAction', permission: 'register.commitment.write', auditAction: 'register.terms_check.withdraw' },
  // B1-S N-2 (SECURITY-R2 L3): one term per screen, against the version the screen read.
  { name: 'register/commitments.saveCommitmentTermAction', permission: 'register.commitment.write', auditAction: 'register.commitment.save' },
  // B1-S N-7: "Email me weekly" — the person's own switch; a read seat may hold it.
  { name: 'register/digest.setDigestPreferenceAction', permission: 'register.read', auditAction: 'register.digest.subscribe' },
  // Round 3 · Stage 3 (0208): the department a commitment is filed under — a label, never a term.
  { name: 'register/department.setCommitmentDepartmentAction', permission: 'register.commitment.write', auditAction: 'register.commitment.department' },
]

/** Audit action names this area writes that are not Server Actions (the job, the seed). */
export const REGISTER_AUDIT_ACTIONS = [
  'register.source.connect', 'register.source.revoke', 'register.csv.validate', 'register.csv.load',
  'register.commitment.save', 'register.commitment.verify', 'register.lease.review', 'register.attribution.workload',
  'register.attribution.rule', 'register.attribution.toggle', 'register.alert.acknowledge', 'register.report.generate',
  'register.report.revoke', 'register.forecast.recompute', 'register.connector.run', 'settings.payout.change_requested',
  'register.terms_check.request', 'register.terms_check.withdraw',
  'register.digest.subscribe', 'register.digest.unsubscribe',
  'register.commitment.department',
] as const
