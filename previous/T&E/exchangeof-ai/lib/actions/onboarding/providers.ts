/* Step 3 — provider accounts.

   20 §7: a buyer is "an entity with its own provider account and agreement on the
   instrument, capable of being provisioned". Recording the account here is what makes an
   organisation eligible to buy — a transfer is provisioned INTO an account, and if the
   buyer does not own one there is nowhere for it to go.

   No credential is pasted here and none is asked for. Ownership is verified later, in the
   Register's connect flow (P5-A), which reads billing and nothing else; `secret_name` on
   `register.provider_account` holds a NAME in the secret store, never a value (Invariant
   1). This step collects identifiers: the tenant, organisation, payer or billing-profile id
   the provider knows the account by. */
'use server'

import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import { Refused, guarded } from '@/lib/actions/onboarding/guard'
import { PROVIDER_KIND } from '@/domain/enums'
import { activeTenant, type AppSession } from '@/lib/auth/session'
import { asTenant, raw, rows } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'

/* WHY THE TENANT AND NOT THE PLATFORM (16 §10.1; 0023's classification, register.provider_
   account = T "tenant-authored").

   Both actions used to run `asStaff`. `app_staff` holds SELECT on `register.*` and INSERT/
   UPDATE on seven named register tables (0012_grants.sql:38-39); `provider_account` is not
   one of them — so every connect on this step failed with 42501 and the third onboarding
   step could not be completed at all. It is not a missing grant: the account BELONGS to the
   tenant. It names the tenant's own billing profile, it is read back on the tenant's own
   pages, the Register's connect flow writes it as the tenant (lib/actions/register/
   sources.ts), and 0023 gives `app_tenant` the INSERT and UPDATE for exactly that reason.
   The one column that is NOT the tenant's is `secret_name` — the pointer into the app's
   secret store (Invariant 1) — and 0040 takes it out of both tenant grants; this step never
   writes it, because no credential is collected here. */
function tenantOf(session: AppSession) {
  const ctx = activeTenant(session)
  if (!ctx) throw new Refused('org_creation_refused', 'no active organisation')
  return { tenantId: ctx.tenantId, userId: ctx.userId, orgType: ctx.orgType, role: ctx.role }
}

const AddProviderAccountInput = z.object({
  provider: z.enum(PROVIDER_KIND as unknown as [string, ...string[]]),
  externalAccountId: z.string().min(1).max(200),
  displayName: z.string().min(1).max(200),
  idempotencyKey: z.string().min(8),
})

/** A pasted inference key is refused at the door and its VALUE is never stored (16 §10.3;
 *  08 §2.2). Here the field is an account identifier, so the check is a shape check: if it
 *  looks like a credential, it is one, and it does not get written. */
const CREDENTIAL_SHAPE = /^(sk-|sk-ant-|AIza|gsk_|AKIA|ASIA|xoxb-|ghp_)/

export async function addProviderAccountAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.provider_account.add', permission: 'register.source.connect', schema: AddProviderAccountInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')

      if (CREDENTIAL_SHAPE.test(input.externalAccountId)) {
        // The PREFIX is recorded, deliberately — it says which kind of key was pasted —
        // and the value is discarded without ever reaching a column.
        const prefix = input.externalAccountId.slice(0, input.externalAccountId.indexOf('-') + 1 || 4)
        await audit('register.connector_refusal', `tenant:${tenantId}`, { reason: 'credential_pasted', prefix })
        throw new Refused('permission_denied', 'that is a credential, not an account identifier')
      }

      const inserted = await asTenant(tenantOf(session), (tx) =>
        rows<{ id: string }>(
          tx,
          raw`insert into register.provider_account (tenant_id, provider, external_account_id, display_name, adapter, granted_scopes)
              values (${tenantId}::uuid, ${input.provider}::register.provider_kind, ${input.externalAccountId},
                      ${input.displayName}, 'mock', ARRAY[]::text[])
              on conflict (tenant_id, provider, external_account_id) do update set display_name = excluded.display_name
              returning id`,
        ),
      )

      await audit('onboarding.provider_account.add', inserted[0] ? `provider_account:${inserted[0].id}` : `tenant:${tenantId}`, {
        provider: input.provider,
      })
      /* BOTH ACTIONS NAME WHERE THE READER GOES NEXT, and the destination is the step they
         are standing on. The table of accounts above the form is a server render; nothing
         here revalidates a path, so without this an account was added, a green "Saved." was
         shown, and the list it was added to did not change — the reader had to guess whether
         it had worked, and a removal was worse, because the row they had just removed was
         still sitting there. `to` is honoured by <AuthForm> (components/auth/auth-form.tsx),
         which replaces and refreshes, so the list is re-read as the same page. */
      // B1-S H-4: the step's home is Settings › Connections now; the old route answers 308.
      return ok('provider_account_added', undefined, routes.settings.section('connections'))
    },
  )
}

const RemoveInput = z.object({ accountId: z.string().uuid(), idempotencyKey: z.string().min(8) })

export async function removeProviderAccountAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.provider_account.remove', permission: 'register.source.revoke', schema: RemoveInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      // The same reasoning as the add: revoking the tenant's own account is the tenant's
      // own UPDATE (`revoked_at` is inside 0040's column grant), and `asStaff` failed 42501.
      await asTenant(tenantOf(session), (tx) =>
        tx.execute(raw`
          update register.provider_account set revoked_at = ops.now()
           where id = ${input.accountId}::uuid and tenant_id = ${tenantId}::uuid
        `),
      )
      await audit('onboarding.provider_account.remove', `provider_account:${input.accountId}`)
      return ok('provider_account_removed', undefined, routes.settings.section('connections'))
    },
  )
}
