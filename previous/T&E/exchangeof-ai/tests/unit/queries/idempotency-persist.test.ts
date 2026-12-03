/* SECURITY-R1 SEC-045: what the idempotency store keeps for a replay.

   The first caller gets the handler's whole answer; the table — readable by staff and the
   regulator, kept for a day — gets `persist(answer)`, and so does a double submit. The
   database is replaced by an in-memory `ops.idempotency_key` so the test sees exactly the
   bytes that would have been written. */
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Stored = { key: string; action: string; response: string; sha: string }
const table: Stored[] = []

vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
  asStaff: async (_user: string | null, fn: (tx: unknown) => Promise<unknown>) => fn({}),
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    if (q.text.includes('select response')) {
      const [key, action] = q.values as string[]
      const hit = table.find((r) => r.key === key && r.action === action)
      return hit ? [{ response: JSON.parse(hit.response) }] : []
    }
    const [key, , action, response, sha] = q.values as string[]
    if (!table.some((r) => r.key === key)) table.push({ key, action, response, sha })
    return []
  },
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
}))

const { withIdempotency } = await import('@/lib/queries/auth/idempotency')

type Answer = { status: 'ok'; code: string; detail?: string }
const withLink: Answer = { status: 'ok', code: 'report_generated', detail: '/r/abc?t=secret-token' }
const stripLink = (a: Answer): Answer => ({ status: a.status, code: a.code })

beforeEach(() => {
  table.length = 0
})

describe('withIdempotency — persist', () => {
  it('hands the first caller the whole answer and stores only what persist keeps', async () => {
    const first = await withIdempotency('k1', 'register.report.generate', async () => withLink, { id: 't1', tenantId: 't1' }, { persist: stripLink })
    expect(first).toEqual({ replayed: false, value: withLink })
    expect(table).toHaveLength(1)
    expect(table[0].response).not.toContain('?t=')
    expect(JSON.parse(table[0].response)).toEqual({ status: 'ok', code: 'report_generated' })
    // The hash covers exactly the bytes that were kept.
    expect(table[0].sha).toBe(createHash('sha256').update(table[0].response, 'utf8').digest('hex'))
  })

  it('answers a double submit with the kept answer, never the secret', async () => {
    let runs = 0
    const work = async () => {
      runs++
      return withLink
    }
    await withIdempotency('k2', 'register.report.generate', work, { id: 't1', tenantId: 't1' }, { persist: stripLink })
    const replay = await withIdempotency('k2', 'register.report.generate', work, { id: 't1', tenantId: 't1' }, { persist: stripLink })
    expect(runs).toBe(1)
    expect(replay).toEqual({ replayed: true, value: { status: 'ok', code: 'report_generated' } })
  })

  it('stores the answer as it is when no persist is given (unchanged behaviour)', async () => {
    await withIdempotency('k3', 'x.action', async () => withLink, { id: 't1' })
    expect(JSON.parse(table[0].response)).toEqual(withLink)
  })
})
