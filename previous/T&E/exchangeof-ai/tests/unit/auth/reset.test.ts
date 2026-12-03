/* lib/auth/reset.ts `resetTokenState` (W4 A4 hand-off H-12): the reset page asks whether a link is
   still good before anyone types a password — and learns that and nothing else.

     · a live row → `live`; an expired, spent or unknown token → `expired` (one word for all three:
       no account enumeration);
     · a token outside Better Auth's shape never reaches the database;
     · the lookup is Better Auth's own: `reset-password:<token>`, the latest row, the wall clock;
     · a read that fails answers `live`, so the page falls back to today's form and the reset
       itself refuses a bad token. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  rows: [] as { live: boolean }[],
  fail: false,
  queries: [] as { text: string; values: unknown[] }[],
}))

vi.mock('@/lib/db/client', () => ({
  authSql: () => async (strings: TemplateStringsArray, ...values: unknown[]) => {
    h.queries.push({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values })
    if (h.fail) throw new Error('connection refused')
    return h.rows
  },
}))

const { resetTokenState } = await import('@/lib/auth/reset')

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWx'

beforeEach(() => {
  h.rows = []
  h.fail = false
  h.queries = []
})

describe('resetTokenState', () => {
  it('a live row is live', async () => {
    h.rows = [{ live: true }]
    expect(await resetTokenState(TOKEN)).toBe('live')
  })

  it('an expired row, and no row at all, are both expired', async () => {
    h.rows = [{ live: false }]
    expect(await resetTokenState(TOKEN)).toBe('expired')
    h.rows = []
    expect(await resetTokenState(TOKEN)).toBe('expired')
  })

  it("asks Better Auth's row: reset-password:<token>, the latest, against the wall clock", async () => {
    h.rows = [{ live: true }]
    await resetTokenState(TOKEN)
    expect(h.queries).toHaveLength(1)
    const [q] = h.queries
    expect(q.text).toMatch(/from auth\.verification where identifier = \? order by created_at desc limit 1/)
    expect(q.text).toMatch(/expires_at > \?::timestamptz/)
    expect(q.values[1]).toBe(`reset-password:${TOKEN}`)
    expect(String(q.values[0])).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    // It answers a word, never the account the token belongs to.
    expect(q.text).not.toMatch(/\bvalue\b/)
  })

  it('a token outside the shape is expired without a query', async () => {
    for (const t of ['', 'short', 'has space in it', `${'a'.repeat(129)}`, "x'; drop table auth.user; --"]) {
      expect(await resetTokenState(t), t).toBe('expired')
    }
    expect(h.queries).toHaveLength(0)
  })

  it('a failed read answers live: the page draws the form and the reset still refuses a bad token', async () => {
    h.fail = true
    expect(await resetTokenState(TOKEN)).toBe('live')
  })
})
