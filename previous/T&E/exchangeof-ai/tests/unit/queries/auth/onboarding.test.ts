/* lib/queries/auth/onboarding.ts `payoutAccountsOf` — the payout reference is its last four
   characters, never the whole of it (SECURITY-R2 SEC2-016).

   /onboarding/payout printed the full processor reference in a title, to every seat its layout
   admits, and /settings/payout printed it whole behind an ellipsis. No page needs more than four
   characters: the change-request form posts the account's id. The four-eyes bindings (0902, 0905)
   compare full references inside SQL and never read this field.

   Pure TypeScript, no database: the session wrapper hands the read a fake transaction that
   records the SQL (rendered by drizzle's own Postgres dialect) and answers with rows shaped the
   way the driver would. */
import type { SQL } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ seen: [] as { sql: string; params: unknown[] }[], answer: [] as Record<string, unknown>[] }))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

vi.mock('@/lib/db/withSession', async () => {
  const { PgDialect: Dialect } = await import('drizzle-orm/pg-core')
  const dialect = new Dialect()
  return {
    withSession: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        execute: async (q: SQL) => {
          h.seen.push(dialect.sqlToQuery(q))
          return h.answer
        },
      }),
  }
})

const { payoutAccountsOf } = await import('@/lib/queries/auth/onboarding')

const TENANT = '22222222-2222-4222-8222-222222222222'
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
/** A row as the driver would hand it back — here with a value longer than four, as if the
 *  select had regressed to the whole reference. */
const row = (ref: string) => ({
  id: '33333333-3333-4333-8333-333333333333',
  account_holder_name: 'Northwind Systems Inc',
  bank_jurisdiction: 'US',
  reference_last4: ref,
  added_at: '2026-09-14 09:00:00+00',
  verified_at: null,
  first_settlement_hold_until: null,
  active: true,
})

beforeEach(() => {
  h.seen = []
  h.answer = []
})

describe('payoutAccountsOf — the reference is its last four characters', () => {
  it('selects the stored last four (0917) or right(processor_external_account_ref, 4), never the bare column', async () => {
    await payoutAccountsOf(TENANT)
    expect(h.seen).toHaveLength(1)
    const sql = flat(h.seen[0]!.sql)
    // Round 4 · Part 3 (L3b, 0917): a processor-sourced account carries `last4` from the processor; a typed
    // one has none and the reference's last four characters stand in — either way four characters at most.
    expect(sql).toContain('coalesce(btrim(last4), right(processor_external_account_ref, 4)) as reference_last4')
    // The column appears once, inside right(): never selected whole.
    expect(sql.match(/processor_external_account_ref/g)).toHaveLength(1)
    expect(h.seen[0]!.params).toEqual([TENANT])
  })

  it('hands no page a reference longer than four characters, whatever the row carried', async () => {
    h.answer = [row('acct_1A2b3C4d5E6f7G8h'), row('9876')]
    const got = await payoutAccountsOf(TENANT)
    expect(got.map((a) => a.reference)).toEqual(['7G8h', '9876'])
    for (const a of got) expect(a.reference.length).toBeLessThanOrEqual(4)
  })

  it('keeps the rest of the row as it was', async () => {
    h.answer = [row('1234')]
    expect(await payoutAccountsOf(TENANT)).toEqual([
      {
        id: '33333333-3333-4333-8333-333333333333',
        accountHolderName: 'Northwind Systems Inc',
        bankJurisdiction: 'US',
        reference: '1234',
        addedAt: '2026-09-14T09:00:00.000Z',
        verifiedAt: null,
        holdUntil: null,
        active: true,
      },
    ])
  })
})

describe('the source keeps the rule', () => {
  it('no other read in the file selects the whole processor reference', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const src = readFileSync(join(process.cwd(), 'lib', 'queries', 'auth', 'onboarding.ts'), 'utf8')
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(code.match(/processor_external_account_ref/g)).toEqual(['processor_external_account_ref'])
    expect(code).toMatch(/right\(processor_external_account_ref, 4\)/)
  })
})
