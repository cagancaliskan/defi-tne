/* Reports' Generate sheet "For: the whole company · <department>" (Round 4 · Part 2, debt #84).

   A department is a label and a filter, never a permission (ADR-0017), and the label is already
   in `register.commitment_department` (0208) — so a report for one department is a filter and a
   heading, not a migration:

     1. `generateReportAction` takes an optional `departmentId`. Empty is the whole company. An id
        is resolved in the tenant's own session against its LIVE departments (`liveDepartmentsIn`,
        the chips' read): another company's, an archived one or a made-up id is `not_found`, with
        its audit row, and nothing is generated. A malformed id is a rejected field.
     2. The resolved department goes to `generateReport` and into the audit row's detail.
     3. `generateReport` stores it as `params.departmentId` and freezes `results.department`
        ({ id, name }); a whole-company report's params and results carry no department key.
     4. `collectResultsIn` reads only the commitments filed under that department (by their LIVE
        department, the Commitments chip's rule): blocks 0, 2–4, 6, 7 and the commitment gaps of
        block 8. An umbrella is known by the whole book, so a parent filed in the department whose
        child is filed elsewhere is still never forecast as a leaf. Usage blocks stay the company's.

   The session, the SQL, the audit writer and the idempotency store are mocked, as in
   tests/actions/register/reports.test.ts; the department reads are scripted. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>

const PLATFORM = { id: '44444444-4444-4444-8444-444444444444', name: 'Platform' }
const RESEARCH = { id: '55555555-5555-4555-8555-555555555555', name: 'Research' }
const OTHER_COMPANY = '66666666-6666-4666-8666-666666666666'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  generated: [] as { kind: string; department: unknown }[],
  live: [] as { id: string; name: string }[],
  filed: new Map<string, string>(),
  book: [] as Record<string, unknown>[],
  forecasts: new Map<string, Record<string, unknown>>(),
  real: false,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Can Özkan',
    email: 'can@anadolu.example',
    status: 'active',
    locale: 'tr',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Anadolu Enerji',
    role: 'finops' as string,
    orgType: 'customer',
    kybTier: 'T2',
    grants: [] as string[],
    accountKind: 'company',
    activeMembers: 5,
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
  },
}))

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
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
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string; orgType: string; role: string; kybTier: string; userId: string }) => ({
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 5, departments: 2,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

/* Every SQL statement this suite reaches, recorded; the two the generator needs a row from are
   answered (the tenant's name, the inserted run). */
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    if (text.startsWith('select display_name, jurisdiction from core.tenant')) return [{ display_name: 'Anadolu Enerji', jurisdiction: 'TR' }]
    if (text.startsWith('insert into register.report_run')) return [{ id: 'report-1' }]
    return []
  }
  const tx = { execute: async (q: unknown) => run(q as never) }
  return {
    ...actual,
    asRegisterTenant: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
    one: async (_tx: unknown, q: unknown) => run(q as never)[0] ?? null,
  }
})
vi.mock('@/lib/db/withSession', () => ({
  withSession: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({ execute: async () => [] }),
}))
// The department reads are scripted; the filter itself (`commitmentPasses`) is the real one.
vi.mock('@/lib/queries/register/department-filter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/queries/register/department-filter')>()),
  liveDepartmentsIn: async () => h.live,
  commitmentDepartmentsIn: async () => h.filed,
}))
vi.mock('@/lib/queries/register/commitments', () => ({ listCommitmentsIn: async () => h.book }))
vi.mock('@/lib/queries/register/computations', () => ({
  latestForecastsIn: async () => h.forecasts,
  latestSpreadsIn: async () => new Map(),
  latestLeasesIn: async () => new Map(),
}))
vi.mock('@/lib/queries/register/views', () => ({
  priceView: async () => ({ windowDays: 90, blended: null, byProvider: [] }),
  positionView: async () => ({ blast: [] }),
}))
vi.mock('@/lib/queries/register/reports', async (importOriginal) => {
  const { dec } = await import('@/domain/decimal')
  return {
    ...(await importOriginal<typeof import('@/lib/queries/register/reports')>()),
    reconGateIn: async () => ({ month: '2026-08', worstDeltaPct: dec('0.10'), blocked: false, blockedSources: [] }),
  }
})
/* The action's generator: the real one when a test asks for it (`h.real`), else a recorder. */
vi.mock('@/lib/report/generate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/report/generate')>()
  return {
    ...actual,
    generateReport: async (actor: Parameters<typeof actual.generateReport>[0], input: Parameters<typeof actual.generateReport>[1]) => {
      h.generated.push({ kind: input.kind, department: input.department ?? null })
      if (h.real) return actual.generateReport(actor, input)
      return { status: 'ok', id: 'report-1', token: 't0k3n', gate: { month: '2026-08', worstDeltaPct: null, blockedSources: [] } }
    },
  }
})

const { generateReportAction } = await import('@/lib/actions/register/reports')
const { collectResultsIn, scopedToDepartment } = await import('@/lib/report/generate')
const { dec } = await import('@/domain/decimal')

const IDLE = { status: 'idle' } as const
let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  f.append('idempotencyKey', `report-dept-key-${++seq}`)
  return f
}
const generate = (departmentId?: string) => generateReportAction(IDLE, form({ kind: 'monthly', ...(departmentId === undefined ? {} : { departmentId }) }))
const outcomeRows = () => h.audited.filter((a) => a.action === 'register.report.generate')

/* A small book: two commitments in Platform (one an umbrella over a Research child), one in
   Research, one filed nowhere, one filed under a department archived since (absent from `filed`,
   which carries live departments only). */
const C = (id: string, label: string, over: Record<string, unknown> = {}) => ({
  id, label, provider: 'anthropic', kind: 'prepaid', amount: '1000', currency: 'USD', amountUsdRef: null, startsOn: '2026-01-01', endsOn: '2026-12-31',
  rollover: 'none', dataQuality: 'verified', parentCommitmentId: null, clauseRefs: {}, ...over,
})
const F = (commitmentId: string, p50: string) => ({
  commitmentId, currency: 'USD', quality: 'medium', daysObserved: 90, requiredRunRate: '10', observedRunRate: '8', strandedP10: p50, strandedP50: p50, strandedP90: p50,
  exhaustionDateP50: null, lockDate: null, deferredValue: null, ambiguityFlag: false, modelVersion: 'strand-v0.1', remaining: '100', consumedToDate: '900', observedCum: [], p50Cum: [],
})
const UMBRELLA = 'a0000000-0000-4000-8000-000000000001'
const P_LEAF = 'a0000000-0000-4000-8000-000000000002'
const R_CHILD = 'a0000000-0000-4000-8000-000000000003'
const NOWHERE = 'a0000000-0000-4000-8000-000000000004'
const R_LEAF = 'a0000000-0000-4000-8000-000000000005'

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.generated.length = 0
  h.real = false
  h.live = [PLATFORM, RESEARCH]
  h.book = [
    C(UMBRELLA, 'Platform umbrella'),
    C(P_LEAF, 'Platform API', { dataQuality: 'entered' }),
    C(R_CHILD, 'Research child', { parentCommitmentId: UMBRELLA }),
    C(NOWHERE, 'Unfiled'),
    C(R_LEAF, 'Research GPUs'),
  ]
  h.filed = new Map([
    [UMBRELLA, PLATFORM.id],
    [P_LEAF, PLATFORM.id],
    [R_CHILD, RESEARCH.id],
    [R_LEAF, RESEARCH.id],
  ])
  h.forecasts = new Map([
    [UMBRELLA, F(UMBRELLA, '999')],
    [P_LEAF, F(P_LEAF, '100')],
    [R_CHILD, F(R_CHILD, '200')],
    [NOWHERE, F(NOWHERE, '400')],
    [R_LEAF, F(R_LEAF, '800')],
  ])
})

describe('generateReportAction — For: the whole company, or one department (#84)', () => {
  it('no department, or an empty one, is the whole company', async () => {
    expect(await generate()).toMatchObject({ status: 'ok', code: 'report_generated' })
    expect(await generate('')).toMatchObject({ status: 'ok', code: 'report_generated' })
    expect(h.generated).toEqual([
      { kind: 'monthly', department: null },
      { kind: 'monthly', department: null },
    ])
    expect(outcomeRows()[0]?.meta).toMatchObject({ outcome: 'ok', department_id: null })
  })

  it('a live department of this company is resolved to its name and generated for', async () => {
    expect(await generate(PLATFORM.id.toUpperCase())).toMatchObject({ status: 'ok', code: 'report_generated' })
    expect(h.generated).toEqual([{ kind: 'monthly', department: PLATFORM }])
    expect(outcomeRows()[0]?.meta).toMatchObject({ outcome: 'ok', kind: 'monthly', department_id: PLATFORM.id })
    // The read ran in the tenant's own session, against live departments only.
    expect(h.executed).toHaveLength(0) // scripted: liveDepartmentsIn is the chips' own read
  })

  it.each([
    ['another company’s department', OTHER_COMPANY],
    ['an archived department (no longer live)', '77777777-7777-4777-8777-777777777777'],
  ])('%s is `not_found`, recorded, and nothing is generated', async (_what, id) => {
    expect(await generate(id)).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(h.generated).toEqual([])
    expect(h.audited.at(-1)).toMatchObject({ action: 'register.report.generate.request', meta: { outcome: 'refused', reason: 'not_found' } })
  })

  it('a company with no departments left is refused a department report', async () => {
    h.live = []
    expect(await generate(PLATFORM.id)).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(h.generated).toEqual([])
  })

  it('a malformed id is a rejected field, never a query', async () => {
    expect(await generate("x' or 1=1 --")).toMatchObject({ status: 'invalid', fields: { departmentId: expect.any(String) } })
    expect(h.generated).toEqual([])
  })

  it('stored as params.departmentId, frozen with its name in results.department', async () => {
    h.real = true
    expect(await generate(PLATFORM.id)).toMatchObject({ status: 'ok', code: 'report_generated' })
    const insert = h.executed.find((q) => q.text.startsWith('insert into register.report_run'))
    expect(insert).toBeDefined()
    const jsons = insert!.params.filter((p): p is string => typeof p === 'string' && p.startsWith('{')).map((p) => JSON.parse(p) as Record<string, unknown>)
    const params = jsons.find((j) => 'as_of' in j)
    const results = jsons.find((j) => j.schema === 'report-results-v1')
    expect(params).toMatchObject({ departmentId: PLATFORM.id, recon_month: '2026-08' })
    expect(results?.department).toEqual(PLATFORM)
  })

  it('a whole-company report carries no department key, in params or in results', async () => {
    h.real = true
    await generate()
    const insert = h.executed.find((q) => q.text.startsWith('insert into register.report_run'))!
    const jsons = insert.params.filter((p): p is string => typeof p === 'string' && p.startsWith('{')).map((p) => JSON.parse(p) as Record<string, unknown>)
    for (const j of jsons) {
      expect('departmentId' in j).toBe(false)
      expect('department' in j).toBe(false)
    }
  })
})

describe('collectResultsIn — scoped through commitment_department (#84)', () => {
  const input = (department: { id: string; name: string } | null) => ({
    asOf: '2026-09-14',
    observedAt: '2026-09-14T09:00:00.000Z',
    gate: { month: '2026-08', worstDeltaPct: dec('0.10'), blocked: false, blockedSources: [] },
    price: { windowDays: 90, blended: null, byProvider: [] } as never,
    position: { blast: [] } as never,
    department,
  })
  const tx = { execute: async () => [] } as never

  it('the whole company: every commitment, every leaf forecast, no department key', async () => {
    const r = await collectResultsIn(tx, input(null))
    expect(r.commitments.map((c) => c.id)).toEqual([UMBRELLA, P_LEAF, R_CHILD, NOWHERE, R_LEAF])
    // The umbrella is not forecast twice (05 §2.4 ①): 100 + 200 + 400 + 800.
    expect(r.forecasts.map((f) => f.commitmentId)).toEqual([P_LEAF, R_CHILD, NOWHERE, R_LEAF])
    expect(r.headline.expectedStranded).toBe('1500')
    expect('department' in r).toBe(false)
  })

  it('Platform: only what is filed under it — and its umbrella is still known as one', async () => {
    const r = await collectResultsIn(tx, input(PLATFORM))
    expect(r.department).toEqual(PLATFORM)
    expect(r.commitments.map((c) => c.id)).toEqual([UMBRELLA, P_LEAF])
    // The umbrella's child is Research's, yet the umbrella is never forecast as a leaf.
    expect(r.forecasts.map((f) => f.commitmentId)).toEqual([P_LEAF])
    expect(r.headline.expectedStranded).toBe('100')
    expect(r.headline.counted).toBe(1)
    // Block 8's commitment gaps are Platform's alone.
    const unverified = r.gaps.filter((g) => g.code === 'forecast_unverified').map((g) => g.subject)
    expect(unverified).toEqual(['Platform API'])
  })

  it('Research: its two, the child of another department’s umbrella included', async () => {
    const r = await collectResultsIn(tx, input(RESEARCH))
    expect(r.commitments.map((c) => c.id)).toEqual([R_CHILD, R_LEAF])
    expect(r.headline.expectedStranded).toBe('1000')
  })

  it('a commitment filed nowhere, or under an archived department, is in no department’s report', async () => {
    for (const d of [PLATFORM, RESEARCH]) {
      const ids = (await collectResultsIn(tx, input(d))).commitments.map((c) => c.id)
      expect(ids).not.toContain(NOWHERE)
    }
    expect(scopedToDepartment([{ id: NOWHERE }], new Map(), PLATFORM)).toEqual([])
    expect(scopedToDepartment([{ id: P_LEAF }], new Map([[P_LEAF, PLATFORM.id]]), PLATFORM)).toEqual([{ id: P_LEAF }])
  })

  it('a department with nothing filed under it is an honest empty report, never the company’s', async () => {
    const r = await collectResultsIn(tx, input({ id: '88888888-8888-4888-8888-888888888888', name: 'Legal' }))
    expect(r.commitments).toEqual([])
    expect(r.forecasts).toEqual([])
    expect(r.headline.expectedStranded).toBeNull()
  })
})
