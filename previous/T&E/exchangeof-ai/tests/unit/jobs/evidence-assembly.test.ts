/* `evidence_assembly` (lib/jobs/evidence-assembly.ts; Round 3 · Stage 5, 1005) — the job that seals
   the proof pack of every settled posted-offer trade with no human press.

     · the candidates   settled, matched on a posted offer, no pack sealed — read in one query that
                        names exactly those conditions;
     · no statement     with no standing broker statement in force nothing is attempted and every
                        waiting trade is counted under `broker_attestation_missing`;
     · the run          each trade goes through `completeEvidencePack` as the job actor, with a key
                        per trade and per business day; a refusal is counted by its code (the
                        operation's own audit row is the desk's signal), an error is counted apart.

   No database: the session, the statement and the pack are replaced. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  due: [] as { id: string }[],
  statement: null as null | { id: string },
  queries: [] as string[],
  outcome: {} as Record<string, unknown>,
  calls: [] as { sliceId: string; actor: Record<string, unknown> }[],
}))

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
vi.mock('@/lib/db/withSession', () => ({ withSession: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}) }))
vi.mock('@/lib/queries/transfers/sql', () => ({
  raw: (s: TemplateStringsArray) => s.join('?'),
  rows: async (_tx: unknown, q: string) => {
    h.queries.push(q)
    return h.due
  },
}))
vi.mock('@/lib/actions/desk/standing-statement', () => ({ brokerStatementInForce: async () => h.statement }))
vi.mock('@/lib/actions/transfers/core/evidence', () => ({
  completeEvidencePack: async (input: { sliceId: string }, actor: Record<string, unknown>) => {
    h.calls.push({ sliceId: input.sliceId, actor })
    return h.outcome[input.sliceId] ?? { status: 'ok', code: 'evidence_pack_complete' }
  },
}))

const job = await import('@/lib/jobs/evidence-assembly')

beforeEach(() => {
  h.due = []
  h.statement = { id: 'statement-1' }
  h.queries.length = 0
  h.outcome = {}
  h.calls.length = 0
})

describe('evidence_assembly — which trades it takes', () => {
  it('reads settled posted-offer trades whose pack is not sealed, oldest first', async () => {
    await job.evidenceAssembly()
    const q = h.queries[0]!
    expect(q).toContain("s.state = 'settled'")
    expect(q).toContain("m.price_mode = 'posted'")
    expect(q).toContain('p.completed_at is null')
    expect(q).toContain('order by s.settled_at')
  })
})

describe('evidence_assembly — the run', () => {
  it('seals each trade as the job, keyed per trade and per day', async () => {
    h.due = [{ id: 's1' }, { id: 's2' }]
    const r = await job.evidenceAssembly()
    expect(r).toMatchObject({ kind: 'evidence_assembly', examined: 2, changed: 2, detail: { waiting: {}, errors: 0, statementInForce: true } })
    expect(h.calls.map((c) => c.sliceId)).toEqual(['s1', 's2'])
    for (const c of h.calls) {
      expect(c.actor).toMatchObject({ userId: null, role: null, tenantId: null })
      expect(String(c.actor.idempotencyKey)).toMatch(new RegExp(`^job:evidence_assembly:${c.sliceId}:\\d{4}-\\d{2}-\\d{2}$`))
    }
  })

  it('with no standing statement in force it attempts nothing and counts every waiting trade', async () => {
    h.due = [{ id: 's1' }, { id: 's2' }, { id: 's3' }]
    h.statement = null
    const r = await job.evidenceAssembly()
    expect(h.calls).toEqual([])
    expect(r).toMatchObject({ examined: 3, changed: 0, detail: { waiting: { broker_attestation_missing: 3 }, statementInForce: false } })
  })

  it('a refused trade is counted by its code; an error apart; the rest are sealed', async () => {
    h.due = [{ id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' }]
    h.outcome = {
      s1: { status: 'refused', code: 'posted_price_unproven', rule: 'r' },
      s2: { status: 'error', code: 'action_failed' },
      s4: { status: 'refused', code: 'posted_price_unproven', rule: 'r' },
    }
    const r = await job.evidenceAssembly()
    expect(r).toMatchObject({ examined: 4, changed: 1, detail: { waiting: { posted_price_unproven: 2 }, errors: 1 } })
  })

  it('nothing due is an empty run', async () => {
    const r = await job.evidenceAssembly()
    expect(r).toMatchObject({ examined: 0, changed: 0, detail: { waiting: {}, errors: 0 } })
  })
})
