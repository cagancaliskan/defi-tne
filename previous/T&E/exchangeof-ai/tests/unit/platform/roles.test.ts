/* The role passwords and the admin connection (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; CONNECT
   LIST row 1). db/roles.sql names no password; lib/db/migrate.ts sets the three login roles' passwords from
   DB_PASSWORD_APP_{LOGIN,AUTH,MIGRATOR} as SCRAM-SHA-256 verifiers, keeps the role name on a loopback database when a
   variable is unset, and refuses a missing or weak one anywhere else — before any statement runs. The admin connection
   is DATABASE_SUPERUSER_URL (local), else DATABASE_ADMIN_URL on the same server (hosted), else the compose superuser on
   loopback only. */
import { createHash, createHmac, pbkdf2Sync } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { adminUrl, isWeakRolePassword, rolePasswords, rolePasswordStatements, ROLE_PASSWORDS, scramVerifier, WeakRolePasswordError } from '@/lib/db/migrate'

const STRONG = {
  DB_PASSWORD_APP_LOGIN: 'f3a9c1d27e5b48a6904c1d2e3f4a5b6c7d8e9f00',
  DB_PASSWORD_APP_AUTH: '0a1b2c3d4e5f60718293a4b5c6d7e8f9a0b1c2d3',
  DB_PASSWORD_APP_MIGRATOR: '9f8e7d6c5b4a39281706f5e4d3c2b1a0ffeeddcc',
}

describe('db/roles.sql carries no password', () => {
  it('creates and alters the login roles without one', () => {
    const sql = readFileSync(join(process.cwd(), 'db', 'roles.sql'), 'utf8').replace(/--[^\n]*/g, '')
    expect(sql).not.toMatch(/PASSWORD/i)
    expect(sql).toMatch(/CREATE ROLE %I LOGIN'/)
  })
})

describe('which password each login role gets', () => {
  it('names the three login roles and their variables', () => {
    expect(ROLE_PASSWORDS.map((r) => [r.role, r.variable])).toEqual([
      ['app_login', 'DB_PASSWORD_APP_LOGIN'],
      ['app_auth', 'DB_PASSWORD_APP_AUTH'],
      ['app_migrator', 'DB_PASSWORD_APP_MIGRATOR'],
    ])
  })

  it('on loopback, an unset variable keeps the role name (the Docker-local convention) and a set one is used as given', () => {
    expect(rolePasswords(true, {})).toEqual([
      { role: 'app_login', password: 'app_login' },
      { role: 'app_auth', password: 'app_auth' },
      { role: 'app_migrator', password: 'app_migrator' },
    ])
    expect(rolePasswords(true, { DB_PASSWORD_APP_LOGIN: 'short' })[0]).toEqual({ role: 'app_login', password: 'short' })
  })

  it('off loopback, refuses a missing, short, placeholder or role-named password by variable name', () => {
    expect(rolePasswords(false, STRONG).map((r) => r.password)).toEqual(Object.values(STRONG))
    const refusal = (env: Record<string, string>) => {
      try {
        rolePasswords(false, env)
        return null
      } catch (e) {
        return e as WeakRolePasswordError
      }
    }
    expect(refusal({ ...STRONG, DB_PASSWORD_APP_AUTH: '' })).toMatchObject({ variable: 'DB_PASSWORD_APP_AUTH', reason: 'missing' })
    expect(refusal({ ...STRONG, DB_PASSWORD_APP_LOGIN: 'app_login' })).toMatchObject({ variable: 'DB_PASSWORD_APP_LOGIN', reason: 'weak' })
    expect(refusal({ ...STRONG, DB_PASSWORD_APP_LOGIN: 'tooshort-0123456789' })).toMatchObject({ reason: 'weak' })
    expect(refusal({ ...STRONG, DB_PASSWORD_APP_MIGRATOR: 'change-me-32-bytes-hex' })).toMatchObject({ reason: 'weak' })
    expect(refusal({ ...STRONG, DB_PASSWORD_APP_MIGRATOR: 'xx-APP_MIGRATOR-0123456789abcdef0123456789' })).toMatchObject({ reason: 'weak' })
    const err = refusal({ ...STRONG, DB_PASSWORD_APP_LOGIN: 'weak-secret-value' })
    expect(err?.message).not.toContain('weak-secret-value')
  })

  it('isWeakRolePassword: 32 characters or more, no placeholder, not the role name inside', () => {
    expect(isWeakRolePassword('app_login', undefined)).toBe(true)
    expect(isWeakRolePassword('app_login', STRONG.DB_PASSWORD_APP_LOGIN)).toBe(false)
    expect(isWeakRolePassword('app_login', `${STRONG.DB_PASSWORD_APP_LOGIN}app_login`)).toBe(true)
  })
})

describe('the password is sent as a SCRAM-SHA-256 verifier, never as text', () => {
  it('has PostgreSQL\'s stored shape and verifies the password it was made from', () => {
    const salt = Buffer.from('0123456789abcdef')
    const v = scramVerifier('pencil', salt, 4096)
    const m = /^SCRAM-SHA-256\$(\d+):([^$]+)\$([^:]+):(.+)$/.exec(v)
    expect(m).not.toBeNull()
    const [, iter, saltB64, stored, server] = m!
    expect(Number(iter)).toBe(4096)
    expect(Buffer.from(saltB64!, 'base64').equals(salt)).toBe(true)
    const salted = pbkdf2Sync('pencil', salt, 4096, 32, 'sha256')
    const clientKey = createHmac('sha256', salted).update('Client Key').digest()
    expect(createHash('sha256').update(clientKey).digest('base64')).toBe(stored)
    expect(createHmac('sha256', salted).update('Server Key').digest('base64')).toBe(server)
    expect(scramVerifier('pencil2', salt, 4096)).not.toBe(v)
  })

  it('a fresh salt every time, and printable ASCII only', () => {
    expect(scramVerifier('same')).not.toBe(scramVerifier('same'))
    expect(() => scramVerifier('şifre-with-a-non-ascii-letter')).toThrow(/printable ASCII/)
  })

  it('the ALTER ROLE statements carry the verifiers and no password text', () => {
    const statements = rolePasswordStatements(false, STRONG)
    expect(statements).toHaveLength(3)
    for (const s of statements) expect(s).toMatch(/^ALTER ROLE app_(login|auth|migrator) PASSWORD 'SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+'$/)
    for (const pw of Object.values(STRONG)) expect(statements.join('\n')).not.toContain(pw)
  })

  it('on Neon the password goes as a quoted literal (its control plane refuses a verifier), still judged first', () => {
    const statements = rolePasswordStatements(false, STRONG, true)
    expect(statements).toEqual([
      `ALTER ROLE app_login PASSWORD '${STRONG.DB_PASSWORD_APP_LOGIN}'`,
      `ALTER ROLE app_auth PASSWORD '${STRONG.DB_PASSWORD_APP_AUTH}'`,
      `ALTER ROLE app_migrator PASSWORD '${STRONG.DB_PASSWORD_APP_MIGRATOR}'`,
    ])
    const quoted = { ...STRONG, DB_PASSWORD_APP_LOGIN: `${STRONG.DB_PASSWORD_APP_LOGIN}'; DROP ROLE app_auth; --` }
    expect(rolePasswordStatements(false, quoted, true)[0]).toBe(`ALTER ROLE app_login PASSWORD '${STRONG.DB_PASSWORD_APP_LOGIN}''; DROP ROLE app_auth; --'`)
    expect(() => rolePasswordStatements(false, { ...STRONG, DB_PASSWORD_APP_AUTH: 'short' }, true)).toThrow(WeakRolePasswordError)
    expect(() => rolePasswordStatements(false, { ...STRONG, DB_PASSWORD_APP_AUTH: `${STRONG.DB_PASSWORD_APP_AUTH}ş` }, true)).toThrow(/printable ASCII/)
  })
})

describe('the admin connection', () => {
  const NAMES = ['DATABASE_SUPERUSER_URL', 'DATABASE_ADMIN_URL', 'DATABASE_MIGRATOR_URL'] as const
  const saved: Partial<Record<(typeof NAMES)[number], string | undefined>> = {}
  beforeEach(() => {
    for (const n of NAMES) {
      saved[n] = process.env[n]
      delete process.env[n]
    }
  })
  afterEach(() => {
    for (const n of NAMES) {
      if (saved[n] === undefined) delete process.env[n]
      else process.env[n] = saved[n]
    }
  })
  const NEON_POOLED = 'ep-quiet-sea-a1b2c3d4-pooler.eu-central-1.aws.neon.tech'
  const NEON_DIRECT = 'ep-quiet-sea-a1b2c3d4.eu-central-1.aws.neon.tech'

  it('the local path is unchanged: the compose superuser on loopback, DATABASE_SUPERUSER_URL when set', () => {
    expect(adminUrl('postgres://app_migrator:m@127.0.0.1:5432/x')).toBe('postgres://postgres:postgres@127.0.0.1:5432/x')
    process.env.DATABASE_SUPERUSER_URL = 'postgres://root:pw@127.0.0.1:5432/main'
    expect(adminUrl('postgres://app_migrator:m@127.0.0.1:5432/clone')).toBe('postgres://root:pw@127.0.0.1:5432/clone')
  })

  it('the hosted path: DATABASE_ADMIN_URL on the same server, pointed at the target database, direct and verify-full', () => {
    process.env.DATABASE_ADMIN_URL = `postgres://neondb_owner:pw@${NEON_POOLED}/neondb?sslmode=require&channel_binding=require`
    const u = new URL(adminUrl(`postgres://app_migrator:m@${NEON_DIRECT}/neondb`))
    expect([u.username, u.hostname, u.pathname, u.searchParams.get('sslmode'), u.searchParams.has('channel_binding')]).toEqual(['neondb_owner', NEON_DIRECT, '/neondb', 'verify-full', false])
  })

  it('a DATABASE_ADMIN_URL on another server is never used: a loopback target keeps the compose superuser, a remote one is refused', () => {
    process.env.DATABASE_ADMIN_URL = `postgres://neondb_owner:pw@${NEON_POOLED}/neondb`
    expect(adminUrl('postgres://app_migrator:m@127.0.0.1:5432/x')).toBe('postgres://postgres:postgres@127.0.0.1:5432/x')
    expect(() => adminUrl('postgres://app_migrator:m@db.example.com:5432/x')).toThrow(/DATABASE_ADMIN_URL/)
  })

  it('an empty value is unset (.env.example ships them empty)', () => {
    process.env.DATABASE_ADMIN_URL = ''
    process.env.DATABASE_SUPERUSER_URL = '  '
    expect(adminUrl('postgres://app_migrator:m@localhost:5432/x')).toBe('postgres://postgres:postgres@localhost:5432/x')
  })
})
