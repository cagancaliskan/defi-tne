/* The Settings action register (COMMON.md §9; Round 3 · Stage 3): every Server Action under
   lib/actions/settings, the permission verb it asserts and the `audit_event.action` it writes.
   P6's perimeter sweep (tests/perimeter/action-registry.test.ts) walks this against the generated
   `lib/actions/registry.ts`. The departments are People's: the verb is the one that manages the
   people (`settings.members.write`, owner and admin), and 0107's triggers hold the same list. */
import type { Permission } from '@/lib/auth/roles'

export type ActionSpec = {
  name: string
  permission: Permission
  auditAction: string
}

export const SETTINGS_ACTIONS: readonly ActionSpec[] = [
  { name: 'settings/departments.createDepartmentAction', permission: 'settings.members.write', auditAction: 'settings.department.create' },
  { name: 'settings/departments.renameDepartmentAction', permission: 'settings.members.write', auditAction: 'settings.department.rename' },
  { name: 'settings/departments.archiveDepartmentAction', permission: 'settings.members.write', auditAction: 'settings.department.archive' },
  { name: 'settings/departments.setMemberDepartmentAction', permission: 'settings.members.write', auditAction: 'settings.department.assign' },
  // Round 4 · Part 3 (lane L9, 0114): Settings › Company › Invoice details — who keeps the record keeps what invoices say.
  { name: 'settings/tax-identity.saveTaxIdentityAction', permission: 'settings.org.write', auditAction: 'settings.tax_identity.save' },
  // Round 4 · Part 3 (the SEAMS lane, item 9; CONNECT LIST row 9): Settings › Connections › Slack notifications — the
  // organisation's incoming-webhook URL into the secret store, and a queued test message.
  { name: 'settings/slack.saveSlackWebhookAction', permission: 'settings.org.write', auditAction: 'settings.slack_webhook.save' },
  { name: 'settings/slack.sendSlackTestAction', permission: 'settings.org.write', auditAction: 'settings.slack_webhook.test' },
]
