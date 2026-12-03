/* The hosted reset's guards (FREE-STACK P7; the founder, 19 Oct 2026: a full reset before each meeting, strangers'
   contact and waitlist rows exported first), the outside-the-repository rule its export and the books share
   (scripts/lib/outside-repo.ts, P6), and the seed's own refusals off this machine (db/seed/index.ts assertSeedTarget,
   P6 and P8). No database, no network: every refusal is judged before a connection would open. */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), authSql: () => ({}), migratorSql: () => ({}), closeDb: async () => {} }))

const { exportFileName, HostedResetRefusedError, parseResetArgs, planHostedReset, targetOf } = await import('../../../scripts/reset-hosted')
const { InsideRepositoryError, isWithin, outsideRepository, overlaps, realpathNearest } = await import('../../../scripts/lib/outside-repo')
const { assertSeedTarget, SeedRefusedOffLoopbackError } = await import('@/db/seed/index')
const { SeedPasswordRefusedError } = await import('@/db/seed/passwords')

/* A scratch tree: a stand-in repository, a sibling whose name starts with the repository's, and a link into it. */
const SCRATCH = realpathNearest(mkdtempSync(join(tmpdir(), 'reset-hosted-')))
const REPO = join(SCRATCH, 'repo')
const SIBLING = join(SCRATCH, 'repo-books')
mkdirSync(join(REPO, 'docs'), { recursive: true })
mkdirSync(SIBLING, { recursive: true })
symlinkSync(join(REPO, 'docs'), join(SCRATCH, 'link-into-repo'))
afterAll(() => rmSync(SCRATCH, { recursive: true, force: true }))
const AT = { root: REPO, cwd: SCRATCH }

/* Placeholder values only: none of these is a credential anywhere. */
const HOST = 'ep-quiet-sky-000000.eu-central-1.aws.neon.tech'
const POOLED = 'ep-quiet-sky-000000-pooler.eu-central-1.aws.neon.tech'
const SEAT = 'seat-placeholder-'.padEnd(24, 'x')
const STAFF = 'staff-placeholder-'.padEnd(24, 'y')
const url = (user: string, host: string, db = 'neondb') => `postgres://${user}:placeholder@${host}/${db}?sslmode=require&channel_binding=require`

const ENV: Record<string, string | undefined> = {
  CONFIRM_DB_RESET: '1',
  MOCK_CLOCK: '0',
  RESET_ALLOWED_HOST: HOST,
  RESET_ALLOWED_DB: 'neondb',
  DATABASE_MIGRATOR_URL: url('app_migrator', HOST),
  DATABASE_ADMIN_URL: url('neondb_owner', HOST),
  DATABASE_URL: url('app_login', POOLED),
  DATABASE_AUTH_URL: url('app_auth', POOLED),
  SEED_PASSWORD: SEAT,
  SEED_STAFF_PASSWORD: STAFF,
}
const ARGV = ['--export', SIBLING]
const plan = (env: Record<string, string | undefined> = ENV, argv: readonly string[] = ARGV) => planHostedReset(argv, env, AT)
/** The reset's own reason, or the code of the refusal it passed on (the seed's, the outside-the-repository rule's). */
const reason = (fn: () => unknown): string | undefined => {
  try {
    fn()
  } catch (e) {
    const err = e as { reason?: string; code?: string }
    return err.code === 'hosted_reset_refused' ? err.reason : err.code
  }
  return undefined
}

describe('the hosted reset: the allow-list (scripts/reset-hosted.ts)', () => {
  it('plans a reset of the allowed database, on its direct endpoint, exporting outside the repository', () => {
    const p = plan()
    expect(p.database).toBe('neondb')
    expect(p.exportDir).toBe(SIBLING)
    expect(new URL(p.migratorUrl).hostname).toBe(HOST)
    expect(new URL(p.migratorUrl).searchParams.get('sslmode')).toBe('verify-full')
  })

  it('takes the allow-list from flags as well, and refuses flags that disagree with the variables', () => {
    const env = { ...ENV, RESET_ALLOWED_HOST: undefined, RESET_ALLOWED_DB: undefined }
    expect(plan(env, [...ARGV, '--host', HOST, '--db=neondb']).database).toBe('neondb')
    expect(reason(() => plan(ENV, [...ARGV, '--db', 'otherdb']))).toBe('allow_list_disagrees')
  })

  it('refuses without an allow-list, and an allow-list that is not one exact value', () => {
    expect(reason(() => plan({ ...ENV, RESET_ALLOWED_HOST: undefined }))).toBe('no_allow_list')
    expect(reason(() => plan({ ...ENV, RESET_ALLOWED_DB: '  ' }))).toBe('no_allow_list')
    for (const host of ['*.neon.tech', 'ep-quiet-sky-?.eu-central-1.aws.neon.tech', `${HOST},localhost`, '%']) {
      expect(reason(() => plan({ ...ENV, RESET_ALLOWED_HOST: host })), host).toBe('allow_list_not_exact')
    }
    expect(reason(() => plan({ ...ENV, RESET_ALLOWED_DB: 'neon*' }))).toBe('allow_list_not_exact')
    expect(reason(() => plan({ ...ENV, RESET_ALLOWED_HOST: POOLED }))).toBe('allow_list_not_exact')
  })

  it('refuses a migrator URL on another host or database: exact, no prefix or suffix match', () => {
    expect(reason(() => plan({ ...ENV, DATABASE_MIGRATOR_URL: url('app_migrator', 'ep-other-000000.eu-central-1.aws.neon.tech') }))).toBe('host_not_allowed')
    expect(reason(() => plan({ ...ENV, RESET_ALLOWED_HOST: 'ep-quiet-sky-000000.eu-central-1.aws.neon' }))).toBe('host_not_allowed')
    expect(reason(() => plan({ ...ENV, DATABASE_MIGRATOR_URL: url('app_migrator', HOST, 'neondb_copy') }))).toBe('database_not_allowed')
    expect(reason(() => plan({ ...ENV, RESET_ALLOWED_DB: 'NEONDB' }))).toBe('database_not_allowed')
    expect(reason(() => plan({ ...ENV, DATABASE_MIGRATOR_URL: undefined }))).toBe('no_migrator_url')
  })

  it('refuses when any other database URL the run can reach names another database (a local .env leaked in)', () => {
    const local = 'postgres://postgres:postgres@127.0.0.1:5432/exchangeof_ai?sslmode=disable'
    expect(reason(() => plan({ ...ENV, DATABASE_SUPERUSER_URL: local }))).toBe('host_not_allowed')
    expect(reason(() => plan({ ...ENV, DATABASE_ADMIN_URL: url('neondb_owner', HOST, 'postgres') }))).toBe('database_not_allowed')
    expect(reason(() => plan({ ...ENV, DATABASE_URL: local.replace('postgres:postgres', 'app_login:app_login') }))).toBe('host_not_allowed')
    // the pooled endpoint of the allowed compute is the allowed host
    expect(() => plan({ ...ENV, DATABASE_AUTH_URL: url('app_auth', POOLED) })).not.toThrow()
    const err = (() => {
      try {
        plan({ ...ENV, DATABASE_SUPERUSER_URL: local })
      } catch (e) {
        return e as Error
      }
    })()
    expect(err?.message).toMatch(/DATABASE_SUPERUSER_URL/)
    expect(err?.message).toMatch(/DOTENV_CONFIG_PATH/)
    expect(err?.message).not.toContain('127.0.0.1')
    expect(err?.message).not.toContain(HOST)
  })

  it('refuses without CONFIRM_DB_RESET=1, with MOCK_CLOCK=1, and with a hosted APP_ENV in the shell', () => {
    expect(reason(() => plan({ ...ENV, CONFIRM_DB_RESET: undefined }))).toBe('not_confirmed')
    expect(reason(() => plan({ ...ENV, CONFIRM_DB_RESET: 'yes' }))).toBe('not_confirmed')
    expect(reason(() => plan({ ...ENV, MOCK_CLOCK: '1' }))).toBe('mock_clock')
    expect(reason(() => plan({ ...ENV, APP_ENV: 'staging' }))).toBe('app_env')
    expect(reason(() => plan({ ...ENV, APP_ENV: 'production' }))).toBe('app_env')
    expect(() => plan({ ...ENV, APP_ENV: 'dev' })).not.toThrow()
  })

  it('refuses before anything is deleted when the seed would refuse afterwards (both passwords, from the shell)', () => {
    expect(reason(() => plan({ ...ENV, SEED_STAFF_PASSWORD: undefined }))).toBe('seed_password_refused')
    expect(reason(() => plan({ ...ENV, SEED_PASSWORD: ['exchangeof', 'ai', 'demo'].join('-') }))).toBe('seed_password_refused')
    expect(reason(() => plan({ ...ENV, SEED_STAFF_PASSWORD: SEAT }))).toBe('seed_password_refused')
  })

  it('needs an export folder outside the repository', () => {
    expect(reason(() => plan(ENV, []))).toBe('no_export')
    expect(reason(() => plan(ENV, ['--export', join(REPO, 'docs')]))).toBe('inside_repository')
    expect(reason(() => plan(ENV, ['--export', 'repo/exports']))).toBe('inside_repository')
  })

  it('reads its arguments strictly: no scenario, no positional, every flag with a value', () => {
    expect(parseResetArgs(['--export=/x', '--host', 'h', '--db', 'd'])).toEqual({ export: '/x', host: 'h', db: 'd' })
    expect(() => parseResetArgs(['--scenario', 'gate'])).toThrow(HostedResetRefusedError)
    expect(() => parseResetArgs(['now'])).toThrow(/unknown argument/)
    expect(() => parseResetArgs(['--export'])).toThrow(/needs a value/)
    expect(() => parseResetArgs(['--export', '--host', 'h'])).toThrow(/needs a value/)
  })

  it('names the export by the UTC second it was made, and reads a pooled host as its direct one', () => {
    expect(exportFileName(new Date(Date.UTC(2026, 9, 19, 7, 5, 9, 123)))).toBe('contact-and-waitlist-20261019T070509Z.jsonl')
    expect(targetOf(url('app_login', POOLED))).toEqual({ host: HOST, database: 'neondb' })
  })
})

describe('outside the repository (scripts/lib/outside-repo.ts)', () => {
  it('refuses the repository itself and anything under it, relative or absolute', () => {
    expect(() => outsideRepository(REPO, '--out', AT)).toThrow(InsideRepositoryError)
    expect(() => outsideRepository(join(REPO, 'docs', 'new', 'deeper'), '--out', AT)).toThrow(InsideRepositoryError)
    expect(() => outsideRepository('repo/docs', '--out', AT)).toThrow(InsideRepositoryError)
    expect(() => outsideRepository('.', '--out', { root: REPO, cwd: join(REPO, 'docs') })).toThrow(InsideRepositoryError)
    expect(() => outsideRepository(join(SIBLING, '..', 'repo', 'docs'), '--out', AT)).toThrow(InsideRepositoryError)
  })

  it('follows links: a folder in a link that points into the repository is the repository', () => {
    expect(() => outsideRepository(join(SCRATCH, 'link-into-repo'), '--out', AT)).toThrow(InsideRepositoryError)
    expect(() => outsideRepository(join(SCRATCH, 'link-into-repo', 'not-yet'), '--out', AT)).toThrow(InsideRepositoryError)
  })

  it('lets a sibling through, even one whose name starts with the repository\'s', () => {
    expect(outsideRepository(SIBLING, '--out', AT)).toBe(SIBLING)
    expect(outsideRepository('repo-books/meeting', '--out', AT)).toBe(join(SIBLING, 'meeting'))
    expect(outsideRepository('~', '--out', AT)).toBe(homedir())
  })

  it('compares without case where the file system does, and names the flag, never the folder', () => {
    expect(isWithin('/A/Repo/docs', '/a/repo', true)).toBe(true)
    expect(isWithin('/A/Repo/docs', '/a/repo', false)).toBe(false)
    expect(isWithin('/a/repo-books', '/a/repo', true)).toBe(false)
    expect(isWithin('/a/..repo', '/a/repo', true)).toBe(false)
    expect(() => outsideRepository(join(REPO, 'docs'), '--staff-out', AT)).toThrow(/--staff-out/)
    expect(() => outsideRepository('', '--out', AT)).toThrow(/needs a folder/)
  })

  it('tells two folders that overlap from two that stand apart', () => {
    expect(overlaps(SIBLING, join(SIBLING, 'staff'))).toBe(true)
    expect(overlaps(join(SIBLING, 'staff'), SIBLING)).toBe(true)
    expect(overlaps(join(SIBLING, 'investors'), join(SIBLING, 'staff'))).toBe(false)
  })

  it('this repository\'s own docs folder is refused by default', () => {
    expect(() => outsideRepository(join(process.cwd(), 'docs'), '--out')).toThrow(InsideRepositoryError)
  })
})

describe('the seed off this machine (db/seed/index.ts assertSeedTarget)', () => {
  const hosted = { DATABASE_MIGRATOR_URL: url('app_migrator', HOST), SEED_PASSWORD: SEAT, SEED_STAFF_PASSWORD: STAFF }
  const local = { DATABASE_MIGRATOR_URL: 'postgres://app_migrator:app_migrator@127.0.0.1:5432/exchangeof_ai?sslmode=disable' }

  it('changes nothing on loopback: the demo clock and the local default stay', () => {
    expect(() => assertSeedTarget({ ...local, MOCK_CLOCK: '1' })).not.toThrow()
    expect(() => assertSeedTarget({ DATABASE_MIGRATOR_URL: 'postgres://u:p@localhost/x', MOCK_CLOCK: '1' })).not.toThrow()
    expect(() => assertSeedTarget({ DATABASE_MIGRATOR_URL: 'postgres://u:p@[::1]:5432/x' })).not.toThrow()
  })

  it('refuses MOCK_CLOCK=1 off loopback, in every scenario', () => {
    expect(() => assertSeedTarget({ ...hosted, MOCK_CLOCK: '1' })).toThrow(SeedRefusedOffLoopbackError)
    expect(() => assertSeedTarget({ ...hosted, MOCK_CLOCK: ' 1 ', SEED_SCENARIO: 'production' })).toThrow(SeedRefusedOffLoopbackError)
    expect(() => assertSeedTarget({ ...hosted, MOCK_CLOCK: '0' })).not.toThrow()
  })

  it('needs both passwords from the shell off loopback, except for the production reference set (it seeds no person)', () => {
    expect(() => assertSeedTarget({ DATABASE_MIGRATOR_URL: hosted.DATABASE_MIGRATOR_URL })).toThrow(SeedPasswordRefusedError)
    expect(() => assertSeedTarget({ DATABASE_MIGRATOR_URL: hosted.DATABASE_MIGRATOR_URL, SEED_SCENARIO: 'production' })).not.toThrow()
    // no URL, or one that does not parse, is not loopback
    expect(() => assertSeedTarget({ MOCK_CLOCK: '1' })).toThrow(SeedRefusedOffLoopbackError)
    expect(() => assertSeedTarget({ DATABASE_MIGRATOR_URL: 'not a url', MOCK_CLOCK: '1' })).toThrow(SeedRefusedOffLoopbackError)
  })
})
