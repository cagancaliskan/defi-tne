/* 0103 · session security (SECURITY-R1 SEC-011, SEC-013, SEC-014, SEC-035, SEC-065).

   Over a clone of the migrated template:
     · auth.two_factor is Better Auth's twoFactor model, one row per person, app_auth's alone;
     · the user and session stamps exist with their defaults;
     · an impersonated session can be neither extended, un-marked nor stepped up — by any role,
       whatever the clock says — while a person's own session still slides;
     · app_staff can no longer read session tokens;
     · lib/auth/client-ip.ts's canonical form is exactly what `host(value::inet)` prints, so
       an audited address reads back byte-identical and the chain hash holds. */
import { describe, expect, it } from 'vitest'

import { canonicalIp, coarsenIp } from '@/lib/auth/client-ip'
import { testDatabase } from '../helpers/db'
import { makeUser } from '../helpers/factories'

const db = testDatabase('session_security')

async function codeOf(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn()
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'unknown'
  }
}

let seq = 0
async function makeSession(userId: string, over: { impersonatedBy?: string | null; expiresAt: string; stepUpAt?: string | null }): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO auth.session (token, user_id, expires_at, impersonated_by, step_up_at)
    VALUES (${`tok-${++seq}-${userId}`}, ${userId}, ${over.expiresAt}::timestamptz, ${over.impersonatedBy ?? null}, ${over.stepUpAt ?? null}::timestamptz)
    RETURNING id
  `
  return row.id
}

async function sessionRow(id: string) {
  const [row] = await db.migrator<{ expires_at: string; impersonated_by: string | null; step_up_at: string | null }[]>`
    SELECT to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS expires_at,
           impersonated_by::text,
           to_char(step_up_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS step_up_at
      FROM auth.session WHERE id = ${id}
  `
  return row
}

describe('0103 §1 · auth.two_factor', () => {
  it("carries Better Auth's twoFactor model", async () => {
    const cols = await db.migrator<{ column_name: string; data_type: string; is_nullable: string }[]>`
      SELECT column_name, data_type, is_nullable FROM information_schema.columns
       WHERE table_schema = 'auth' AND table_name = 'two_factor' ORDER BY column_name
    `
    expect(cols.map((c) => c.column_name)).toEqual(['backup_codes', 'failed_verification_count', 'id', 'locked_until', 'secret', 'user_id', 'verified'])
  })

  it('is app_auth’s alone', async () => {
    const [p] = await db.migrator<Record<string, boolean>[]>`
      SELECT has_table_privilege('app_auth', 'auth.two_factor', 'SELECT') AND has_table_privilege('app_auth', 'auth.two_factor', 'INSERT')
               AND has_table_privilege('app_auth', 'auth.two_factor', 'UPDATE') AND has_table_privilege('app_auth', 'auth.two_factor', 'DELETE') AS auth_all,
             has_table_privilege('app_staff', 'auth.two_factor', 'SELECT, INSERT, UPDATE, DELETE') AS staff_any,
             has_table_privilege('app_regulator', 'auth.two_factor', 'SELECT, INSERT, UPDATE, DELETE') AS reg_any,
             has_table_privilege('app_tenant', 'auth.two_factor', 'SELECT, INSERT, UPDATE, DELETE') AS tenant_any,
             has_table_privilege('app_index', 'auth.two_factor', 'SELECT, INSERT, UPDATE, DELETE') AS index_any,
             has_table_privilege('app_login', 'auth.two_factor', 'SELECT, INSERT, UPDATE, DELETE') AS login_any
    `
    expect(p).toEqual({ auth_all: true, staff_any: false, reg_any: false, tenant_any: false, index_any: false, login_any: false })
    expect(await codeOf(() => db.as('app_staff', {}, (tx) => tx`SELECT secret FROM auth.two_factor`))).toBe('42501')
  })

  it('holds one row per person and goes with the person', async () => {
    const u = await makeUser(db)
    await db.migrator`INSERT INTO auth.two_factor (secret, backup_codes, user_id) VALUES ('c1', 'c2', ${u})`
    expect(await codeOf(() => db.migrator`INSERT INTO auth.two_factor (secret, backup_codes, user_id) VALUES ('c3', 'c4', ${u})`)).toBe('23505')
    const [row] = await db.migrator<{ verified: boolean; failed_verification_count: number }[]>`
      SELECT verified, failed_verification_count FROM auth.two_factor WHERE user_id = ${u}`
    expect(row).toEqual({ verified: true, failed_verification_count: 0 })
    await db.migrator`DELETE FROM auth."user" WHERE id = ${u}`
    expect(await db.migrator`SELECT 1 FROM auth.two_factor WHERE user_id = ${u}`).toHaveLength(0)
  })
})

describe('0103 §2 · the stamps', () => {
  it('adds two_factor_enabled (false) to the user and step_up_at / last_active_at (null) to the session', async () => {
    const u = await makeUser(db)
    const [user] = await db.migrator<{ two_factor_enabled: boolean }[]>`SELECT two_factor_enabled FROM auth."user" WHERE id = ${u}`
    expect(user.two_factor_enabled).toBe(false)
    const s = await makeSession(u, { expiresAt: '2026-10-01T00:00:00Z' })
    const [row] = await db.migrator<{ step_up_at: string | null; last_active_at: string | null }[]>`
      SELECT step_up_at::text AS step_up_at, last_active_at::text AS last_active_at FROM auth.session WHERE id = ${s}`
    expect(row).toEqual({ step_up_at: null, last_active_at: null })
  })
})

describe('0103 §3 · an impersonation stays what it was minted as (SEC-014)', () => {
  it('cannot be extended, un-marked or stepped up; it can still be shortened', async () => {
    const person = await makeUser(db)
    const operator = await makeUser(db)
    const s = await makeSession(person, { impersonatedBy: operator, expiresAt: '2026-09-24T13:00:00Z' })

    await db.migrator`UPDATE auth.session SET expires_at = '2026-10-01T12:00:00Z' WHERE id = ${s}`
    expect((await sessionRow(s)).expires_at).toBe('2026-09-24T13:00:00Z')

    await db.migrator`UPDATE auth.session SET impersonated_by = NULL WHERE id = ${s}`
    expect((await sessionRow(s)).impersonated_by).toBe(operator)

    await db.migrator`UPDATE auth.session SET step_up_at = '2026-09-24T12:30:00Z' WHERE id = ${s}`
    expect((await sessionRow(s)).step_up_at).toBeNull()

    await db.migrator`UPDATE auth.session SET expires_at = '2026-09-24T12:45:00Z' WHERE id = ${s}`
    expect((await sessionRow(s)).expires_at).toBe('2026-09-24T12:45:00Z')
  })

  it('is minted with no step-up whatever the insert says', async () => {
    const person = await makeUser(db)
    const operator = await makeUser(db)
    const s = await makeSession(person, { impersonatedBy: operator, expiresAt: '2026-09-24T13:00:00Z', stepUpAt: '2026-09-24T12:00:00Z' })
    expect((await sessionRow(s)).step_up_at).toBeNull()
  })

  it("leaves a person's own session alone: it slides and records its step-up", async () => {
    const person = await makeUser(db)
    const s = await makeSession(person, { expiresAt: '2026-09-24T13:00:00Z' })
    await db.migrator`UPDATE auth.session SET expires_at = '2026-10-01T12:00:00Z', step_up_at = '2026-09-24T12:30:00Z' WHERE id = ${s}`
    const row = await sessionRow(s)
    expect(row.expires_at).toBe('2026-10-01T12:00:00Z')
    expect(row.step_up_at).toBe('2026-09-24T12:30:00Z')
  })
})

describe('0103 §4 · session tokens are app_auth’s alone (SEC-065)', () => {
  it('app_staff can no longer read auth.session', async () => {
    const [p] = await db.migrator<{ staff_any: boolean; reg_any: boolean; auth_all: boolean }[]>`
      SELECT has_table_privilege('app_staff', 'auth.session', 'SELECT, INSERT, UPDATE, DELETE') AS staff_any,
             has_table_privilege('app_regulator', 'auth.session', 'SELECT, INSERT, UPDATE, DELETE') AS reg_any,
             has_table_privilege('app_auth', 'auth.session', 'SELECT') AS auth_all
    `
    expect(p).toEqual({ staff_any: false, reg_any: false, auth_all: true })
    expect(await codeOf(() => db.as('app_staff', {}, (tx) => tx`SELECT token FROM auth.session LIMIT 1`))).toBe('42501')
  })
})

describe('lib/auth/client-ip canonical form = host(value::inet) (SEC-013)', () => {
  const INPUTS = [
    '1.2.3.4',
    '203.0.113.77',
    '2001:DB8:0:0::1',
    '2001:db8:0:0:1:0:0:1',
    '2001:db8:0:1:1:1:1:1',
    '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
    'fe80::1',
    '::1',
    '::',
    '1::',
    '::ffff:1.2.3.4',
    '::ffff:102:304',
    '::1.2.3.4',
    '64:ff9b::192.0.2.33',
  ]

  it('prints every canonical and coarsened address exactly as Postgres does', async () => {
    const values = INPUTS.flatMap((v) => [canonicalIp(v), coarsenIp(v)]).filter((v): v is string => v !== null)
    expect(values.length).toBe(INPUTS.length * 2)
    const rows = await db.migrator<{ v: string; host: string }[]>`
      SELECT v, host(v::inet) AS host FROM unnest(${values}::text[]) AS v
    `
    for (const r of rows) expect(r.host, r.v).toBe(r.v)
  })
})
