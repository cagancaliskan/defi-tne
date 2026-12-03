/* THE ENVIRONMENT NAMES ARE ONE LIST (Round 4 · Part 3 · Stage A, lane L0, 12 Oct 2026; docs/adr/0017-round4.md §3
   "Environment names"; docs/connect-list.md; scripts/env-check.ts; .env.example).

   Four places say which variables the platform reads, and they drift the way any four lists do:

     1. the plan's "Env var NAMES" paragraph, kept verbatim in ADR-0017 §3;
     2. `ENV_GROUPS` in scripts/env-check.ts, which `pnpm env:check` judges a tier by;
     3. the sections at the end of `.env.example`, every name with its value EMPTY;
     4. the "Switch / env names" cells of connect-list rows 1–38.

   This test holds them together, and holds the one promise `pnpm env:check` makes: it prints NAMES and verdicts, never a
   value. A key is pasted into Vercel or GitHub Environments or the local `.env`, never into a file in the repository
   (CLAUDE.md rule 14), so `.env.example` has no value after its Part 3 marker. */
import { describe, expect, it } from 'vitest'

import { ADAPTERS, ALL_NAMES, ENV_GROUPS, checkEnv, render } from '../../scripts/env-check'
import { read } from '../helpers/perimeter'

const ADR = read('docs/adr/0017-round4.md')
const EXAMPLE = read('.env.example')
const CONNECT = read('docs/connect-list.md')

/** `PREFIX_{A,B}` and `ADAPTER_{A,B}` shapes the plan writes; one level of braces is all it uses. */
function expand(token: string): string[] {
  const m = /^([A-Z0-9_]*)\{([A-Z0-9_,]+)\}([A-Z0-9_]*)$/.exec(token)
  if (!m) return [token]
  return m[2]!.split(',').map((x) => `${m[1]}${x}${m[3]}`)
}

/** The backticked names in the ADR's "Environment names" block: the plan's paragraph, verbatim. */
function planNames(): string[] {
  const start = ADR.indexOf('### Environment names')
  const end = ADR.indexOf('### What the founder supplies', start)
  expect(start, 'the ADR has an Environment names block').toBeGreaterThan(-1)
  const block = ADR.slice(start, end)
  const paragraph = block.slice(block.indexOf('`APP_ENV`'))
  const out: string[] = []
  for (const m of paragraph.matchAll(/`([^`]+)`/g)) {
    const token = m[1]!
    if (!/^[A-Z][A-Z0-9_]*(\{[A-Z0-9_,]+\}[A-Z0-9_]*)?$/.test(token)) continue // IYS_* (named later), prose in backticks
    out.push(...expand(token))
  }
  return out
}

/** Upper-case names a switch cell mentions that are code constants, not variables. */
const NOT_ENV: ReadonlySet<string> = new Set(['PAGE_CEILING'])

const PART3_MARKER = 'Part 3 · the real platform'
const PART3 = EXAMPLE.slice(EXAMPLE.indexOf(PART3_MARKER))
const DEFINED_ABOVE = new Set([...EXAMPLE.slice(0, EXAMPLE.indexOf(PART3_MARKER)).matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]!))

describe('the environment names are one list', () => {
  it('reads the plan\'s paragraph (not vacuous)', () => {
    const names = planNames()
    expect(names.length).toBeGreaterThan(90)
    expect(names).toContain('APP_ENV')
    expect(names).toContain('ADAPTER_PAYMENTS')
    expect(names).toContain('SUMSUB_LEVEL_COMPANY_T3')
    expect(names).toContain('NEON_API_KEY')
  })

  it('every name in the plan is in env-check\'s table; the table adds only BETTER_AUTH_URL', () => {
    const plan = new Set(planNames())
    expect([...plan].filter((x) => !ALL_NAMES.includes(x))).toEqual([])
    expect(ALL_NAMES.filter((x) => !plan.has(x))).toEqual(['BETTER_AUTH_URL'])
  })

  it('the table has the fourteen adapter switches, each with its dev-only MOCK_ alias', () => {
    expect(ADAPTERS).toHaveLength(14)
    for (const [adapter, alias] of ADAPTERS) {
      expect(adapter).toMatch(/^ADAPTER_[A-Z_]+$/)
      expect(alias).toMatch(/^MOCK_[A-Z_]+$/)
      expect(EXAMPLE, alias).toMatch(new RegExp(`^${alias}=`, 'm'))
    }
  })

  it('every name in the table is in .env.example (commented only where an empty value would change existing code)', () => {
    for (const g of ENV_GROUPS) {
      for (const e of g.names) {
        const live = new RegExp(`^${e.name}=`, 'm').test(EXAMPLE)
        const commented = new RegExp(`^# ${e.name}=`, 'm').test(EXAMPLE)
        expect(live || commented, `${e.name} (${g.id}) is in .env.example`).toBe(true)
        if (e.commented) expect(commented, `${e.name} is written commented`).toBe(true)
      }
    }
  })

  it('has no value after the Part 3 marker, and defines no name twice (dotenv would let the empty one win)', () => {
    expect(PART3_MARKER, 'the marker exists').toBeTruthy()
    const withValue = PART3.split('\n').filter((l) => /^#?\s?[A-Z][A-Z0-9_]*=./.test(l))
    expect(withValue).toEqual([])
    const names = [...EXAMPLE.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]!)
    expect(names.filter((x, i) => names.indexOf(x) !== i)).toEqual([])
    for (const x of [...PART3.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]!)) expect(DEFINED_ABOVE.has(x), `${x} is defined above and again below`).toBe(false)
  })

  it('names the F row that supplies each group', () => {
    for (const g of ENV_GROUPS) {
      expect(g.f, g.id).toMatch(/^F\d+(, F\d+)*$/)
      expect(EXAMPLE, g.id).toContain(`(${g.f}; connect-list row`)
    }
  })

  it('every env name in connect-list rows 1–38 is in the table, or was already in .env.example', () => {
    const rows = CONNECT.split('\n').filter((l) => /^\| (\d+) \|/.test(l)).map((l) => l.replace(/^\| /, '').replace(/ \|$/, '').split(' | ')).filter((c) => Number(c[0]) <= 38)
    expect(rows.length).toBe(38)
    const problems: string[] = []
    for (const cells of rows) {
      for (const m of (cells[2] ?? '').matchAll(/`([A-Z][A-Z0-9_]*)`/g)) {
        const name = m[1]!
        if (/^(MOCK|ADAPTER)_/.test(name) || !name.includes('_') && name !== 'APP_ENV') continue // switches are connect-list.test.ts's
        if (!ALL_NAMES.includes(name) && !DEFINED_ABOVE.has(name) && !/^(IYS|PASSKEY)_/.test(name) && !NOT_ENV.has(name)) problems.push(`row ${cells[0]}: ${name}`)
      }
    }
    expect(problems).toEqual([])
  })
})

describe('pnpm env:check', () => {
  const SECRET_TEXT = 'zz-this-value-must-never-be-printed-0123456789abcdef'
  const dev = { DATABASE_URL: SECRET_TEXT, DATABASE_AUTH_URL: SECRET_TEXT, DATABASE_MIGRATOR_URL: SECRET_TEXT, BETTER_AUTH_URL: SECRET_TEXT, BETTER_AUTH_SECRET: SECRET_TEXT, REPORT_TOKEN_PEPPER: SECRET_TEXT, UBO_NAME_KEY: SECRET_TEXT }
  const failing = (env: Record<string, string>, tier?: string) => checkEnv(env, tier).failures.map((f) => f.name)

  it('passes a dev environment that has the dev basics, and reads an unset APP_ENV as dev', () => {
    const r = checkEnv(dev)
    expect(r.tier).toBe('dev')
    expect(r.failures).toEqual([])
  })

  it('never prints a value, a length or a prefix: names and verdicts only', () => {
    const env = { ...dev, ADAPTER_PAYMENTS: 'real', STRIPE_SECRET_KEY: SECRET_TEXT, SENTRY_DSN: SECRET_TEXT, PAGERDUTY_ROUTING_KEY: SECRET_TEXT }
    for (const tier of ['dev', 'staging', 'production']) {
      const text = render(checkEnv(env, tier)).join('\n')
      expect(text).not.toContain(SECRET_TEXT)
      expect(text).not.toContain(SECRET_TEXT.slice(0, 8))
      expect(JSON.stringify(checkEnv(env, tier))).not.toContain(SECRET_TEXT)
    }
  })

  it('judges a weak secret like a missing one, by name', () => {
    expect(failing({ ...dev, BETTER_AUTH_SECRET: 'change-me' })).toEqual(['BETTER_AUTH_SECRET'])
    expect(failing({ ...dev, REPORT_TOKEN_PEPPER: 'short' })).toEqual(['REPORT_TOKEN_PEPPER'])
    const r = checkEnv({ ...dev, BETTER_AUTH_SECRET: 'change-me' })
    expect(r.failures[0]?.verdict).toBe('weak')
  })

  it('requires a vendor\'s names only while its adapter is real', () => {
    expect(failing({ ...dev, ADAPTER_MAILER: 'mock' })).toEqual([])
    const missing = failing({ ...dev, ADAPTER_MAILER: 'real' })
    expect(missing).toEqual(['POSTMARK_SERVER_TOKEN', 'POSTMARK_STREAM_TRANSACTIONAL', 'POSTMARK_STREAM_BROADCAST', 'POSTMARK_WEBHOOK_USER', 'POSTMARK_WEBHOOK_PASSWORD', 'MAIL_FROM_ADDRESS', 'MAIL_REPLY_TO'])
    // one adapter narrows its own names inside a shared group
    const sumsub = failing({ ...dev, ADAPTER_SANCTIONS: 'real' })
    expect(sumsub).toContain('SUMSUB_LEVEL_AML_ONLY')
    expect(sumsub).not.toContain('SUMSUB_LEVEL_PERSON_T1')
  })

  it('reads MOCK_*=1 as the dev-only alias: staging and production name every switch', () => {
    const env = { ...dev, MOCK_PAYMENTS: '1' }
    expect(checkEnv(env, 'dev').adapters.ADAPTER_PAYMENTS).toBe('mock')
    expect(checkEnv(env, 'staging').adapters.ADAPTER_PAYMENTS).toBe('unset')
    expect(failing(env, 'staging')).toContain('ADAPTER_PAYMENTS')
    expect(failing(env, 'production')).toContain('APP_ENV')
  })

  it('refuses an adapter switch that is neither mock nor real', () => {
    expect(failing({ ...dev, ADAPTER_FX: 'sandbox' })).toEqual(['ADAPTER_FX'])
  })

  it('reads ADAPTER_ESIGN in its own vocabulary: mock, first_party or qualified, never real', () => {
    for (const v of ['mock', 'first_party', 'qualified']) expect(checkEnv({ ...dev, ADAPTER_ESIGN: v }, 'dev').adapters.ADAPTER_ESIGN).toBe(v)
    expect(failing({ ...dev, ADAPTER_ESIGN: 'first_party' })).toEqual([])
    expect(failing({ ...dev, ADAPTER_ESIGN: 'qualified' })).toEqual([])
    expect(failing({ ...dev, ADAPTER_ESIGN: 'real' })).toEqual(['ADAPTER_ESIGN'])
    expect(failing({ ...dev, ADAPTER_PAYMENTS: 'first_party' })).toEqual(['ADAPTER_PAYMENTS']) // the other thirteen stay mock|real
  })

  it('asks production for the audit archive even while documents are a mock', () => {
    const f = failing({ ...dev, APP_ENV: 'production' }, 'production')
    expect(f).toContain('S3_BUCKET_AUDIT')
    expect(f).toContain('AWS_ROLE_ARN')
    expect(failing(dev, 'dev')).not.toContain('S3_BUCKET_AUDIT')
  })

  it('asks for what the audit ship signs and seals with once its bucket is set (staging, documents a mock)', () => {
    const audit = ['S3_AUDIT_RETENTION_DAYS', 'AWS_REGION', 'AWS_ROLE_ARN', 'KMS_KEY_ID_DOCUMENTS']
    const without = checkEnv({ ...dev, APP_ENV: 'staging' }, 'staging').rows.filter((r) => audit.includes(r.name))
    expect(without.every((r) => r.verdict !== 'missing')).toBe(true)
    const f = failing({ ...dev, APP_ENV: 'staging', S3_BUCKET_AUDIT: 'te-audit' }, 'staging')
    for (const name of audit) expect(f).toContain(name)
    expect(failing({ ...dev, S3_BUCKET_AUDIT: 'te-audit' }, 'dev')).not.toContain('AWS_ROLE_ARN')
  })

  it('judges TWO_STEP_ON_ALL_MOCK: staging only, `off` exactly, invalid if set in production (FREE-STACK P5)', () => {
    const row = (env: Record<string, string>, tier: string) => checkEnv(env, tier).rows.find((r) => r.name === 'TWO_STEP_ON_ALL_MOCK')?.verdict
    expect(row(dev, 'staging')).toBe('optional-missing')
    expect(row({ ...dev, TWO_STEP_ON_ALL_MOCK: 'off' }, 'staging')).toBe('ok')
    for (const v of ['on', 'OFF', ' off', 'false', '0']) expect(row({ ...dev, TWO_STEP_ON_ALL_MOCK: v }, 'staging'), v).toBe('invalid')
    expect(failing({ ...dev, TWO_STEP_ON_ALL_MOCK: 'off' }, 'production')).toContain('TWO_STEP_ON_ALL_MOCK')
    expect(failing(dev, 'production')).not.toContain('TWO_STEP_ON_ALL_MOCK')
    expect(row({ ...dev, TWO_STEP_ON_ALL_MOCK: 'off' }, 'dev')).toBe('unused')
    // never printed: the verdict word only
    expect(render(checkEnv({ ...dev, TWO_STEP_ON_ALL_MOCK: SECRET_TEXT }, 'staging')).join('\n')).not.toContain(SECRET_TEXT)
  })

  it('does not check the CI-only names', () => {
    const rows = checkEnv(dev).rows.filter((r) => r.group === 'ci')
    expect(rows).toHaveLength(4)
    expect(rows.every((r) => r.verdict === 'ci')).toBe(true)
  })
})
