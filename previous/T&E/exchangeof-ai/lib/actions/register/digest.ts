/* "Email me weekly" (B1-S N-7; w3-register.md §4.7, §5.2, W3-D10; BUILD-SPEC-W3-7 V28).

   One switch, one person, one organisation: whether the weekly summary mail comes to ME. It is
   the person's own row in `register.digest_preference` (0207) — nobody else's switch is read or
   written here, and the database refuses another person's row (RLS `user_id =
   core.current_user()`). Without a row the job keeps its role default (lib/report/digest-plan.ts
   `DIGEST_ROLES`); with one, the row decides, both ways. The job reads the organisation's rows
   through `register.digest_preferences_of()` (B1-I, lib/jobs/digest.ts).

   `register.read` is enough — a viewer may want the mail — and a read verb passes the guard in
   an impersonated session, so the one write here refuses an impersonation itself
   (`impersonation_refused`): an operator never changes what a customer receives. The audit row
   is the guard's own, named for what happened (`register.digest.subscribe` |
   `register.digest.unsubscribe`). */
'use server'

import { z } from 'zod'

import { Refused, guardedRegister, ok } from '@/lib/actions/register/guard'
import { asRegisterTenant, raw } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'

const Input = z.object({
  subscribed: z.enum(['on', 'off']),
  idempotencyKey: z.string().min(8),
})

export async function setDigestPreferenceAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  const subscribe = form.get('subscribed') === 'on'
  return guardedRegister(
    { action: subscribe ? 'register.digest.subscribe' : 'register.digest.unsubscribe', permission: 'register.read', schema: Input, form },
    async ({ session, tenant, input }) => {
      if ((session.impersonatedBy ?? null) !== null) throw new Refused('impersonation_refused')
      const on = input.subscribed === 'on'
      await asRegisterTenant(tenant, (tx) =>
        tx.execute(
          raw`insert into register.digest_preference (tenant_id, user_id, subscribed)
              values (${tenant.tenantId}::uuid, ${session.userId}::uuid, ${on})
              on conflict (tenant_id, user_id) do update set subscribed = excluded.subscribed, updated_at = ops.now()`,
        ),
      )
      return ok('digest_saved', undefined, on ? 'on' : 'off')
    },
  )
}
