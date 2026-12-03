/* Sources: connect (with the scope refusals), revoke (one click), and the immediate
   backfill a new account gets (PRD §2.2, §2.2.2, §2.9; Invariants 1 and 16). */
'use server'

import { z } from 'zod'

import { adapters } from '@/adapters'
import { PROVIDER_ADAPTERS, READ_ONLY_SCOPES, secretNameFor, secretPrefix, type ConnectedProvider } from '@/adapters/shared/providers'
import { decideConnect } from '@/lib/actions/register/connect-core'
import { Refused, guardedRegister, ok, refused } from '@/lib/actions/register/guard'
import { accountsOf, fixtureSlugFor, refreshAccount } from '@/lib/jobs/register'
import { newId } from '@/lib/ids'
import { log } from '@/lib/log'
import { asRegisterStaff, asRegisterTenant, one, raw } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'

const PROVIDERS = Object.keys(PROVIDER_ADAPTERS) as [ConnectedProvider, ...ConnectedProvider[]]

const ConnectInput = z.object({
  provider: z.enum(PROVIDERS),
  externalAccountId: z.string().trim().min(2).max(200),
  displayName: z.string().trim().min(2).max(200),
  credential: z.string().trim().min(8).max(4096),
  idempotencyKey: z.string().min(8),
})

export async function connectSourceAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.source.connect', permission: 'register.source.connect', schema: ConnectInput, form },
    async ({ session, tenant, input, audit }) => {
      const slug = await asRegisterTenant(tenant, (tx) => one<{ slug: string }>(tx, raw`select slug from core.tenant where id = ${tenant.tenantId}::uuid`))
      if (!slug) throw new Refused('not_found')
      const a = await adapters()
      const connector = a.connectors[input.provider]
      if (!connector) throw new Refused('adapter_mismatch', input.provider)
      const adapter = PROVIDER_ADAPTERS[input.provider]
      // SEC-047: one vault entry per connect attempt, never one per (fixture slug, adapter) —
      // two tenants aliasing one fixture, or two accounts of one provider, shared that entry.
      const secretName = secretNameFor(fixtureSlugFor(slug.slug), adapter, newId())

      const outcome = await decideConnect(
        {
          tenantId: tenant.tenantId,
          provider: input.provider,
          externalAccountId: input.externalAccountId,
          displayName: input.displayName,
          secretName,
          adapter,
          credential: input.credential,
          readOnlyScopes: READ_ONLY_SCOPES[input.provider],
        },
        {
          prefixOf: secretPrefix,
          putSecret: (name, value) => a.secrets.put(name, value),
          probe: (name) => connector.probeScopes(name),
          revokeSecret: (name) => a.secrets.revoke(name),
          recordRefusal: async (r) => {
            const row = await asRegisterTenant(tenant, (tx) =>
              one<{ id: string }>(
                tx,
                raw`insert into register.connector_refusal (tenant_id, provider, reason, key_prefix_detected, detail)
                    values (${tenant.tenantId}::uuid, ${input.provider}::register.provider_kind, ${r.reason}, ${r.prefix}, ${JSON.stringify(r.detail)}::jsonb)
                    returning id::text`,
              ),
            )
            return row?.id ?? ''
          },
          openTmAlert: async ({ refusalId, prefix }) => {
            // A platform record (compliance.tm_alert has no tenant policy to write under): the
            // alert names the tenant as its subject and carries the prefix, never the value.
            await asRegisterStaff((tx) =>
              tx.execute(
                raw`insert into compliance.tm_alert (rule, subject_tenant_id, evidence)
                    values ('TM6', ${tenant.tenantId}::uuid,
                            ${JSON.stringify({ signal: 'request_path_key_pasted', connector_refusal_id: refusalId, prefix, source: '08 §2.2; 16 §10.3' })}::jsonb)`,
              ),
            )
          },
          /* Two writes, in two roles, and the split is the point (0040; Invariant 1, 16 §10.1).
             The ACCOUNT is the tenant's — its billing profile, its display name, its scopes,
             its ingest switch — and is written in the tenant's own session, which is what the
             row's RLS admits. The POINTER is the app's: `secret_name` names the entry this
             flow just put in the secret store, the store is keyed for every tenant at once,
             and a session that could write the column could point its own account at another
             organisation's credential and have the nightly ingest read it. So `app_tenant`
             holds neither INSERT nor UPDATE on that one column, and the platform attaches it
             immediately after, as app_staff, by the account's id.

             The account row is also the one `/onboarding/providers` may already have created
             with no pointer at all (step 3 collects an identifier and no credential), which is
             why the pointer is attached by id rather than carried in the upsert. */
          upsertAccount: async ({ scopes, probe }) => {
            const row = await asRegisterTenant(tenant, (tx) =>
              one<{ id: string }>(
                tx,
                raw`insert into register.provider_account
                      (tenant_id, provider, external_account_id, display_name, adapter, granted_scopes, probe_result,
                       ingest_enabled, credential_rotated_at, revoked_at, last_error)
                    values (${tenant.tenantId}::uuid, ${input.provider}::register.provider_kind, ${input.externalAccountId}, ${input.displayName},
                            ${adapter}, array(select jsonb_array_elements_text(${JSON.stringify(scopes)}::jsonb)),
                            ${JSON.stringify({ scopes: probe.scopes, writeCapable: probe.writeCapable, requestPathKey: probe.requestPathKey, scopesVerified: probe.scopesVerified, ...(probe.egressGuard ? { egressGuard: probe.egressGuard } : {}) })}::jsonb,
                            true, ops.now(), null, null)
                    on conflict (tenant_id, provider, external_account_id) do update
                      set display_name = excluded.display_name, adapter = excluded.adapter,
                          granted_scopes = excluded.granted_scopes, probe_result = excluded.probe_result, ingest_enabled = true,
                          credential_rotated_at = ops.now(), revoked_at = null, last_error = null
                    returning id::text`,
              ),
            )
            if (!row?.id) return ''
            // The pointer moves here, after the probe passed; the entry it pointed at before is
            // returned so the connect flow revokes it once the move has committed (SEC-047).
            const moved = await asRegisterStaff((tx) =>
              one<{ previous: string | null }>(
                tx,
                raw`with prev as (select secret_name from register.provider_account where id = ${row.id}::uuid for update)
                    update register.provider_account p set secret_name = ${secretName}
                      from prev where p.id = ${row.id}::uuid
                    returning prev.secret_name as previous`,
              ),
            )
            return { accountId: row.id, replacedSecretName: moved?.previous ?? null }
          },
        },
      )

      if (outcome.kind === 'refused') {
        const ref = await audit('register.source.connect', `connector_refusal:${outcome.refusalId}`, {
          outcome: 'refused',
          reason: outcome.code,
          provider: input.provider,
          prefix: outcome.prefix,
        })
        return refused(outcome.code, ref ?? undefined, outcome.narrower.join(', '))
      }

      // 16 §2.2.2: backfill on connect, and say at once if the history is short (GCP).
      let earliest: string | null = null
      let rowsNew = 0
      try {
        const account = (await accountsOf(tenant.tenantId)).find((x) => x.id === outcome.accountId)
        if (account) {
          const r = await refreshAccount(tenant.tenantId, account)
          earliest = r.earliestAvailable
          rowsNew = r.runs.reduce((n, run) => n + run.rowsNew, 0)
        }
      } catch (e) {
        log.error('register.source.backfill_failed', { accountId: outcome.accountId, error: e })
      }
      await audit('register.source.connect', `provider_account:${outcome.accountId}`, { outcome: 'ok', provider: input.provider, rows_new: rowsNew, earliest_available: earliest })
      void session
      return ok(earliest ? 'source_connected_not_backfilled' : 'source_connected', outcome.accountId, earliest ?? undefined)
    },
  )
}

const RevokeInput = z.object({ accountId: z.string().uuid(), idempotencyKey: z.string().min(8) })

export async function revokeSourceAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.source.revoke', permission: 'register.source.revoke', schema: RevokeInput, form },
    async ({ tenant, input, audit }) => {
      const row = await asRegisterTenant(tenant, (tx) =>
        one<{ secret_name: string | null; revoked_at: string | null }>(
          tx,
          raw`select secret_name, revoked_at::text as revoked_at from register.provider_account where id = ${input.accountId}::uuid`,
        ),
      )
      if (!row) throw new Refused('not_found')
      if (row.revoked_at) throw new Refused('source_revoked')
      await asRegisterTenant(tenant, (tx) =>
        tx.execute(raw`update register.provider_account set revoked_at = ops.now(), ingest_enabled = false where id = ${input.accountId}::uuid`),
      )
      if (row.secret_name) {
        const a = await adapters()
        await a.secrets.revoke(row.secret_name)
      }
      await audit('register.source.revoke', `provider_account:${input.accountId}`, { outcome: 'ok' })
      return ok('source_revoke_done', input.accountId)
    },
  )
}
