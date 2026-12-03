/* SECURITY-R1 SEC-048 — a production process refuses to start on a weak environment, and the
   development conveniences refuse production.

     · bootEnvProblems / assertBootEnv (lib/env/secret.ts, called by instrumentation.ts):
       missing, short, placeholder or shared secrets, an http base URL, the demo clock, and (production
       only) the all-mock two-step switch;
     · lib/clock.ts: MOCK_CLOCK never pins the clock of a production process;
     · db/seed/index.ts: the seed refuses production without CONFIRM_SEED_PRODUCTION=1;
     · lib/report/token.ts: no empty-pepper fallback, and seeded links are keyed by the pepper;
     · lib/db/migrate.ts: the postgres/postgres superuser is assumed on loopback only;
     · .env.example ships every secret blank and names the new ones.

   "Production" is `APP_ENV ?? NODE_ENV` throughout: the e2e run is `next start`
   (NODE_ENV=production) with APP_ENV=dev and must keep working. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { assertSeedAllowed, SeedRefusedInProductionError } from '@/db/seed/index'
import { FixedClock, clock, resetClockProvider, setClockProvider } from '@/lib/clock'
import { isLoopbackUrl, superuserUrl } from '@/lib/db/migrate'
import { BOOT_SECRETS, assertBootEnv, bootEnvProblems, isProductionEnv } from '@/lib/env/secret'
import { hashReportToken, isWellFormedToken, pepper, seedReportToken } from '@/lib/report/token'

const S = (c: string) => c.repeat(64)
const GOOD: Record<string, string> = {
  NODE_ENV: 'production',
  BETTER_AUTH_SECRET: S('a'),
  REPORT_TOKEN_PEPPER: S('b'),
  CRON_SECRET: S('c'),
  UBO_NAME_KEY: S('d'),
  BETTER_AUTH_URL: 'https://app.exchangeof.ai',
  NEXT_PUBLIC_APP_URL: 'https://app.exchangeof.ai',
}

describe('the production boot check', () => {
  it('passes a complete production environment', () => {
    expect(bootEnvProblems(GOOD)).toEqual([])
    expect(() => assertBootEnv(GOOD)).not.toThrow()
  })

  it('checks nothing outside production — the e2e run (NODE_ENV=production, APP_ENV=dev) included', () => {
    expect(isProductionEnv({ NODE_ENV: 'production', APP_ENV: 'dev' })).toBe(false)
    expect(bootEnvProblems({ NODE_ENV: 'production', APP_ENV: 'dev', MOCK_CLOCK: '1' })).toEqual([])
    expect(bootEnvProblems({ NODE_ENV: 'development' })).toEqual([])
    expect(isProductionEnv({ NODE_ENV: 'development', APP_ENV: 'production' })).toBe(true)
  })

  it.each(BOOT_SECRETS)('refuses a missing, short or placeholder %s — and names it, never its value', (name) => {
    for (const bad of [undefined, '', 'short', 'change-me', 'change-me-32-bytes-hex', 'development-only-secret-not-for-production']) {
      const env = { ...GOOD, [name]: bad }
      const problems = bootEnvProblems(env)
      expect(problems.some((p) => p.startsWith(name))).toBe(true)
      expect(() => assertBootEnv(env)).toThrow(name)
      if (bad) expect(problems.join(' ')).not.toContain(bad === 'short' ? 'short,' : bad)
    }
  })

  it('refuses two secrets that are the same value', () => {
    const problems = bootEnvProblems({ ...GOOD, CRON_SECRET: GOOD.BETTER_AUTH_SECRET })
    expect(problems).toEqual(['BETTER_AUTH_SECRET and CRON_SECRET hold the same value; each secret must be its own'])
  })

  it('refuses an http (or unparseable) base URL', () => {
    expect(bootEnvProblems({ ...GOOD, BETTER_AUTH_URL: 'http://app.exchangeof.ai' })).toEqual(['BETTER_AUTH_URL must be an https URL in production'])
    expect(bootEnvProblems({ ...GOOD, BETTER_AUTH_URL: undefined as unknown as string })).toEqual(['BETTER_AUTH_URL must be an https URL in production'])
    expect(bootEnvProblems({ ...GOOD, NEXT_PUBLIC_APP_URL: 'http://localhost:3000' })).toEqual(['NEXT_PUBLIC_APP_URL must be an https URL in production'])
  })

  it('refuses the demo clock', () => {
    expect(bootEnvProblems({ ...GOOD, MOCK_CLOCK: '1' })).toEqual(['MOCK_CLOCK=1 pins the business clock and is refused in production'])
  })

  it('refuses the all-mock two-step switch in production, at any value; staging boots with it (FREE-STACK P5)', () => {
    const refused = ['TWO_STEP_ON_ALL_MOCK is set; it turns two-step sign-in off in staging only and is refused in production']
    for (const v of ['off', 'on', 'OFF', ' ']) expect(bootEnvProblems({ ...GOOD, TWO_STEP_ON_ALL_MOCK: v }), v).toEqual(refused)
    expect(bootEnvProblems({ ...GOOD, APP_ENV: 'production', TWO_STEP_ON_ALL_MOCK: 'off' })).toEqual(refused)
    expect(() => assertBootEnv({ ...GOOD, TWO_STEP_ON_ALL_MOCK: 'off' })).toThrow('TWO_STEP_ON_ALL_MOCK')
    expect(bootEnvProblems({ ...GOOD, TWO_STEP_ON_ALL_MOCK: '' })).toEqual([])
    expect(bootEnvProblems({ ...GOOD, APP_ENV: 'staging', TWO_STEP_ON_ALL_MOCK: 'off' })).toEqual([])
  })
})

describe('lib/clock never pins a production process', () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env = { ...saved }
    resetClockProvider()
  })

  it('outside production MOCK_CLOCK + CLOCK_EPOCH pins the clock (the demo, the e2e run)', () => {
    process.env.MOCK_CLOCK = '1'
    process.env.CLOCK_EPOCH = '2026-09-14T09:00:00Z'
    process.env.APP_ENV = 'dev'
    resetClockProvider()
    expect(clock().iso()).toBe('2026-09-14T09:00:00.000Z')
    setClockProvider(() => new FixedClock('2026-10-01T00:00:00Z'))
    expect(clock().today()).toBe('2026-10-01')
  })

  it('in production the same settings leave the wall clock, and an installed override is ignored', () => {
    process.env.MOCK_CLOCK = '1'
    process.env.CLOCK_EPOCH = '2026-09-14T09:00:00Z'
    process.env.APP_ENV = 'production'
    resetClockProvider()
    expect(clock().iso()).not.toBe('2026-09-14T09:00:00.000Z')
    setClockProvider(() => new FixedClock('2020-01-01T00:00:00Z'))
    expect(clock().today()).not.toBe('2020-01-01')
  })
})

describe('the seed refuses production', () => {
  it('refuses APP_ENV/NODE_ENV production without the explicit confirmation', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'production' })).toThrow(SeedRefusedInProductionError)
    expect(() => assertSeedAllowed({ APP_ENV: 'production', NODE_ENV: 'development' })).toThrow(SeedRefusedInProductionError)
    expect(() => assertSeedAllowed({ NODE_ENV: 'production', CONFIRM_SEED_PRODUCTION: '1' })).not.toThrow()
    expect(() => assertSeedAllowed({ NODE_ENV: 'production', APP_ENV: 'dev' })).not.toThrow()
    expect(() => assertSeedAllowed({})).not.toThrow()
  })
})

describe('the report pepper and the seeded links', () => {
  it('there is no empty-pepper fallback: the pepper is never empty or a placeholder', () => {
    const p = pepper()
    expect(p.length).toBeGreaterThanOrEqual(32)
    expect(hashReportToken('x')).not.toBe(hashReportToken('x', ''))
  })

  it('a seeded link is keyed by the pepper: the public inputs alone do not derive it', () => {
    const a = seedReportToken('run-1', '20260914', S('1'))
    expect(isWellFormedToken(a)).toBe(true)
    expect(seedReportToken('run-1', '20260914', S('1'))).toBe(a)
    expect(seedReportToken('run-1', '20260914', S('2'))).not.toBe(a)
    expect(seedReportToken('run-2', '20260914', S('1'))).not.toBe(a)
  })
})

describe('the migrator never guesses a superuser off loopback', () => {
  const saved = process.env.DATABASE_SUPERUSER_URL
  afterEach(() => {
    if (saved === undefined) delete process.env.DATABASE_SUPERUSER_URL
    else process.env.DATABASE_SUPERUSER_URL = saved
  })

  it('assumes postgres/postgres on 127.0.0.1 and localhost only', () => {
    delete process.env.DATABASE_SUPERUSER_URL
    expect(isLoopbackUrl('postgres://m:m@127.0.0.1:5432/x')).toBe(true)
    expect(superuserUrl('postgres://app_migrator:m@127.0.0.1:5432/x')).toBe('postgres://postgres:postgres@127.0.0.1:5432/x')
    expect(superuserUrl('postgres://app_migrator:m@localhost:5432/x')).toBe('postgres://postgres:postgres@localhost:5432/x')
    expect(() => superuserUrl('postgres://app_migrator:m@db.example.com:5432/x')).toThrow(/DATABASE_SUPERUSER_URL/)
  })

  it('an explicit DATABASE_SUPERUSER_URL wins, pointed at the base database', () => {
    process.env.DATABASE_SUPERUSER_URL = 'postgres://root:pw@db.example.com:5432/main?sslmode=require'
    expect(superuserUrl()).toBe('postgres://root:pw@db.example.com:5432/main?sslmode=require')
    expect(superuserUrl('postgres://app_migrator:m@db.example.com:5432/clone')).toBe('postgres://root:pw@db.example.com:5432/clone?sslmode=require')
  })
})

describe('.env.example', () => {
  const text = readFileSync(join(process.cwd(), '.env.example'), 'utf8')
  const value = (name: string) => new RegExp(`^${name}=(.*)$`, 'm').exec(text)?.[1]

  it.each(BOOT_SECRETS)('ships %s blank', (name) => {
    expect(value(name)).toBe('')
  })

  it('names TRUSTED_PROXIES and CONFIRM_SEED_PRODUCTION', () => {
    expect(value('TRUSTED_PROXIES')).toBe('')
    expect(text).toMatch(/CONFIRM_SEED_PRODUCTION/)
  })
})
