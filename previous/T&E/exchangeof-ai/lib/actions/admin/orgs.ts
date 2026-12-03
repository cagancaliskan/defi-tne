/* /admin/orgs + /admin/orgs/[id] actions. P5I brief build item 1: "orgs, tiers, KYB tier,
   members, roles — the barrier CHECK visible; suspend".

   `suspendOrgAction`/`restoreOrgAction` write `core.tenant.admin_suspended_{at,by,reason}`
   (1001_admin_org_suspend.sql), NOT `ops.halt`. The first version of this file used
   `ops.halt(scope='seller')` — the same row a CB4 compliance halt would write — but that
   table's `halt_restore_needs_four_eyes` CHECK (0011_ops.sql) requires a
   `restore_four_eyes_id` on every restore, unconditionally, and this page's permission
   (`admin.orgs`) is held only by `ops_admin`, of which the seed has exactly one account:
   a four-eyes restore gated on a permission only one person holds is not restorable at
   all. Discovered live — by suspending a real tenant through the page and then trying to
   undo it, not by any static gate — see this package's report. `/compliance/halts` (the
   compliance package's own tool) still owns the real CB4 four-eyes halt; this is a
   deliberately separate, single-approver administrative field.

   SUSPENDING AN ORGANISATION STOPS ITS PEOPLE (SECURITY-R1 SEC-001, 24 Sep 2026). The stamp was
   read by the admin pages and one alert job and nothing else: every member kept every seat and
   the organisation kept trading. Now `membershipsOf` (lib/queries/auth/tenant.ts) drops a seat
   in a suspended organisation on the next request, and this action also deletes the sessions of
   the members whose EVERY live seat is in it — a person with a seat elsewhere keeps their
   session and simply loses this seat. It refuses the operating organisation (T&E's own staff
   organisation: suspending it from here would lock out the people who can restore it) and the
   actor's own organisation (`cannot_suspend_staff_org`). Suspend and restore both need a
   step-up (SEC-011), and write their audit row FIRST, required (SEC-033). The market side —
   refusing a match, a quote, a consent for a suspended party — is SEC-L3's (0604).

   CREATE ORGANISATION (Round 3 · Stage 6; plan "make it real" Part 4d). `createOrgAction` makes a
   provider, a regulator or the index administrator (while there is none) for a person who already
   has an account and no seat — the rules and their refusals are lib/actions/admin/org-create.ts's,
   shared with `pnpm te org create`. It needs a fresh "Confirm it's you" (SEC-011) before anything
   is read; the operating organisation is never made here (`staff_org_exists`: there is one, or
   nobody could be signed in to ask). The organisation takes the operating organisation's country
   until its own people correct it in their profile. */
'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { adminCode, guarded, ok, Refused } from './guard'
import { requireStepUp } from '@/lib/auth/step-up'
import { authSql } from '@/lib/db/client'
import { asAdmin, raw, rows } from '@/lib/queries/admin/sql'
import { writeAudit } from '@/lib/queries/auth/audit'
import { clock } from '@/lib/clock'
import { routes } from '@/lib/routes'
import type { AdminActionState } from '@/components/admin/action-state'
import { createStaffOrg, OrgCreateRefused, STAFF_CREATED_ORG_TYPES } from './org-create'

const SuspendInput = z.object({ orgId: z.string().uuid(), reason: z.string().min(3).max(500), idempotencyKey: z.string().min(8) })

export async function suspendOrgAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.orgs.suspend', permission: 'admin.orgs', schema: SuspendInput, form }, async ({ session, input, audit }) => {
    const already = await asAdmin(session, (tx) =>
      rows<{ admin_suspended_at: string | null; org_type: string }>(tx, raw`select admin_suspended_at::text, org_type::text from core.tenant where id = ${input.orgId}::uuid`),
    )
    const row = already[0]
    if (!row) throw new Refused('not_found')
    if (row.org_type === 'te_staff' || input.orgId === session.organizationId) throw new Refused(adminCode('cannot_suspend_staff_org'))
    if (row.admin_suspended_at !== null) throw new Refused('not_found', 'already suspended')
    requireStepUp(session)

    // SEC-033: the row first, required.
    await writeAudit({
      tenantId: session.organizationId,
      actorUserId: session.userId,
      action: 'admin.orgs.suspend',
      resource: `tenant:${input.orgId}`,
      ip: session.ip,
      meta: { reason: input.reason, from: 'active', to: 'suspended' },
      required: true,
    })

    // The members whose every other seat is gone or suspended too: their sessions end.
    const stranded = await asAdmin(session, async (tx) => {
      await tx.execute(raw`
        update core.tenant
           set admin_suspended_at = ${clock().iso()}::timestamptz, admin_suspended_by = ${session.userId}::uuid, admin_suspended_reason = ${input.reason}
         where id = ${input.orgId}::uuid`)
      return rows<{ user_id: string }>(
        tx,
        raw`select m.user_id::text as user_id from auth.member m
             where m.organization_id = ${input.orgId}::uuid
               and not exists (
                 select 1 from auth.member m2 join core.tenant t2 on t2.id = m2.organization_id
                  where m2.user_id = m.user_id and m2.organization_id <> ${input.orgId}::uuid and t2.admin_suspended_at is null)`,
      )
    })
    const ids = stranded.map((r) => r.user_id)
    if (ids.length > 0) await authSql()`delete from auth.session where user_id = any(${ids}::uuid[])`
    await audit('admin.orgs.suspend', `tenant:${input.orgId}`, { reason: input.reason, sessionsEnded: ids.length })
    revalidatePath(`${routes.admin.orgs}/${input.orgId}`)
    revalidatePath(routes.admin.orgs)
    return ok('suspended', `tenant:${input.orgId}`)
  })
}

const RestoreInput = z.object({ orgId: z.string().uuid(), idempotencyKey: z.string().min(8) })

export async function restoreOrgAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.orgs.restore', permission: 'admin.orgs', schema: RestoreInput, form }, async ({ session, input, audit }) => {
    const found = await asAdmin(session, (tx) =>
      rows<{ admin_suspended_at: string | null }>(tx, raw`select admin_suspended_at::text from core.tenant where id = ${input.orgId}::uuid`),
    )
    const row = found[0]
    if (!row || row.admin_suspended_at === null) throw new Refused('not_found', 'no open suspension')
    requireStepUp(session)
    await writeAudit({
      tenantId: session.organizationId,
      actorUserId: session.userId,
      action: 'admin.orgs.restore',
      resource: `tenant:${input.orgId}`,
      ip: session.ip,
      meta: { from: 'suspended', to: 'active' },
      required: true,
    })

    await asAdmin(session, (tx) =>
      rows(
        tx,
        raw`update core.tenant
            set admin_suspended_at = null, admin_suspended_by = null, admin_suspended_reason = null
            where id = ${input.orgId}::uuid`,
      ),
    )
    await audit('admin.orgs.restore', `tenant:${input.orgId}`, {})
    revalidatePath(`${routes.admin.orgs}/${input.orgId}`)
    revalidatePath(routes.admin.orgs)
    return ok('restored', `tenant:${input.orgId}`)
  })
}

const CreateInput = z.object({
  orgType: z.enum(STAFF_CREATED_ORG_TYPES),
  name: z.string().trim().min(2).max(200),
  firstEmail: z.string().trim().toLowerCase().pipe(z.email()),
  idempotencyKey: z.string().min(8),
})

export async function createOrgAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.orgs.create', permission: 'admin.orgs', schema: CreateInput, form }, async ({ session, input, audit }) => {
    // SEC-011: an organisation is a privileged thing to make; the confirmation comes before any read.
    requireStepUp(session)
    const home = await asAdmin(session, (tx) =>
      rows<{ jurisdiction: string | null }>(tx, raw`select jurisdiction::text from core.tenant where id = ${session.organizationId}::uuid`),
    )
    try {
      const made = await createStaffOrg({
        orgType: input.orgType,
        name: input.name,
        firstEmail: input.firstEmail,
        decidedBy: session.userId,
        jurisdiction: home[0]?.jurisdiction?.trim() || 'TR',
      })
      await audit('admin.orgs.create', `tenant:${made.organizationId}`, {
        orgType: made.orgType,
        firstUser: made.firstUserId,
        activated: made.activated,
        waitlistClosed: made.waitlistClosed,
      })
      revalidatePath(routes.admin.orgs)
      return ok('created', `tenant:${made.organizationId}`)
    } catch (e) {
      if (e instanceof OrgCreateRefused) throw new Refused(e.code, e.detail)
      throw e
    }
  })
}
