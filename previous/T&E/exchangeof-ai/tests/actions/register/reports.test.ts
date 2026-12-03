/* Generating a report (lib/actions/register/reports.ts) — SECURITY-R2 SEC2-054 (W3 A3 R6; B1-S N-11):
   a customer generates `scan`, `monthly` or `lease`, never `desk_baseline`, the Desk's frozen fee
   baseline (05 §3; Invariant 19). A customer who could mint it would hold an outside report
   titled "desk baseline" that the Desk never countersigned. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  generated: [] as { kind: string }[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Sam Lee',
    email: 'sam@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind Systems',
    role: 'finops' as string,
    orgType: 'customer',
    kybTier: 'T2',
    grants: [] as string[],
    accountKind: 'company',
    activeMembers: 4,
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
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 4,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, tenantId: i.tenantId, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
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

vi.mock('@/lib/report/generate', () => ({
  generateReport: async (_actor: unknown, input: { kind: string }) => {
    h.generated.push({ kind: input.kind })
    return { status: 'ok', id: 'report-1', token: 't0k3n', gate: { month: '2026-08', worstDeltaPct: null, blockedSources: [] } }
  },
}))

const { generateReportAction } = await import('@/lib/actions/register/reports')

const IDLE = { status: 'idle' } as const
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const generate = (kind: string) => generateReportAction(IDLE, form({ idempotencyKey: 'idem-key-0001', kind }))

beforeEach(() => {
  h.audited.length = 0
  h.generated.length = 0
  h.session.role = 'finops'
  h.session.impersonatedBy = null
})

describe('generateReportAction — the kinds a customer generates (SEC2-054)', () => {
  it.each(['scan', 'monthly', 'lease'])('%s is generated', async (kind) => {
    expect(await generate(kind)).toMatchObject({ status: 'ok', code: 'report_generated' })
    expect(h.generated).toEqual([{ kind }])
  })

  it('desk_baseline is invalid, and no report is minted', async () => {
    expect(await generate('desk_baseline')).toMatchObject({ status: 'invalid', fields: { kind: expect.any(String) } })
    expect(h.generated).toHaveLength(0)
  })
})
