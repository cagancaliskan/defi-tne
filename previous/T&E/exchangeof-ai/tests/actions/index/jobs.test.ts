/* The two rules inside the index jobs that must hold without a database (lib/jobs/index.ts):

     · index_recompute's comparison (05 §5): a published r0 point must reproduce from its own
       stored inputs to the stored ten places; a revision carries a corrected value by design
       (04 §8.5), so only its counts and flag are compared;
     · panel_aggregate's k-anonymity (PRD §6; 19 §4 rung 1): fewer than five tenants, or any
       tenant above 30%, and nothing is written.

   The database client is stubbed, as in tests/actions/auth/guard.test.ts: the job module
   imports the session helpers, and `tests/actions/**` is pure TypeScript. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/queries/auth/audit', () => ({ writeAudit: async () => 'audit-1' }))
vi.mock('@/adapters', () => ({ adapters: async () => ({}) }))

const { compareRecompute, panelAggregates, INDEX_JOBS, INDEX_JOB_ORDER } = await import('@/lib/jobs/index')
const { dec } = await import('@/domain/decimal')

describe('index_recompute — the comparison (05 §5)', () => {
  const stored = { value: '0.6215000000', nTx: 5, nPairs: 5, flagged: false, revisionNo: 0 }

  it('an identical recomputation does not diverge', () => {
    const r = compareRecompute(stored, { value: dec('0.6215'), nTx: 5, nPairs: 5, flagged: false })
    expect(r).toEqual({ diverged: false, reasons: [], value: '0.6215000000' })
  })

  it('a value off in the tenth place diverges on value', () => {
    const r = compareRecompute(stored, { value: dec('0.6215000001'), nTx: 5, nPairs: 5, flagged: false })
    expect(r.diverged).toBe(true)
    expect(r.reasons).toEqual(['value'])
  })

  it('a changed count or flag diverges and names each field', () => {
    const r = compareRecompute(stored, { value: dec('0.6215'), nTx: 4, nPairs: 4, flagged: true })
    expect(r.reasons).toEqual(['n_tx', 'n_pairs', 'flagged'])
  })

  it('a revision (r1) is not compared on value — its value was corrected on purpose', () => {
    const r = compareRecompute({ ...stored, value: '0.6205000000', revisionNo: 1 }, { value: dec('0.6215'), nTx: 5, nPairs: 5, flagged: false })
    expect(r.diverged).toBe(false)
  })

  it('an empty window stores no value and recomputes to none', () => {
    const r = compareRecompute({ value: null, nTx: 0, nPairs: 0, flagged: true, revisionNo: 0 }, { value: dec(0), nTx: 0, nPairs: 0, flagged: true })
    expect(r.diverged).toBe(false)
    expect(r.value).toBeNull()
  })
})

describe('panel_aggregate — k-anonymity (≥5 tenants, ≤30%)', () => {
  const row = (tenant: string, amount: string, provider = 'azure', instrument: string | null = 'azure_ptu') => ({ provider, instrument, tenantId: tenant, amountUsd: amount })

  it('four tenants are suppressed, never written', () => {
    const out = panelAggregates(['t1', 't2', 't3', 't4'].map((t) => row(t, '100')))
    expect(out.published).toEqual([])
    expect(out.suppressed[0]!.reasons).toContain('fewer_than_min_contributors')
  })

  it('five tenants with one above 30% are suppressed', () => {
    const out = panelAggregates([row('t1', '400'), row('t2', '150'), row('t3', '150'), row('t4', '150'), row('t5', '150')])
    expect(out.published).toEqual([])
    expect(out.suppressed[0]!.reasons).toContain('contributor_share_exceeded')
  })

  it('five tenants at exactly 20% publish with the count, the max share and nine decile edges', () => {
    const out = panelAggregates(['t1', 't2', 't3', 't4', 't5'].map((t) => row(t, '100')))
    expect(out.published).toHaveLength(1)
    const p = out.published[0]!
    expect(p.tenantCount).toBe(5)
    expect(p.maxTenantShare).toBe('0.2000')
    expect(p.body.committed_usd_total).toBe('500.000000')
    expect(p.body.decile_edges).toHaveLength(9)
  })

  it('sums one tenant\'s several commitments before testing its share', () => {
    const rows = [row('t1', '60'), row('t1', '60'), row('t2', '100'), row('t3', '100'), row('t4', '100'), row('t5', '100'), row('t6', '100')]
    const out = panelAggregates(rows)
    expect(out.published[0]!.tenantCount).toBe(6)
    expect(out.published[0]!.maxTenantShare).toBe('0.1935')
  })

  it('groups by provider and instrument independently', () => {
    const rows = [...['t1', 't2', 't3', 't4', 't5'].map((t) => row(t, '100')), row('t1', '100', 'openai', 'openai_gc')]
    const out = panelAggregates(rows)
    expect(out.published.map((p) => p.provider)).toEqual(['azure'])
    expect(out.suppressed.map((s) => s.provider)).toEqual(['openai'])
  })
})

describe('the job registry (ADR-17)', () => {
  it('registers every index job the plan names, in a total order', () => {
    expect(Object.keys(INDEX_JOBS).sort()).toEqual(['audit_verify', 'delist_20bd', 'index_recompute', 'panel_aggregate', 'quarterly_review', 'three_flagged_days'])
    expect([...INDEX_JOB_ORDER].sort()).toEqual(Object.keys(INDEX_JOBS).sort())
    expect(INDEX_JOB_ORDER.indexOf('three_flagged_days')).toBeLessThan(INDEX_JOB_ORDER.indexOf('delist_20bd'))
  })
})
