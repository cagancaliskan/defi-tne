/* Who is told when a payout destination is added or a change is asked for (SECURITY-R1 SEC-034),
   and the one read both payout paths share (SEC-004).

   Shared by the onboarding add (lib/actions/onboarding/payout.ts) and the /settings/payout
   change request (lib/actions/register/payout.ts), so the two cannot disagree about either.
   Not `"use server"`: it exports helpers, not actions.

   NOTICES. After the act and its audit row:
     · the first destination → `payout_change_applied` (the organisation's owners, admins and
       finance: "the account {org} is paid into was changed");
     · a change request → `payout_change_requested` to the same people, and
       `four_eyes_requested` to the staff seats that hold the approving verb
       (`compliance.payout_destination.approve`), so the second person hears about it.
   `notifySecurity` never throws; a notice that could not be queued is logged with its row.

   THE IDENTITY HOLD. While a `legal_name_change`, `jurisdiction_change` or
   `registration_change` check is pending (opened by db/migrations/0044 when those facts
   change above T0), no destination is added or changed: TM4 compares the holder with exactly
   those facts, and facts under review are not facts yet. */
import type { AppSession } from '@/lib/auth/session'
import { notifySecurity } from '@/lib/notify/security'
import type { Tx } from '@/lib/queries/auth/sql'
import { raw, rows } from '@/lib/queries/auth/sql'

/** The verb that approves a destination change (lib/actions/compliance/payouts.ts). */
export const PAYOUT_CHANGE_APPROVER = 'compliance.payout_destination.approve' as const

/** True while an identity re-verification that TM4 depends on is pending for the tenant. The
 *  list is domain/identity/tenant-identity.ts `PAYOUT_BLOCKING_EVENTS`, spelled out in the SQL
 *  (tests/actions/onboarding/payout.test.ts pins the two together). Read as staff: a tenant
 *  cannot read `compliance.kyb_check` (0023). */
/** W2-L7 (0049, J42): a person's changed date of birth, nationality or tax identifier opens an
 *  `identity_change` check, which holds the payout door exactly as a company's rename does. */
export async function identityReverificationPending(tx: Tx, tenantId: string): Promise<boolean> {
  const open = await rows<{ id: string }>(
    tx,
    raw`select k.id::text as id from compliance.kyb_check k
         where k.tenant_id = ${tenantId}::uuid and k.status = 'pending'
           and k.event_trigger in ('legal_name_change', 'jurisdiction_change', 'registration_change', 'identity_change')
         limit 1`,
  )
  return open.length > 0
}

/** The staff organisation, whose seats approve a destination change. */
async function staffTenantId(tx: Tx): Promise<string | null> {
  const found = await rows<{ id: string }>(tx, raw`select id::text as id from core.tenant where org_type = 'te_staff' limit 1`)
  return found[0]?.id ?? null
}

/** The first destination was added. */
export async function noticePayoutAdded(session: AppSession, tenantId: string, auditRowId: string | null): Promise<void> {
  await notifySecurity({ event: 'payout_change_applied', tenantId, subjectUserId: session.userId, actorUserId: session.userId, auditRowId })
}

/** A change was asked for: the organisation's people, and the staff who can approve it. */
export async function noticePayoutChangeRequested(
  session: AppSession,
  tenantId: string,
  requestId: string | null,
  auditRowId: string | null,
  readStaff: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
): Promise<void> {
  await notifySecurity({ event: 'payout_change_requested', tenantId, subjectUserId: session.userId, actorUserId: session.userId, auditRowId })
  let staff: string | null = null
  try {
    staff = await readStaff(staffTenantId)
  } catch {
    staff = null
  }
  if (!staff) return
  await notifySecurity({
    event: 'four_eyes_requested',
    tenantId: staff,
    subjectUserId: null,
    actorUserId: session.userId,
    auditRowId,
    meta: {
      permission: PAYOUT_CHANGE_APPROVER,
      kind: 'payout_destination_change',
      subjectRef: requestId ? `four_eyes_action:${requestId}` : '—',
    },
  })
}
