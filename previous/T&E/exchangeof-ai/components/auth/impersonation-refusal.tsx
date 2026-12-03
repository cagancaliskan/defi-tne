/* The step a seat WOULD fill in, met while someone is impersonating it (Wave 0 round 4;
   verdict3-1 #9).

   An impersonated session only reads (lib/auth/access.ts, `READ_VERBS` in lib/auth/roles.ts),
   so `can()` answers false for every write verb — and the onboarding steps and
   /settings/payout read that false as "this step is not this seat's to fill in"
   (`onboarding.shell.readOnly`), or drew nothing at all. For an ops_admin acting as the owner
   that is false: the seat is exactly the one that fills it in. The reason is the
   impersonation, so the page says so as the refusal it is — the `impersonation_refused` code,
   its rule, the sentence `auth.guard.impersonationRefused`, and an audit row naming the
   administrator, written once per session and page before the page renders (every refusal is
   a code, a sentence and a row).

   `/onboarding/payout` wrote this inline in round 3; the other four steps and the settings
   payout page had nothing. One helper, so the six places cannot drift apart.

   WHEN IT APPLIES — and only then: the page's own `can` said no, the session is an
   impersonation, and the seat holds the verb in a role that fits its organisation (the half of
   `can` that is not about impersonation, from lib/auth/roles.ts — the pure matrix, so a page
   test need not load the session module). A seat that does not hold the verb reads the
   read-only sentence as before, impersonated or not: that is true of the seat whoever drives. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Refusal } from '@/components/app/refusal'
import { refusalRule } from '@/components/auth/refusals'
import type { AuditAction } from '@/domain/audit'
import type { OrgType } from '@/domain/enums'
import { permits, roleFits, type AuthorityGrant, type Permission, type Role } from '@/lib/auth/roles'
import { writeAuditOnce } from '@/lib/queries/auth/audit'

type Seat = {
  sessionId: string
  userId: string
  organizationId: string | null
  role: Role | string | null
  orgType: OrgType | string | null
  /** W2 F1: the seat's grants (`AppSession.grants`); absent means none. */
  grants?: readonly AuthorityGrant[]
  impersonatedBy?: string | null
  ip?: string | null
}

/** True when the impersonation is the only reason `can(permission)` said no. */
export function refusedOnlyByImpersonation(session: Seat, can: (p: Permission) => boolean, permission: Permission): boolean {
  return (
    !can(permission) &&
    (session.impersonatedBy ?? null) !== null &&
    session.role !== null &&
    roleFits(session.orgType as OrgType | null, session.role) &&
    permits({ role: session.role as Role, orgType: session.orgType as OrgType | null, grants: session.grants }, permission)
  )
}

/** The REF state for a step whose verb only the impersonation withholds — code, rule,
 *  sentence and the audit id of the row written for it — or null when that is not the reason
 *  (the caller then draws its form, or its read-only sentence). `action` is the audit action
 *  the refused control would have run; `resource` is the page. */
export async function impersonationRefusal(opts: {
  session: Seat
  can: (p: Permission) => boolean
  permission: Permission
  action: AuditAction
  resource: string
  labels: { label: string; rule: string; audited: string }
}): Promise<ReactNode | null> {
  const { session, permission, action, resource } = opts
  if (!refusedOnlyByImpersonation(session, opts.can, permission)) return null
  const ref = await writeAuditOnce(`${session.sessionId}|${action}|${resource}`, {
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action,
    resource,
    ip: session.ip ?? null,
    meta: {
      outcome: 'refused',
      reason: 'impersonation_refused',
      permission,
      role: session.role ?? 'none',
      impersonatedBy: session.impersonatedBy ?? null,
    },
  })
  const a = await getTranslations('auth')
  return (
    <Refusal
      code="impersonation_refused"
      rule={refusalRule('impersonation_refused')}
      message={a('guard.impersonationRefused')}
      auditId={ref ?? undefined}
      labels={opts.labels}
    />
  )
}
