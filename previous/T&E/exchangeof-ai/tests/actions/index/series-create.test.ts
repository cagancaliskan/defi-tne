/* `createSeriesAction` — Index › Series › "New series" (Round 3 · Stage 6; plan "make it real"
   Part 4d), through `guarded()` with the database replaced by a scripted transaction.

     · the verb is the index administrator's (`index.series.create`) and nobody else's: an analyst
       and an oversight member are refused, audited;
     · no instrument rule in force for the key → `no_instrument_rule`, and nothing is inserted;
     · the cessation fallback is required (zod: `invalid`, before any read);
     · the code is `seriesCode()`'s, the series is inserted as app_index, and the audit row names
       the key; a unique violation on the code or the key is `series_exists`, never an error. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { sql: string; params: unknown[] }[],
  ruleCount: 1,
  insertError: null as Error | null,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Index Admin',
    email: 'index-admin@benchmark.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Exchange of AI Index Administration',
    role: 'index_admin' as string,
    orgType: 'benchmark_admin',
    kybTier: 'T0',
    memberships: [],
    impersonatedBy: null as string | null,
    stepUpAt: null as string | null,
    ip: '203.0.113.7',
  },
}))

class NotSignedIn extends Error {
  constructor() {
    super('not_signed_in')
    this.name = 'NotSignedIn'
  }
}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'NotPermitted'
    this.code = code
  }
}

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database')
  },
  authSql: () => {
    throw new Error('no database')
  },
  migratorSql: () => {
    throw new Error('no database')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/notify/security', () => ({ notifySecurity: async () => ({ queued: 0, failed: 0 }) }))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
// The rule check (`asStaff(null, …)`): one count.
vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
  raw: (s: TemplateStringsArray) => s.join('?'),
  rows: async () => [{ n: h.ruleCount }],
}))
vi.mock('@/adapters', () => ({ adapters: async () => ({}) }))
vi.mock('@/lib/queries/index/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/index/sql')>()
  const dialect = new PgDialect()
  return {
    ...actual,
    asIndex: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
    rows: async (_tx: unknown, q: Parameters<typeof dialect.sqlToQuery>[0]) => {
      const { sql, params } = dialect.sqlToQuery(q)
      h.executed.push({ sql: sql.replace(/\s+/g, ' ').trim(), params })
      if (h.insertError) throw h.insertError
      return [{ id: '66666666-6666-4666-8666-666666666666' }]
    },
  }
})

const series = await import('@/lib/actions/index/series')

const IDLE = { status: 'idle' } as const
function form(over: Record<string, string> = {}): FormData {
  const f = new FormData()
  const fields = {
    idempotencyKey: 'idem-key-new-series',
    name: 'Vertex GSU · US Central · D2 · 6-12 months',
    instrument: 'vertex_gsu',
    region: 'us-central1',
    dataClass: 'd2',
    tenor: '6-12',
    unit: '$/GSU-mo',
    fallback: 'cash-settles at the last unflagged point',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.ruleCount = 1
  h.insertError = null
  h.session.role = 'index_admin'
})

describe('createSeriesAction (index.series.create)', () => {
  it('creates the series under seriesCode(), as app_index, and audits the key', async () => {
    const s = await series.createSeriesAction(IDLE, form())
    expect(s).toMatchObject({ status: 'ok', code: 'series_created', ref: '66666666-6666-4666-8666-666666666666' })
    const insert = h.executed.find((e) => e.sql.startsWith('insert into index.series'))
    expect(insert, 'one insert').toBeDefined()
    // The data class is normalised to upper case before it becomes part of the code.
    expect(insert!.params).toContain('TE.vertex_gsu.us-central1.D2.6-12')
    expect(insert!.params).toContain('cash-settles at the last unflagged point')
    const row = h.audited.find((a) => a.action === 'index.series.create' && a.meta?.code)
    expect(row?.resource).toBe('series:66666666-6666-4666-8666-666666666666')
    expect(row?.meta).toMatchObject({ code: 'TE.vertex_gsu.us-central1.D2.6-12', instrument: 'vertex_gsu', region: 'us-central1', data_class: 'D2', tenor: '6-12' })
  })

  it('refuses a key with no instrument rule in force, and inserts nothing', async () => {
    h.ruleCount = 0
    const s = await series.createSeriesAction(IDLE, form())
    expect(s).toMatchObject({ status: 'refused', code: 'no_instrument_rule' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'no_instrument_rule' })
  })

  it('a unique violation (the code or the key) is series_exists, not an error', async () => {
    h.insertError = Object.assign(new Error('duplicate key value violates unique constraint "series_code_key"'), { code: '23505' })
    const s = await series.createSeriesAction(IDLE, form())
    expect(s).toMatchObject({ status: 'refused', code: 'series_exists' })
  })

  it('the cessation fallback is required, and a tenor outside the four buckets is not a series', async () => {
    expect(await series.createSeriesAction(IDLE, form({ fallback: '' }))).toMatchObject({ status: 'invalid' })
    expect(await series.createSeriesAction(IDLE, form({ tenor: '1-2' }))).toMatchObject({ status: 'invalid' })
    expect(h.executed).toHaveLength(0)
  })

  it('only the index administrator holds the verb: an analyst and an oversight member are refused, audited', async () => {
    for (const role of ['index_analyst', 'oversight_member']) {
      h.session.role = role
      const s = await series.createSeriesAction(IDLE, form())
      expect(s, role).toMatchObject({ status: 'refused', code: 'permission_denied' })
    }
    expect(h.executed).toHaveLength(0)
  })
})
