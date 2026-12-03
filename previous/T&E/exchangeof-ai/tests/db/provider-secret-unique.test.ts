/* SECURITY-R1 SEC-047 — one vault entry per provider account (0203), and the connect flow's
   pointer move (lib/actions/register/sources.ts) as the role that runs it.

     · two accounts can never hold the same `secret_name` (the index), NULLs stay free;
     · on a database seeded before the change, 0203 re-points every duplicate but the oldest to
       `<name>/<its id>` and copies the mock vault entry first, so no account loses its
       credential; a second application changes nothing;
     · the pointer move runs as app_staff and answers the name it replaced, which the connect
       flow revokes only after the move. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeTenant } from '../helpers/factories'

const db = testDatabase('provider_secret_unique')
const BODY = readFileSync(join(process.cwd(), 'db', 'migrations', '0203_provider_secret_unique.sql'), 'utf8')

async function account(tenantId: string, ext: string, secretName: string | null): Promise<string> {
  const [r] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter, secret_name)
    VALUES (${tenantId}, 'openai', ${ext}, ${ext}, 'openai_admin_api', ${secretName}) RETURNING id::text`
  return r.id
}

describe('0203: a secret pointer is unique', () => {
  it('refuses a second account on the same vault entry, and leaves NULL pointers free', async () => {
    const t = await makeTenant(db)
    await account(t.id, 'org-a', 'te/sec047/openai_admin_api/1b4e28ba-2fa1-11d2-883f-0016d3cca427')
    await expect(account(t.id, 'org-b', 'te/sec047/openai_admin_api/1b4e28ba-2fa1-11d2-883f-0016d3cca427')).rejects.toMatchObject({ code: '23505' })
    await account(t.id, 'org-c', null)
    await account(t.id, 'org-d', null)
  })

  it('re-points the duplicates a pre-0203 seed left, copying the vault entry first; idempotent', async () => {
    await db.migrator.unsafe('DROP INDEX register.provider_account_secret_name_key')
    try {
      const a = await makeTenant(db)
      const b = await makeTenant(db)
      const shared = 'te/seller-04/openai_admin_api'
      await db.migrator`INSERT INTO mock.secret (name, material, prefix) VALUES (${shared}, 'the-shared-credential', 'sk-')`
      const first = await account(a.id, 'org-first', shared)
      const second = await account(b.id, 'org-second', shared)
      await db.migrator.unsafe(BODY)
      const rows = await db.migrator<{ id: string; secret_name: string }[]>`
        SELECT id::text, secret_name FROM register.provider_account WHERE id IN (${first}::uuid, ${second}::uuid)`
      const byId = Object.fromEntries(rows.map((r) => [r.id, r.secret_name]))
      expect(byId[first]).toBe(shared)
      expect(byId[second]).toBe(`${shared}/${second}`)
      const [copy] = await db.migrator<{ material: string }[]>`SELECT material FROM mock.secret WHERE name = ${`${shared}/${second}`}`
      expect(copy.material).toBe('the-shared-credential')
      await db.migrator.unsafe(BODY)
      const again = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM register.provider_account WHERE secret_name LIKE ${`${shared}%`}`
      expect(again[0].n).toBe(2)
    } finally {
      await db.migrator.unsafe(BODY)
    }
    const [idx] = await db.admin<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_indexes WHERE indexname = 'provider_account_secret_name_key'`
    expect(idx.n).toBe(1)
  })
})

describe('the connect flow moves the pointer as app_staff', () => {
  it('sets the new name and answers the one it replaced', async () => {
    const t = await makeTenant(db)
    const live = 'te/sec047move/openai_admin_api/1b4e28ba-2fa1-11d2-883f-0016d3cca427'
    const next = 'te/sec047move/openai_admin_api/6fa459ea-ee8a-3ca4-894e-db77e160355e'
    const id = await account(t.id, 'org-move', live)
    const moved = await db.as('app_staff', {}, async (tx) =>
      tx<{ previous: string | null }[]>`
        with prev as (select secret_name from register.provider_account where id = ${id}::uuid for update)
        update register.provider_account p set secret_name = ${next}
          from prev where p.id = ${id}::uuid
        returning prev.secret_name as previous`,
    )
    expect(moved).toEqual([{ previous: live }])
    const [now] = await db.migrator<{ secret_name: string }[]>`SELECT secret_name FROM register.provider_account WHERE id = ${id}::uuid`
    expect(now.secret_name).toBe(next)
  })
})
