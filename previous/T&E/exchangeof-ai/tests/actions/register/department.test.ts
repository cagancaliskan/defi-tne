/* A commitment's department (lib/actions/register/department.ts; Round 3 · Stage 3, 0208) —
   through `guardedRegister()` with the staff door scripted.

     1. `register.commitment.write` (owner, admin, finops) files; a viewer, a finance seat and the
        officers are `permission_denied` and nothing is written; an impersonated session writes
        nothing (`impersonation_refused`).
     2. Every write runs as the acting person (`asStaff(session.userId)`): THIS company's commitment
        is matched by id and tenant first — another company's, or none, is `not_found` before any
        write; a department is an upsert of the one row; `none` deletes it.
     3. A refusal the database raises reads back as the rule's code: 0208's writer check
        `permission_denied`, an ended department `department_archived`, another company's
        department `not_found`.
     4. One audit row on the company's chain, naming the commitment, the department (or `none`) and
        what it was; `ok` carries the department in `detail`, so the island re-reads the page.

   The session, the SQL, the audit writer and the idempotency store are mocked, as in
   tests/actions/settings/departments.test.ts; the database half is tests/db/departments.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  executed: [] as { text: string; values: unknown[]; actor: string | null }[],
  answers: [] as unknown[][],
  fail: null as null | { code?: string; message: string },
  failAt: null as number | null,
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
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
    orgType: 'customer' as string,
    accountKind: 'company' as string,
    kybTier: 'T2',
    grants: [] as string[],
    activeMembers: 5,
    memberships: [{ organizationId: '22222222-2222-4222-8222-222222222222' }],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
    stepUpAt: null as string | null,
  },
}))

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'NotPermitted'
    this.code = code
  }
}

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/queries/auth/sql', () => {
  const record = (actor: string | null, q: { text: string; values: unknown[] }) => {
    h.executed.push({ text: q.text.replace(/\s+/g, ' ').trim(), values: q.values, actor })
    if (h.fail && (h.failAt === null || h.failAt === h.executed.length - 1)) {
      throw Object.assign(new Error(h.fail.message), h.fail.code ? { code: h.fail.code } : {})
    }
    return h.answers.shift() ?? []
  }
  let actor: string | null = null
  return {
    raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
    rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => record(actor, q),
    asStaff: async <T,>(who: string | null, fn: (tx: unknown) => Promise<T>) => {
      actor = who
      return fn({ execute: async (q: { text: string; values: unknown[] }) => record(actor, q) })
    },
    readBootstrap: async <T,>(_w: string, fn: () => Promise<T>) => fn(),
    readOrNull: async <T,>(_w: string, fn: () => Promise<T>) => fn(),
    isMissingSchemaObject: () => false,
    isNotGranted: () => false,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    toIsoDate: (v: unknown) => (v == null ? null : String(v)),
  }
})
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string; orgType: string; role: string; kybTier: string; userId: string; accountKind: string; activeMembers: number }) => ({
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: s.accountKind, activeMembers: s.activeMembers,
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
vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'http://localhost:3000', auth: { api: {} } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

const { setCommitmentDepartmentAction } = await import('@/lib/actions/register/department')
const { REGISTER_ACTIONS } = await import('@/lib/actions/register/registry')

const IDLE = { status: 'idle' } as const
const COMMITMENT = '55555555-5555-4555-8555-555555555555'
const DEPT = '44444444-4444-4444-8444-444444444444'
const OTHER = '66666666-6666-4666-8666-666666666666'
let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  f.append('idempotencyKey', `department-key-${++seq}`)
  return f
}
const file = (departmentId: string, commitmentId = COMMITMENT) => setCommitmentDepartmentAction(IDLE, form({ commitmentId, departmentId }))
const writes = () => h.executed.filter((q) => /^(insert|update|delete)/.test(q.text))
const own = (from: string | null = null) => h.answers.push([{ department_id: from }])
const outcomeRows = () => h.audited.filter((a) => a.action === 'register.commitment.department')

beforeEach(() => {
  h.executed.length = 0
  h.answers.length = 0
  h.audited.length = 0
  h.fail = null
  h.failAt = null
  h.session.role = 'finops'
  h.session.impersonatedBy = null
})

describe('the registry row', () => {
  it('is register.commitment.write → register.commitment.department', () => {
    expect(REGISTER_ACTIONS.find((a) => a.name === 'register/department.setCommitmentDepartmentAction')).toEqual({
      name: 'register/department.setCommitmentDepartmentAction',
      permission: 'register.commitment.write',
      auditAction: 'register.commitment.department',
    })
  })
})

describe('who files a commitment under a department', () => {
  it.each(['owner', 'admin', 'finops'])('%s files it, as themselves, and the row is an upsert', async (role) => {
    h.session.role = role
    own(null)
    const out = await file(DEPT)
    expect(out).toMatchObject({ status: 'ok', code: 'commitment_department_set', detail: DEPT })
    expect(h.executed.every((q) => q.actor === h.session.userId)).toBe(true)
    // The company's own commitment first, by id AND tenant — a staff door reads every company.
    expect(h.executed[0]!.text).toMatch(/from register\.commitment c .* where c\.id = \?::uuid and c\.tenant_id = \?::uuid/)
    expect(h.executed[0]!.values).toEqual([COMMITMENT, h.session.organizationId])
    const w = writes()
    expect(w).toHaveLength(1)
    expect(w[0]!.text).toMatch(/^insert into register\.commitment_department .* on conflict \(commitment_id\) do update set department_id = excluded\.department_id/)
    expect(w[0]!.values).toEqual([COMMITMENT, h.session.organizationId, DEPT])
    expect(outcomeRows()).toEqual([expect.objectContaining({ resource: `commitment:${COMMITMENT}`, meta: { outcome: 'ok', department: DEPT, from: 'none' } })])
  })

  it.each(['viewer', 'finance', 'engineer', 'signing_officer', 'buyer_officer', 'trader'])('%s is refused at the door and nothing is written', async (role) => {
    h.session.role = role
    expect(await file(DEPT)).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toHaveLength(0)
  })

  it('an impersonated session writes nothing', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    expect(await file(DEPT)).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toHaveLength(0)
  })
})

describe('the row', () => {
  it('"none" deletes the row, scoped to the company, and the audit row says what it was', async () => {
    own(DEPT)
    expect(await file('none')).toMatchObject({ status: 'ok', detail: 'none' })
    const w = writes()
    expect(w).toHaveLength(1)
    expect(w[0]!.text).toBe('delete from register.commitment_department where commitment_id = ?::uuid and tenant_id = ?::uuid')
    expect(w[0]!.values).toEqual([COMMITMENT, h.session.organizationId])
    expect(outcomeRows()[0]!.meta).toEqual({ outcome: 'ok', department: 'none', from: DEPT })
  })

  it('another company’s commitment, or none, is not_found before anything is written', async () => {
    h.answers.push([])
    expect(await file(DEPT, OTHER)).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(writes()).toHaveLength(0)
    expect(outcomeRows()).toHaveLength(0)
  })

  it('a department id that is neither a uuid nor "none" is invalid on the field, and nothing is read', async () => {
    const out = await file('ticaret')
    expect(out).toMatchObject({ status: 'invalid' })
    expect(Object.keys((out as { fields: Record<string, string> }).fields)).toEqual(['departmentId'])
    expect(h.executed).toHaveLength(0)
  })
})

describe('what the database refuses reads back as the rule’s code', () => {
  it.each([
    ['commitment_department_by_writer: only a person who enters … (0208)', 'permission_denied'],
    ['department_archived: nothing new is filed under an archived department (0208)', 'department_archived'],
    ['department_other_company: the department belongs to another company (0208)', 'not_found'],
    ['commitment_other_company: the commitment belongs to another company (0208)', 'not_found'],
  ])('%s → %s', async (message, code) => {
    own(null)
    h.fail = { code: '42501', message }
    h.failAt = 1
    expect(await file(DEPT)).toMatchObject({ status: 'refused', code })
    expect(outcomeRows()).toHaveLength(0)
    expect(h.audited.at(-1)).toMatchObject({ action: 'register.commitment.department.request', meta: { outcome: 'refused', reason: code } })
  })

  it('any other failure is an error, never a refusal', async () => {
    own(null)
    h.fail = { code: '08006', message: 'connection lost' }
    h.failAt = 1
    expect(await file(DEPT)).toMatchObject({ status: 'error', code: 'action_failed' })
  })
})
