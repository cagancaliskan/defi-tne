/* `lib/actions/onboarding/providers.ts` — onboarding step 3, "connect a provider account"
   (20 §7: a buyer is an entity with its own provider account; 16 §2.2; Invariant 1).

   THE DEFECT THIS PINS. Both actions ran their `register.provider_account` write inside
   `asStaff(...)`. `app_staff` holds SELECT on all of `register` and INSERT/UPDATE on seven
   NAMED register tables (db/migrations/0012_grants.sql:38-39) — `provider_account` is not one
   of them — so every submit of the third onboarding step failed with 42501 and the step could
   not be completed at all. The account is the TENANT's (0023 classifies it T/M and grants
   app_tenant the INSERT and the UPDATE), so the fix is the session, not a new staff grant.

   A schema test could not have caught this: the input never changed. What catches it is the
   pair below — the source says which session the write runs in, and the probe says what each
   session may actually do, against the real grants and policies.

   The probe half needs `DATABASE_URL` (the walkthrough database) and writes nothing: every
   statement runs inside a transaction that is rolled back. Without a database it skips and
   the source half still runs. */
import { afterAll, describe, expect, it } from 'vitest'

import { asRole, closePerimeterDb, code, describeDb, read, refusal } from '../../helpers/perimeter'

afterAll(closePerimeterDb)

const FILE = 'lib/actions/onboarding/providers.ts'

describe('the provider-account writes run in the tenant’s own session', () => {
  const src = code(FILE)

  it('never opens a staff transaction — the account belongs to the tenant (16 §10.1; 0023)', () => {
    expect(src).not.toMatch(/\basStaff\s*\(/)
    expect(src).not.toMatch(/\bwithStaff\s*\(/)
    expect(read(FILE)).not.toMatch(/^import .*\basStaff\b/m)
  })

  it('wraps every register.provider_account statement in asTenant(...)', () => {
    const statements = [...src.matchAll(/(insert into|update)\s+register\.provider_account/gi)]
    expect(statements.length, 'the add and the remove').toBe(2)
    for (const m of statements) {
      // The nearest transaction opener before the statement is the one it runs in.
      const before = src.slice(0, m.index)
      const opener = [...before.matchAll(/\b(asTenant|asStaff|withStaff|asRegisterStaff|rawSql)\s*\(/g)].at(-1)
      expect(opener?.[1], `${m[0]} runs in`).toBe('asTenant')
    }
  })

  it('collects an identifier and never a credential: no secret store, no probe, no key column', () => {
    expect(src).toMatch(/CREDENTIAL_SHAPE/)
    expect(src).not.toMatch(/secret_name/)
    expect(src).not.toMatch(/\bprobeScopes\b|\bsecrets\.put\b/)
  })
})

describeDb('and the database agrees about which session may write the row', () => {
  /** A customer organisation from the seed, and one of its users. */
  async function seeded(): Promise<{ tenantId: string; userId: string }> {
    return asRole('app_migrator', {}, async (tx) => {
      const [t] = await tx<{ id: string }[]>`SELECT id::text FROM core.tenant WHERE org_type = 'customer' ORDER BY slug LIMIT 1`
      const [u] = await tx<{ id: string }[]>`SELECT id::text FROM auth."user" ORDER BY id LIMIT 1`
      return { tenantId: t.id, userId: u.id }
    })
  }

  const add = (tenantId: string) => (sql: Parameters<typeof refusal>[0]) =>
    sql`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter, granted_scopes)
        VALUES (${tenantId}::uuid, 'anthropic', 'onboarding-step-3-probe', 'Probe', 'mock', ARRAY[]::text[])`

  it('refuses the INSERT as app_staff — 42501, the error the step used to fail with', async () => {
    const { tenantId, userId } = await seeded()
    const r = await asRole('app_staff', { userId }, (tx) => refusal(tx, add(tenantId)))
    expect(r?.code).toBe('42501')
  })

  it('accepts it as the tenant, and still refuses a row that names another organisation', async () => {
    const { tenantId, userId } = await seeded()
    // Read as the migrator: 0020's read perimeter means a tenant session cannot see another
    // organisation's row at all, which is the point of asking for its id out here.
    const otherId = await asRole('app_migrator', {}, async (tx) => {
      const [o] = await tx<{ id: string }[]>`SELECT id::text FROM core.tenant WHERE org_type = 'customer' AND id <> ${tenantId}::uuid ORDER BY slug LIMIT 1`
      return o.id
    })
    const [mine, theirs] = await asRole('app_tenant', { tenantId, userId }, async (tx) => [
      await refusal(tx, add(tenantId)),
      await refusal(tx, add(otherId)),
    ])
    expect(mine).toBeNull()
    expect(theirs?.code).toBe('42501')
  })

  it('accepts the revoke as the tenant and refuses it as app_staff', async () => {
    const { tenantId, userId } = await seeded()
    const stmt = (sql: Parameters<typeof refusal>[0]) =>
      sql`UPDATE register.provider_account SET revoked_at = ops.now() WHERE tenant_id = ${tenantId}::uuid`
    expect(await asRole('app_tenant', { tenantId, userId }, (tx) => refusal(tx, stmt))).toBeNull()
    expect((await asRole('app_staff', { userId }, (tx) => refusal(tx, stmt)))?.code).toBe('42501')
  })
})
