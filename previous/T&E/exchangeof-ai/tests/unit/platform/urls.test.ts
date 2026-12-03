/* lib/db/urls.ts — which URL each connection opens (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13;
   CONNECT LIST row 1): the Docker-local URLs untouched; verify-full and no libpq-only parameter off loopback; Neon's
   pooled endpoint for the runtime and Better Auth, the direct one for the migrator and the admin; a Vercel preview
   built from PGHOST* with the app's own roles, never the branch owner's DATABASE_URL; the owner refused as a runtime
   connection in the hardened tiers; and no error message that carries a URL or a password. */
import { describe, expect, it } from 'vitest'

import { DatabaseUrlError, databaseUrl, isNeonHost, neonEndpoint, normaliseDatabaseUrl, poolOptions, resolveDatabaseUrl } from '@/lib/db/urls'

const LOCAL = {
  DATABASE_URL: 'postgres://app_login:app_login@127.0.0.1:5432/exchangeof_ai?sslmode=disable',
  DATABASE_AUTH_URL: 'postgres://app_auth:app_auth@127.0.0.1:5432/exchangeof_ai?sslmode=disable',
  DATABASE_MIGRATOR_URL: 'postgres://app_migrator:app_migrator@127.0.0.1:5432/exchangeof_ai?sslmode=disable',
}
const POOLED = 'ep-cool-river-a1b2c3d4-pooler.eu-central-1.aws.neon.tech'
const DIRECT = 'ep-cool-river-a1b2c3d4.eu-central-1.aws.neon.tech'
const PW = { DB_PASSWORD_APP_LOGIN: 'login-password-0123456789abcdef0123', DB_PASSWORD_APP_AUTH: 'auth-password-0123456789abcdef01234', DB_PASSWORD_APP_MIGRATOR: 'migrator-password-0123456789abcdef0' }

const params = (url: string) => new URL(url).searchParams

describe('the local path is left exactly as written', () => {
  it('returns the Docker-local URLs unchanged, sslmode=disable included', () => {
    expect(databaseUrl('runtime', LOCAL)).toBe(LOCAL.DATABASE_URL)
    expect(databaseUrl('auth', LOCAL)).toBe(LOCAL.DATABASE_AUTH_URL)
    expect(databaseUrl('migrator', LOCAL)).toBe(LOCAL.DATABASE_MIGRATOR_URL)
  })

  it('a developer shell PGHOST never wins over .env', () => {
    expect(databaseUrl('runtime', { ...LOCAL, PGHOST: 'localhost' })).toBe(LOCAL.DATABASE_URL)
  })

  it('names the variable, never a value, when nothing names the connection', () => {
    expect(() => databaseUrl('runtime', {})).toThrow(/DATABASE_URL/)
    expect(resolveDatabaseUrl('admin', LOCAL)).toBeUndefined()
  })
})

describe('a hosted URL', () => {
  it('is verify-full whatever it said, and loses the libpq-only parameters postgres.js would send as settings', () => {
    const neon = `postgres://app_login:pw@${POOLED}/neondb?sslmode=require&channel_binding=require`
    const out = normaliseDatabaseUrl(neon, 'runtime')
    expect(params(out).get('sslmode')).toBe('verify-full')
    expect(params(out).has('channel_binding')).toBe(false)
    expect(params(normaliseDatabaseUrl('postgres://u:p@db.example.com/x?sslmode=disable', 'runtime')).get('sslmode')).toBe('verify-full')
  })

  it('takes the pooled Neon endpoint for the runtime and Better Auth, the direct one for the migrator and the admin', () => {
    expect(isNeonHost(POOLED)).toBe(true)
    expect(isNeonHost('db.example.com')).toBe(false)
    expect(neonEndpoint(DIRECT, true)).toBe(POOLED)
    expect(neonEndpoint(POOLED, false)).toBe(DIRECT)
    expect(neonEndpoint('db.example.com', true)).toBe('db.example.com')
    expect(new URL(normaliseDatabaseUrl(`postgres://app_login:pw@${DIRECT}/neondb`, 'runtime')).hostname).toBe(POOLED)
    expect(new URL(normaliseDatabaseUrl(`postgres://app_migrator:pw@${POOLED}/neondb`, 'migrator')).hostname).toBe(DIRECT)
    expect(new URL(normaliseDatabaseUrl(`postgres://owner:pw@${POOLED}/neondb`, 'admin')).hostname).toBe(DIRECT)
  })

  it('keeps the user, the password and the database', () => {
    const u = new URL(normaliseDatabaseUrl(`postgres://app_auth:s%40cret@${POOLED}/neondb`, 'auth'))
    expect([u.username, u.password, u.pathname]).toEqual(['app_auth', 's%40cret', '/neondb'])
  })

  it('refuses something that is not a postgres URL, by variable name', () => {
    expect(() => normaliseDatabaseUrl('mysql://u:p@h/x', 'runtime')).toThrow(DatabaseUrlError)
    expect(() => normaliseDatabaseUrl('not a url', 'runtime')).toThrow(/DATABASE_URL/)
  })
})

describe('a Neon preview branch (PGHOST*)', () => {
  const owner = `postgres://neondb_owner:owner-secret@${POOLED}/neondb?sslmode=require`
  const preview = { VERCEL_ENV: 'preview', PGHOST: POOLED, PGHOST_UNPOOLED: DIRECT, PGDATABASE: 'neondb', DATABASE_URL: owner, ...PW }

  it("builds the runtime, auth and migrator URLs from PGHOST* and the app's roles, never the owner's DATABASE_URL", () => {
    const runtime = new URL(databaseUrl('runtime', preview))
    expect([runtime.username, runtime.hostname, runtime.pathname]).toEqual(['app_login', POOLED, '/neondb'])
    expect(decodeURIComponent(runtime.password)).toBe(PW.DB_PASSWORD_APP_LOGIN)
    expect(new URL(databaseUrl('auth', preview)).username).toBe('app_auth')
    const migrator = new URL(databaseUrl('migrator', preview))
    expect([migrator.username, migrator.hostname]).toEqual(['app_migrator', DIRECT])
    expect(resolveDatabaseUrl('runtime', preview)?.source).toBe('neon_branch')
    expect(databaseUrl('runtime', preview)).not.toContain('owner-secret')
  })

  it('derives the direct host from the pooled one when PGHOST_UNPOOLED is missing', () => {
    expect(new URL(databaseUrl('migrator', { ...preview, PGHOST_UNPOOLED: '' })).hostname).toBe(DIRECT)
  })

  it('refuses a derived URL without its password, naming the variable', () => {
    expect(() => databaseUrl('runtime', { ...preview, DB_PASSWORD_APP_LOGIN: '' })).toThrow(/DB_PASSWORD_APP_LOGIN/)
  })
})

describe('the owner is never a runtime connection', () => {
  const hosted = { DATABASE_URL: `postgres://neondb_owner:owner-secret@${POOLED}/neondb`, DATABASE_AUTH_URL: `postgres://app_auth:pw@${POOLED}/neondb` }

  it('in staging and production, a runtime or auth URL that is not app_login / app_auth is refused — without the URL in the message', () => {
    for (const APP_ENV of ['staging', 'production']) {
      let err: unknown
      try {
        databaseUrl('runtime', { ...hosted, APP_ENV })
      } catch (e) {
        err = e
      }
      expect(err).toBeInstanceOf(DatabaseUrlError)
      expect((err as DatabaseUrlError).reason).toBe('wrong_role')
      expect((err as Error).message).toMatch(/DATABASE_URL/)
      expect((err as Error).message).not.toMatch(/owner-secret|neondb_owner|neon\.tech/)
      expect(new URL(databaseUrl('auth', { ...hosted, APP_ENV })).username).toBe('app_auth')
    }
  })

  it('the dev tier keeps what .env says', () => {
    expect(() => databaseUrl('runtime', { ...hosted, APP_ENV: 'dev' })).not.toThrow()
  })
})

describe('pool sizes', () => {
  it('defaults to 10 / 5 / 3 and a 20 s idle timeout, as before', () => {
    expect(poolOptions('runtime', {})).toEqual({ max: 10, idle_timeout: 20, max_lifetime: null })
    expect(poolOptions('auth', {}).max).toBe(5)
    expect(poolOptions('migrator', {}).max).toBe(3)
  })

  it('takes DB_POOL_MAX for the runtime and half of it for Better Auth, and refuses nonsense by name', () => {
    expect(poolOptions('runtime', { DB_POOL_MAX: '4' }).max).toBe(4)
    expect(poolOptions('auth', { DB_POOL_MAX: '4' }).max).toBe(2)
    expect(() => poolOptions('runtime', { DB_POOL_MAX: 'lots' })).toThrow(/DB_POOL_MAX/)
    expect(() => poolOptions('runtime', { DB_POOL_MAX: '0' })).toThrow(/DB_POOL_MAX/)
  })

  it('on Vercel releases idle connections after 5 s and none lives past 5 minutes', () => {
    expect(poolOptions('runtime', { VERCEL: '1' })).toMatchObject({ idle_timeout: 5, max_lifetime: 300 })
  })
})
