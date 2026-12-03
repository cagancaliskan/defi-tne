/* 1302 ops.secret_envelope — the secret store's ciphertext, and its only doors (Round 4 · Part 3 · Stage A, lane L7;
   ADR-0017 §3 decision 9; CONNECT LIST row 5).

     1  NO SELECT — no runtime role (app_login, app_tenant, app_staff, app_compliance, app_index, app_regulator, app_auth)
        holds any privilege on the table, and a SELECT as staff or the regulator is 42501; RLS is on, forced, and the
        only policy is the migrator's (the owner the doors run as);
     2  THE DOORS — ops.secret_write/read/exists/revoke are executable by app_staff alone;
     3  THE REAL STORE (adapters/real/aws/secret-store.ts, sealing with the local dev wrapper; KMS is stage C):
        put → the table holds ciphertext, never the value; withSecret hands the value to a callback only; the bytes moved
        under another name do not open; an open CB7 halt refuses BEFORE the read; revoke shreds every byte and a revoked
        name is unknown; writing it again brings it back as a rotation; a malformed name is refused by the CHECK.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before they are imported (the
   tests/db/compliance-jobs.test.ts pattern). */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'secret_envelope'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    // A database error reaches the store through drizzle, which may carry the driver's error as its cause.
    const err = e as { code?: string; name?: string; cause?: { code?: string } }
    return err.code ?? err.cause?.code ?? err.name ?? 'error'
  }
}

const RUNTIME = ['app_login', 'app_tenant', 'app_staff', 'app_compliance', 'app_index', 'app_regulator', 'app_auth']
const DOORS = ['ops.secret_write(text,text,text,bytea,bytea,bytea,bytea)', 'ops.secret_read(text)', 'ops.secret_exists(text)', 'ops.secret_revoke(text)']
const DEV = { APP_ENV: 'dev', OUTBOX_SEAL_KEY: 'k'.repeat(64), BETTER_AUTH_SECRET: 'b'.repeat(64) }
const NAME = 'te/acme/anthropic_admin/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const VALUE = 'sk-ant-admin01-THIS-IS-A-TEST-VALUE'

let store: import('@/adapters/types').SecretStore

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  const { createKmsSecretStore } = await import('@/adapters/real/aws/secret-store')
  const { localKeyWrapper } = await import('@/lib/crypto/envelope')
  store = createKmsSecretStore({ wrapper: () => localKeyWrapper(DEV) })
})

describe('1 · no runtime role can read the table', () => {
  it('holds no privilege of any kind for any runtime role', async () => {
    const rows = await db.admin<{ role: string; any: boolean }[]>`
      SELECT r AS role, has_table_privilege(r, 'ops.secret_envelope', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS any
        FROM unnest(${RUNTIME}::text[]) AS r`
    expect(rows.filter((r) => r.any).map((r) => r.role)).toEqual([])
    const cols = await db.admin<{ n: number }[]>`
      SELECT count(*)::int AS n FROM information_schema.column_privileges
       WHERE table_schema = 'ops' AND table_name = 'secret_envelope' AND grantee = ANY (${RUNTIME})`
    expect(cols[0]!.n).toBe(0)
  })

  it('refuses a SELECT as staff, compliance, the regulator and a tenant (42501)', async () => {
    for (const role of ['app_staff', 'app_compliance', 'app_regulator', 'app_tenant'] as const) {
      expect(await failure(db.as(role, {}, (tx) => tx`SELECT * FROM ops.secret_envelope`)), role).toBe('42501')
    }
  })

  it('has RLS forced with the migrator\'s policy alone', async () => {
    const [t] = await db.admin<{ rls: boolean; forced: boolean; policies: string[] }[]>`
      SELECT c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
             coalesce((SELECT array_agg(p.polname::text ORDER BY p.polname) FROM pg_policy p WHERE p.polrelid = c.oid), '{}') AS policies
        FROM pg_class c WHERE c.oid = 'ops.secret_envelope'::regclass`
    expect(t).toEqual({ rls: true, forced: true, policies: ['migrator_all'] })
  })
})

describe('2 · the doors are app_staff\'s alone', () => {
  it.each(DOORS)('%s', async (fn) => {
    const rows = await db.admin<{ role: string; exec: boolean }[]>`
      SELECT r AS role, has_function_privilege(r, ${fn}::regprocedure, 'EXECUTE') AS exec FROM unnest(${[...RUNTIME, 'public']}::text[]) AS r`
    // app_compliance inherits app_staff (db/roles.sql); app_login holds no inherited privilege (SEC-055).
    expect(rows.filter((r) => r.exec).map((r) => r.role).sort()).toEqual(['app_compliance', 'app_staff'])
  })

  it('a tenant, the index and the regulator cannot call them (42501)', async () => {
    for (const role of ['app_tenant', 'app_index', 'app_regulator'] as const) {
      expect(await failure(db.as(role, {}, (tx) => tx`SELECT * FROM ops.secret_read(${NAME})`)), role).toBe('42501')
      expect(await failure(db.as(role, {}, (tx) => tx`SELECT ops.secret_revoke(${NAME})`)), role).toBe('42501')
    }
  })
})

describe('3 · the real store over the doors', () => {
  it('seals before the database: the table holds ciphertext, never the value', async () => {
    await store.put(NAME, VALUE)
    expect(await store.exists(NAME)).toBe(true)
    const [row] = await db.migrator<{ kek_mode: string; kms_key_id: string; ciphertext: Buffer; wrapped_dek: Buffer; iv: Buffer; auth_tag: Buffer }[]>`
      SELECT kek_mode, kms_key_id, ciphertext, wrapped_dek, iv, auth_tag FROM ops.secret_envelope WHERE secret_name = ${NAME}`
    expect(row!.kek_mode).toBe('local')
    expect(row!.kms_key_id).toMatch(/^local:OUTBOX_SEAL_KEY:[0-9a-f]{8}$/)
    expect(row!.iv.byteLength).toBe(12)
    expect(row!.auth_tag.byteLength).toBe(16)
    for (const b of [row!.ciphertext, row!.wrapped_dek]) expect(b.toString('latin1')).not.toContain('sk-ant')
  })

  it('hands the value to the callback only', async () => {
    let seen = ''
    const out = await store.withSecret(NAME, async (v) => {
      seen = v
      return v.length
    })
    expect(seen).toBe(VALUE)
    expect(out).toBe(VALUE.length)
  })

  it('does not open the bytes under another name (the context binds the name)', async () => {
    const other = 'te/evil/anthropic_admin'
    await db.migrator`
      INSERT INTO ops.secret_envelope (secret_name, kek_mode, kms_key_id, wrapped_dek, iv, auth_tag, ciphertext)
      SELECT ${other}, kek_mode, kms_key_id, wrapped_dek, iv, auth_tag, ciphertext FROM ops.secret_envelope WHERE secret_name = ${NAME}`
    expect(await failure(store.withSecret(other, async (v) => v))).toBe('envelope_open_failed')
  })

  it('revoke shreds every byte; a revoked name is unknown; writing it again is a rotation', async () => {
    await store.revoke(NAME)
    const [gone] = await db.migrator<{ bytes: boolean; revoked: boolean }[]>`
      SELECT (wrapped_dek IS NULL AND iv IS NULL AND auth_tag IS NULL AND ciphertext IS NULL) AS bytes, revoked_at IS NOT NULL AS revoked
        FROM ops.secret_envelope WHERE secret_name = ${NAME}`
    expect(gone).toEqual({ bytes: true, revoked: true })
    expect(await store.exists(NAME)).toBe(false)
    expect(await failure(store.withSecret(NAME, async (v) => v))).toBe('secret_not_found')
    const read = await db.as('app_staff', {}, (tx) => tx`SELECT * FROM ops.secret_read(${NAME})`)
    expect(read).toHaveLength(0)

    await store.put(NAME, 'sk-ant-admin01-ROTATED')
    expect(await store.withSecret(NAME, async (v) => v)).toBe('sk-ant-admin01-ROTATED')
    const [back] = await db.migrator<{ rotated: boolean; revoked: boolean }[]>`
      SELECT rotated_at IS NOT NULL AS rotated, revoked_at IS NOT NULL AS revoked FROM ops.secret_envelope WHERE secret_name = ${NAME}`
    expect(back).toEqual({ rotated: true, revoked: false })
  })

  it('refuses a name that is not te/<tenantSlug>/<adapter>[/<attempt>] (the CHECK)', async () => {
    expect(await failure(store.put('../../etc/passwd', 'x'))).toBe('23514')
    expect(await failure(store.put('te/Acme/anthropic', 'x'))).toBe('23514')
    expect(await store.exists('te/nobody/anthropic')).toBe(false)
    expect(await failure(store.withSecret('te/nobody/anthropic', async (v) => v))).toBe('secret_not_found')
  })

  // Last: a halt is restored only through a four-eyes action (0011 `halt_restore_needs_four_eyes`), so it stays open.
  it('refuses while a CB7 halt is open — before the read', async () => {
    const officer = await makeUser(db)
    await db.migrator`
      INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger) VALUES ('secret_reads'::ops.halt_scope, NULL, ${officer}, 'exhibit')`
    let called = false
    const e = await store.withSecret(NAME, async () => {
      called = true
      return 1
    }).catch((x: unknown) => x)
    expect(e).toMatchObject({ code: 'halt_open', scope: 'secret_reads' })
    expect(called).toBe(false)
  })
})
