/* B1-S N-8 (w3-register.md §4.7, §5.7, §9; BUILD-SPEC-W3-7 V28): "Email me weekly" decides who
   gets the weekly summary. A person's own switch wins both ways; no switch keeps the role default
   (`DIGEST_ROLES`: owner, admin, finops, finance). The job reads the organisation's switches
   through `register.digest_preferences_of` as its own engine run (tests/db/digest-preference.test.ts
   proves the definer). */
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database in this suite')
  },
  authSql: () => {
    throw new Error('no database in this suite')
  },
  migratorSql: () => {
    throw new Error('no database in this suite')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const { DIGEST_ROLES, digestRecipients } = await import('@/lib/jobs/digest')

type M = { userId: string; email: string; locale: 'en' | 'tr'; role: string }
const member = (userId: string, role: string): M => ({ userId, email: `${userId}@example.com`, locale: 'en', role })

const owner = member('u-owner', 'owner')
const finance = member('u-finance', 'finance')
const engineer = member('u-engineer', 'engineer')
const viewer = member('u-viewer', 'viewer')
const everyone = [owner, finance, engineer, viewer]

describe('digestRecipients — a person\'s own switch, else the role default', () => {
  it('with no switch set, the register seats get it and nobody else (today\'s rule)', () => {
    expect(DIGEST_ROLES).toEqual(['owner', 'admin', 'finops', 'finance'])
    expect(digestRecipients(everyone, new Map()).map((m) => m.userId)).toEqual(['u-owner', 'u-finance'])
  })

  it('a register seat that turned it off is not mailed', () => {
    expect(digestRecipients(everyone, new Map([['u-owner', false]])).map((m) => m.userId)).toEqual(['u-finance'])
  })

  it('a seat outside the default that turned it on is mailed', () => {
    expect(digestRecipients(everyone, new Map([['u-engineer', true]])).map((m) => m.userId)).toEqual(['u-owner', 'u-finance', 'u-engineer'])
  })

  it('both ways at once, and a switch of someone who is no longer a member changes nothing', () => {
    const prefs = new Map([
      ['u-finance', false],
      ['u-viewer', true],
      ['u-gone', true],
    ])
    expect(digestRecipients(everyone, prefs).map((m) => m.userId)).toEqual(['u-owner', 'u-viewer'])
  })

  it('the job reads the switches through the definer, as the organisation\'s own run, before it mails', () => {
    const src = readFileSync(new URL('../../../lib/jobs/digest.ts', import.meta.url), 'utf8')
    expect(src).toMatch(/register\.digest_preferences_of\(core\.current_tenant\(\)\)/)
    const read = src.indexOf('digestPreferencesIn(tx)')
    const send = src.indexOf('a.mailer.send(')
    expect(read).toBeGreaterThan(-1)
    expect(send).toBeGreaterThan(read)
    expect(src.slice(read, send)).toMatch(/digestRecipients\(await membersOf\(tenant\.id\), preferences\)/)
  })
})
