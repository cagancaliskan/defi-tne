/* Impersonation, and the one place it is refused outright.

   Support needs it: "I cannot see the invoice" is not answerable from a log. It is also the
   single most dangerous verb in the application, so it carries four conditions:

     1. `admin.impersonate` — only `ops_admin` holds it (lib/auth/roles.ts).
     2. `auth.impersonate` is audited with BOTH user ids, before the session is minted. An
        impersonation that is discovered later from its effects is a breach; one that is
        recorded as it happens is an operation.
     3. GOV3 — REFUSED when the target holds a seat in the index administrator. The barrier
        says no shared personnel; an operating seat that can become an index seat with one
        click is shared personnel with extra steps. This is the third layer of integrity
        §2.4, and the one an auditor can read.
     4. ONLY A CUSTOMER SEAT (Wave 0, 24 Sep 2026; 08 §6). Support impersonates a customer to
        see what the customer sees. A staff seat was impersonable too, and that made the
        four-eyes rule one person's: an ops_admin impersonated a customer owner to ask for a
        payout change, then a compliance officer to approve it, and the database saw two
        different user ids. So the target must hold at least one seat, and every seat it
        holds must be in a customer organisation — a staff, provider, regulator or index seat
        is `impersonation_refused` (the index one keeps its own `barrier_crossing`). A target
        with no seat at all is refused too: there is nothing a customer asked support about,
        and an unreadable membership list must not read as "customer". The rule is
        `impersonationTargetRefusal` (lib/actions/auth/guard.ts) — one predicate for this
        action, the /admin/users page that draws the control, and Better Auth's own endpoint
        (lib/auth/server.ts re-checks it for any other server caller).

   And the session it mints ONLY READS (Wave 0 rounds 3 and 4). `can`/`assert` refuse every
   verb that is not a read (`READ_VERBS`, lib/auth/access.ts); `guarded()` refuses every
   `permission: null` action but sign-out, stop-impersonating and set-active
   (lib/actions/auth/guard.ts); and over HTTP the session reaches Better Auth's
   get-session, sign-out and set-active and nothing else (lib/auth/server.ts). Support
   looks at what the customer sees; it signs, accepts and changes nothing in their name.

   SECURITY-R1 SEC-014 (24 Sep 2026) — the customer can see it, and it cannot be stretched:
     · a REASON is required (3–200 characters — a support ticket id, say) and is recorded;
     · a step-up within ten minutes (SEC-011);
     · `auth.impersonate.started` / `auth.impersonate.stopped` are written to EVERY organisation
       chain the person holds a seat in, as well as the operator's own — the customer's trail now
       shows who looked, when and why (actor role `staff_impersonation`, the operator named in
       the detail);
     · the person and their organisation's owners are told (`security.impersonation_started`);
     · 0103's trigger keeps the session at one hour whatever cookie is sent, and suspending the
       operator deletes the sessions they impersonate (lib/actions/admin/users.ts).

   THE SUPPORT VIEW MARKER (Round 4 · Part 2, debt register #31; lib/auth/server.ts). Starting
   sets our own signed httpOnly `te_support_view` cookie — who looked at whom, and when — and
   stopping clears it, so that when the hour runs out the next page knows the support view
   ENDED rather than drawing a plain signed-out gate: lib/auth/session.ts writes one
   `auth.impersonate.stop` row (`reason: 'expired'`), and the sign-in card says "Your support
   view ended". A marker that cannot be written (no request scope) is logged, never a failure:
   the impersonation itself has happened and been audited. */
'use server'

import { cookies, headers } from 'next/headers'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { redirect } from '@/i18n/navigation'
import { Refused, guarded, impersonationTargetRefusal } from '@/lib/actions/auth/guard'
import { auth, signSupportView, SUPPORT_VIEW_COOKIE, supportViewCookieOptions } from '@/lib/auth/server'
import { requireStepUp } from '@/lib/auth/step-up'
import { SystemClock } from '@/lib/clock'
import { log } from '@/lib/log'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { memberOrgTypes, membershipsOf } from '@/lib/queries/auth/tenant'
import { routes } from '@/lib/routes'

/** SEC-014's refusal joins AUTH_REFUSALS with W1-L3 (SECURITY-R1 §3). */
const REASON_REQUIRED = 'impersonation_reason_required' as string as AuthRefusalCode

/** The start or stop row, on every organisation chain the impersonated person holds a seat in
 *  (SEC-014). Answers the rows' ids, organisation by organisation. */
async function onTargetChains(
  targetUserId: string,
  action: 'auth.impersonate.started' | 'auth.impersonate.stopped',
  operatorUserId: string,
  ip: string | null,
  reason: string | null,
): Promise<{ tenantId: string; ref: string | null }[]> {
  const out: { tenantId: string; ref: string | null }[] = []
  for (const seat of await membershipsOf(targetUserId)) {
    const ref = await writeAudit({
      tenantId: seat.organizationId,
      actorUserId: operatorUserId,
      actorRole: 'staff_impersonation',
      action,
      resource: `user:${targetUserId}`,
      ip,
      meta: { operator: operatorUserId, supportReason: reason },
    })
    out.push({ tenantId: seat.organizationId, ref })
  }
  return out
}

/* BOTH VERBS CHANGE WHO YOU ARE, SO BOTH HAVE TO MOVE THE PAGE.

   Starting an impersonation from /admin/users left the browser on /admin/users — a page the
   person you have just become almost certainly cannot open, so the next click was a
   refusal on a page that had worked a second earlier. Stopping one left you on whatever the
   impersonated seat was looking at. `/` resolves the landing for whoever the session is NOW
   (lib/auth/landing.ts), which is the only correct answer in both directions. The redirect
   is issued after `guarded()` returns, so the audit rows — the point of this module — are
   written first. */
function toLanding(form: FormData): void {
  redirect({ href: routes.home, locale: form.get('locale') === 'tr' ? 'tr' : 'en' })
}

/** Set (a marker) or clear (null) the support view marker on the action's response (see the
 *  header). Wall clock, like the session it marks. */
async function markSupportView(marker: { operatorUserId: string; targetUserId: string } | null): Promise<void> {
  try {
    const jar = await cookies()
    if (marker === null) jar.delete(SUPPORT_VIEW_COOKIE)
    else jar.set(SUPPORT_VIEW_COOKIE, signSupportView({ ...marker, startedAtMs: new SystemClock().now().getTime() }), supportViewCookieOptions())
  } catch (e) {
    log.warn('auth.support_view.marker_unwritten', { set: marker !== null, error: e })
  }
}

const ImpersonateInput = z.object({
  userId: z.string().uuid(),
  /** SEC-014: why — a support ticket id, a sentence. Validated in the handler so a missing one
   *  is a refusal with its own code and row, not a field error nobody records. */
  reason: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().min(8),
})

export async function impersonateUserAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const state = await guarded(
    { action: 'auth.impersonate', permission: 'admin.impersonate', schema: ImpersonateInput, form },
    async ({ session, input, audit }) => {
      const targetOrgTypes = await memberOrgTypes(input.userId)
      const refusal = impersonationTargetRefusal(targetOrgTypes)
      if (refusal === 'barrier_crossing') {
        await audit('auth.impersonate', `user:${input.userId}`, { outcome: 'refused', reason: 'barrier_crossing' })
        throw new Refused('barrier_crossing', 'the target holds a seat in the index administrator')
      }
      if (refusal === 'impersonation_refused') {
        const otherSeats = targetOrgTypes.filter((t) => t !== 'customer')
        await audit('auth.impersonate', `user:${input.userId}`, {
          outcome: 'refused',
          reason: 'impersonation_refused',
          seats: otherSeats.length > 0 ? otherSeats.join(',') : 'none',
        })
        throw new Refused('impersonation_refused', 'only a seat in a customer organisation can be impersonated')
      }

      const reason = (input.reason ?? '').trim()
      if (reason.length < 3) {
        await audit('auth.impersonate', `user:${input.userId}`, { outcome: 'refused', reason: 'impersonation_reason_required' })
        throw new Refused(REASON_REQUIRED)
      }
      requireStepUp(session)

      await audit('auth.impersonate', `user:${input.userId}`, { actor: session.userId, target: input.userId, outcome: 'started', supportReason: reason })

      const h = await headers()
      await auth.api.impersonateUser({ body: { userId: input.userId }, headers: h })
      await markSupportView({ operatorUserId: session.userId, targetUserId: input.userId })

      for (const row of await onTargetChains(input.userId, 'auth.impersonate.started', session.userId, session.ip, reason)) {
        await notifySecurity({
          event: 'impersonation_started',
          tenantId: row.tenantId,
          subjectUserId: input.userId,
          actorUserId: session.userId,
          auditRowId: row.ref,
          meta: { supportReason: reason },
        })
      }
      return ok('impersonating')
    },
  )
  if (state.status === 'ok') toLanding(form)
  return state
}

const StopInput = z.object({ idempotencyKey: z.string().min(8) })

export async function stopImpersonatingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const state = await guarded(
    { action: 'auth.impersonate.stop', permission: null, schema: StopInput, form },
    async ({ session, audit }) => {
      const h = await headers()
      await auth.api.stopImpersonating({ headers: h })
      await markSupportView(null)
      await audit('auth.impersonate.stop', `user:${session.userId}`, { outcome: 'stopped' })
      if (session.impersonatedBy) {
        await onTargetChains(session.userId, 'auth.impersonate.stopped', session.impersonatedBy, session.ip, null)
      }
      return ok('stopped')
    },
  )
  if (state.status === 'ok') toLanding(form)
  return state
}
