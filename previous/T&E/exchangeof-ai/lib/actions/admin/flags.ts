/* /admin/flags — switching a feature flag.

   THE ROW NAMES THE FLAG AND THE CHANGE (SECURITY-R1 SEC-033, 25 Sep 2026). The row used to
   carry `admin.flags.set` and `{ outcome }` and nothing else: no resource, no value. So the chain
   said somebody switched something, and never which flag or which way — and the `mfa` flag is
   what turns two-step sign-in on or off outside production. Now:

     · the row is written FIRST and is required (`writeAudit({ required: true })`): a flag that
       cannot be recorded is not switched — the guard answers `audit_unavailable`;
     · it names `feature_flag:<key>` and carries `{ from, to }` — `from` is null when the flag
       had never been set (it read as off);
     · the guard's own refusal and outcome rows carry the same resource, read from the form
       before the guard and kept only when it is a known flag. */
'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { guarded, ok } from './guard'
import { asAdmin, raw, rows } from '@/lib/queries/admin/sql'
import { KNOWN_FLAG_KEYS } from '@/lib/queries/admin/flags'
import { writeAudit } from '@/lib/queries/auth/audit'
import { routes } from '@/lib/routes'
import type { AdminActionState } from '@/components/admin/action-state'

const SetFlagInput = z.object({
  key: z.enum(KNOWN_FLAG_KEYS),
  enabled: z.enum(['true', 'false']),
  idempotencyKey: z.string().min(8),
})

/** `feature_flag:<key>` for a known flag named in the form, else nothing — a label for the
 *  guard's rows, never trusted for the write (that uses the parsed input). */
function flagResource(form: FormData): string | undefined {
  const key = form.get('key')
  return typeof key === 'string' && (KNOWN_FLAG_KEYS as readonly string[]).includes(key) ? `feature_flag:${key}` : undefined
}

export async function setFlagAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.flags.set', permission: 'admin.flags', schema: SetFlagInput, form, resource: flagResource(form) }, async ({ session, input }) => {
    const enabled = input.enabled === 'true'
    const resource = `feature_flag:${input.key}`
    const before = await asAdmin(session, (tx) => rows<{ enabled: boolean }>(tx, raw`select enabled from ops.feature_flag where key = ${input.key}`))
    const from = before[0]?.enabled ?? null

    // SEC-033: the row first, and required — a flag switched without its record did not happen.
    await writeAudit({
      tenantId: session.organizationId,
      actorUserId: session.userId,
      action: 'admin.flags.set',
      resource,
      ip: session.ip,
      meta: { from, to: enabled },
      required: true,
    })

    await asAdmin(session, (tx) =>
      rows(
        tx,
        raw`insert into ops.feature_flag (key, enabled, updated_by, updated_at) values (${input.key}, ${enabled}, ${session.userId}::uuid, ops.now())
            on conflict (key) do update set enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      ),
    )
    revalidatePath(routes.admin.rules)
    return ok(enabled ? 'enabled' : 'disabled', resource)
  })
}
