/* What a completed sign-in leaves behind (SECURITY-R1 SEC-033, SEC-034).

   A successful sign-in used to write one row with `actorUserId: null` on the platform chain —
   it named nobody — while /settings/security told every organisation that its sign-ins were
   in its audit trail. Now a sign-in writes:
     · one `auth.sign_in` row on the PLATFORM chain naming the person, with the device key
       (lib/auth/device.ts — a hash, never the User-Agent itself);
     · one `auth.sign_in` row on EVERY organisation chain the person holds a seat in, so each
       organisation's trail shows its own people signing in;
     · a `security.new_sign_in` notice to the person when this device has not signed in to
       their account in the last 30 days.
   Called by the password step when it completes a sign-in, by the code step
   (lib/actions/auth/mfa.ts) when two-step sign-in completes one, and by the passkey step
   (lib/actions/auth/passkey.ts, debt register #3), whose row says `passkey`. Never throws: a
   sign-in that happened is not undone because a notice could not be queued. */
import { deviceKey, deviceLabel } from '@/lib/auth/device'
import { log } from '@/lib/log'
import { notifySecurity } from '@/lib/notify/security'
import { seenDeviceRecently, writeAudit } from '@/lib/queries/auth/audit'
import { membershipsOf } from '@/lib/queries/auth/tenant'

export async function recordSignIn(args: { userId: string; ip: string | null; userAgent: string | null; method: 'password' | 'totp' | 'recovery_code' | 'passkey' }): Promise<void> {
  try {
    const device = deviceKey(args.userAgent)
    const seen = await seenDeviceRecently(args.userId, device)
    const ref = await writeAudit({
      tenantId: null,
      actorUserId: args.userId,
      action: 'auth.sign_in',
      resource: `user:${args.userId}`,
      ip: args.ip,
      meta: { outcome: 'ok', method: args.method, device },
    })
    for (const seat of await membershipsOf(args.userId)) {
      await writeAudit({
        tenantId: seat.organizationId,
        actorUserId: args.userId,
        action: 'auth.sign_in',
        resource: `user:${args.userId}`,
        ip: args.ip,
        meta: { outcome: 'ok', method: args.method },
      })
    }
    if (!seen) {
      await notifySecurity({
        event: 'new_sign_in',
        tenantId: null,
        subjectUserId: args.userId,
        actorUserId: args.userId,
        auditRowId: ref,
        meta: { device: deviceLabel(args.userAgent) ?? '—' },
      })
    }
  } catch (e) {
    log.error('auth.sign_in.record_failed', { userId: args.userId, error: e })
  }
}
