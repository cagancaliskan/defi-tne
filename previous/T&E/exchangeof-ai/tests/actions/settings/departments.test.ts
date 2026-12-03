/* The department actions (lib/actions/settings/departments.ts; Round 3 · Stage 3, 0107).

     1. An owner or an admin (`settings.members.write`) creates, renames, archives and places; any
        other seat is `permission_denied` and nothing is written; an impersonated session writes
        nothing (`impersonation_refused`).
     2. A company only: a personal account is `department_company_only`, before any SQL.
     3. A name is trimmed and 1–80 characters (zod) — an empty or a long one is `invalid` on the field.
     4. Every write runs as the acting person (`asStaff(session.userId)`); a refusal the database
        raises reads back as the rule's code — a duplicate live name `department_name_taken` (23505),
        0107's owner-or-admin check `permission_denied`, an archived department `department_archived`.
     5. A rename or an archive that changes no row (another company's, already archived) is
        `not_found`; placing someone who holds no seat here is `not_found`; "No department" deletes
        the row; a department is an upsert of the one row.
     6. Each success is one audit row on the company's chain, names the department or the person, and
        returns to the sheet it came from (`to`).

   The session, the SQL, the audit writer and the idempotency store are mocked, as in
   tests/actions/auth/members.test.ts; the database half is tests/db/departments.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  executed: [] as { text: string; values: unknown[]; actor: string | null }[],
  answers: [] as unknown[][],
  fail: null as null | { code?: string; message: string },
  /** Fail only the statement with this index (0-based) in the call, when `fail` is set. */
  failAt: null as number | null,
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Selin Tanrıkulu',
    email: 'selin@anadolu.example',
    status: 'active',
    locale: 'tr',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Anadolu Enerji',
    role: 'admin' as string,
    orgType: 'customer' as string,
    accountKind: 'company' as string,
    kybTier: 'T2',
    grants: [] as string[],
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
      const e = Object.assign(new Error(h.fail.message), h.fail.code ? { code: h.fail.code } : {})
      throw e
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
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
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
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined }))

const { createDepartmentAction, renameDepartmentAction, archiveDepartmentAction, setMemberDepartmentAction } = await import('@/lib/actions/settings/departments')
const { SETTINGS_ACTIONS } = await import('@/lib/actions/settings/registry')

const IDLE = { status: 'idle' } as const
const DEPT = '44444444-4444-4444-8444-444444444444'
const PERSON = '33333333-3333-4333-8333-333333333333'
let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  f.append('idempotencyKey', `departments-key-${++seq}`)
  return f
}
const create = (name: string) => createDepartmentAction(IDLE, form({ name }))
const rename = (name: string, departmentId = DEPT) => renameDepartmentAction(IDLE, form({ departmentId, name }))
const archive = (departmentId = DEPT) => archiveDepartmentAction(IDLE, form({ departmentId }))
const assign = (departmentId: string, memberUserId = PERSON) => setMemberDepartmentAction(IDLE, form({ memberUserId, departmentId }))
const writes = () => h.executed.filter((q) => /^(insert|update|delete)/.test(q.text))
const rowsOf = (action: string) => h.audited.filter((a) => a.action === action && a.meta?.outcome === undefined)

beforeEach(() => {
  h.executed.length = 0
  h.answers.length = 0
  h.audited.length = 0
  h.fail = null
  h.failAt = null
  h.session.role = 'admin'
  h.session.orgType = 'customer'
  h.session.accountKind = 'company'
  h.session.impersonatedBy = null
})

describe('who may', () => {
  it('an admin and an owner create; the write runs as the person acting', async () => {
    h.answers.push([{ id: DEPT }])
    const state = await create('  Üretim  ')
    expect(state).toMatchObject({ status: 'ok', code: 'department_created', to: '/settings?section=people&sheet=departments' })
    expect(writes()).toHaveLength(1)
    expect(writes()[0]!.text).toMatch(/^insert into core\.department \(tenant_id, name\)/)
    expect(writes()[0]!.values).toContain('Üretim')
    expect(writes()[0]!.actor).toBe(h.session.userId)
    expect(rowsOf('settings.department.create')).toEqual([
      { action: 'settings.department.create', resource: `department:${DEPT}`, meta: { tenantId: h.session.organizationId, name: 'Üretim' } },
    ])
    h.session.role = 'owner'
    h.answers.push([{ id: DEPT }])
    expect(await create('Ticaret')).toMatchObject({ status: 'ok' })
  })

  it('finance, a viewer and a trader are refused before any SQL', async () => {
    for (const role of ['finance', 'viewer', 'trader', 'engineer']) {
      h.session.role = role
      expect(await create('Nope')).toMatchObject({ status: 'refused', code: 'permission_denied' })
      expect(await assign('none')).toMatchObject({ status: 'refused', code: 'permission_denied' })
    }
    expect(h.executed).toEqual([])
  })

  it('an impersonated session writes nothing', async () => {
    h.session.role = 'owner'
    h.session.impersonatedBy = '99999999-9999-4999-8999-999999999999'
    expect(await create('Nope')).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toEqual([])
  })

  it('a personal account has no departments (department_company_only), nothing written', async () => {
    h.session.role = 'owner'
    h.session.accountKind = 'personal'
    expect(await create('Mine')).toMatchObject({ status: 'refused', code: 'department_company_only' })
    expect(await assign(DEPT)).toMatchObject({ status: 'refused', code: 'department_company_only' })
    expect(h.executed).toEqual([])
  })
})

describe('the name', () => {
  it('empty or longer than eighty characters is invalid on the field', async () => {
    expect(await create('   ')).toMatchObject({ status: 'invalid' })
    expect(await create('x'.repeat(81))).toMatchObject({ status: 'invalid' })
    expect(await rename('')).toMatchObject({ status: 'invalid' })
    expect(h.executed).toEqual([])
  })
})

describe("the database's refusals read as the rule", () => {
  it('a duplicate live name is department_name_taken', async () => {
    h.fail = { code: '23505', message: 'duplicate key value violates unique constraint "department_live_name"' }
    expect(await create('Üretim')).toMatchObject({ status: 'refused', code: 'department_name_taken' })
    expect(rowsOf('settings.department.create')).toEqual([])
  })

  it("0107's owner-or-admin check is permission_denied; an archived department is department_archived", async () => {
    h.fail = { code: '42501', message: 'department_by_owner_or_admin: only an owner or an admin of the company changes its departments (0107; settings.members.write)' }
    expect(await create('Üretim')).toMatchObject({ status: 'refused', code: 'permission_denied' })
    // The seat read answers; the upsert after it fails by 0107's rule.
    h.executed.length = 0
    h.answers.push([{ user_id: PERSON }])
    h.fail = { code: '42501', message: 'department_archived: nobody joins an archived department (0107)' }
    h.failAt = 1
    expect(await assign(DEPT)).toMatchObject({ status: 'refused', code: 'department_archived' })
    expect(rowsOf('settings.department.assign')).toEqual([])
  })
})

describe('what a write changes', () => {
  it('a rename that changes no row is not_found; one that does is audited with the old name', async () => {
    h.session.role = 'owner'
    expect(await rename('New')).toMatchObject({ status: 'error', code: 'not_found' })
    h.answers.push([{ id: DEPT, before: 'Old' }])
    expect(await rename('New')).toMatchObject({ status: 'ok', code: 'department_renamed', to: `/settings?section=people&sheet=department&id=${DEPT}` })
    expect(rowsOf('settings.department.rename')).toEqual([
      { action: 'settings.department.rename', resource: `department:${DEPT}`, meta: { tenantId: h.session.organizationId, name: 'New', from: 'Old' } },
    ])
  })

  it('an archive counts the people it unassigns, stamps the business clock and is audited', async () => {
    h.answers.push([{ n: 3 }], [{ id: DEPT }])
    expect(await archive()).toMatchObject({ status: 'ok', code: 'department_ended', to: '/settings?section=people&sheet=departments' })
    const upd = writes().find((q) => q.text.startsWith('update core.department'))
    expect(upd?.text).toContain('archived_at = ops.now()')
    expect(upd?.text).toContain('archived_at is null')
    expect(rowsOf('settings.department.archive')).toEqual([
      { action: 'settings.department.archive', resource: `department:${DEPT}`, meta: { tenantId: h.session.organizationId, unassigned: 3 } },
    ])
  })

  it('an archive of an archived or foreign department is not_found and audits no success', async () => {
    h.answers.push([{ n: 0 }], [])
    expect(await archive()).toMatchObject({ status: 'error', code: 'not_found' })
    expect(rowsOf('settings.department.archive')).toEqual([])
  })

  it('placing: not a member is not_found; a department is one upserted row; "No department" deletes it', async () => {
    expect(await assign(DEPT)).toMatchObject({ status: 'error', code: 'not_found' })
    expect(writes()).toEqual([])

    h.answers.push([{ user_id: PERSON }])
    expect(await assign(DEPT)).toMatchObject({ status: 'ok', code: 'department_assigned', to: `/settings?section=people&sheet=member&id=${PERSON}` })
    expect(writes().at(-1)!.text).toMatch(/^insert into core\.member_department .* on conflict \(tenant_id, user_id\) do update set department_id = excluded\.department_id$/)

    h.answers.push([{ user_id: PERSON }])
    expect(await assign('none')).toMatchObject({ status: 'ok', code: 'department_assigned' })
    expect(writes().at(-1)!.text).toMatch(/^delete from core\.member_department where tenant_id = \?::uuid and user_id = \?::uuid$/)
    expect(rowsOf('settings.department.assign').map((r) => r.meta?.department)).toEqual([DEPT, 'none'])
  })

  it('a department id that is not a uuid, and not none, is invalid', async () => {
    expect(await assign('marketing')).toMatchObject({ status: 'invalid' })
    expect(h.executed).toEqual([])
  })
})

describe('the register fragment', () => {
  it('names the four actions, one verb, one audit action each', () => {
    // The departments' own rows (the register also names Invoice details, L9, and Slack notifications, SEAMS item 9).
    expect(SETTINGS_ACTIONS.filter((a) => a.name.startsWith('settings/departments.')).map((a) => [a.name, a.permission, a.auditAction])).toEqual([
      ['settings/departments.createDepartmentAction', 'settings.members.write', 'settings.department.create'],
      ['settings/departments.renameDepartmentAction', 'settings.members.write', 'settings.department.rename'],
      ['settings/departments.archiveDepartmentAction', 'settings.members.write', 'settings.department.archive'],
      ['settings/departments.setMemberDepartmentAction', 'settings.members.write', 'settings.department.assign'],
    ])
  })
})
