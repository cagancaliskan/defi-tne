/* `createOrgAction` + lib/actions/admin/org-create.ts — Admin › Organisations › "Create
   organisation" (Round 3 · Stage 6; plan "make it real" Part 4d).

   Pure TypeScript, no database (tests/actions/** convention): the session, audit writer,
   idempotency store, the staff transaction and `createTenant` itself are scripted; the service's
   own rules run for real. Held here:
     · a fresh "Confirm it's you" before anything is read (SEC-011);
     · the refusals, by name: `staff_org_exists` (te_staff), `index_org_exists` (a second index
       administrator), `first_person_no_account`, `first_person_has_seat`, and the database's
       0104 `barrier_membership:` lifted to `org_type_exclusivity`, 23505 on
       `tenant_one_benchmark_admin` to `index_org_exists`;
     · `createTenant` is handed `reason: 'staff_created'`, the type's owner role and the operating
       organisation's country; its `after` step activates a waitlisted account and closes the
       person's open waitlist entry; the person is mailed `waitlist.approved` with a sign-in link;
       the audit row is `admin.orgs.create`;
     · a customer is never made here (zod). */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

type Q = { text: string; values: unknown[] }

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  mailed: [] as Record<string, unknown>[],
  executed: [] as string[],
  created: [] as Record<string, unknown>[],
  existing: false,
  person: { id: '44444444-4444-4444-8444-444444444444', name: 'Pınar Provider', email: 'pinar@azure.example', locale: 'tr', status: 'waitlisted', seats: 0 } as null | Record<string, unknown>,
  seatsAtCommit: 0,
  createError: null as unknown,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ops Admin',
    email: 'ops@te-staff.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Exchange of AI',
    role: 'ops_admin' as string,
    orgType: 'te_staff' as const,
    kybTier: 'T0' as const,
    memberships: [],
    impersonatedBy: null as string | null,
    stepUpAt: null as string | null,
    ip: '203.0.113.9',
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

vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push(input)
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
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
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'http://localhost:3000' }))
vi.mock('@/lib/queries/auth/outbox', () => ({
  enqueueOutbox: async (m: Record<string, unknown>) => {
    h.mailed.push(m)
    return { outboxId: 'o1' }
  },
}))

const tag = (strings: readonly string[], ...values: unknown[]): Q => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values })

/* The staff transaction: answers by statement. */
async function answer(q: Q): Promise<Record<string, unknown>[]> {
  h.executed.push(q.text)
  if (q.text.startsWith('select id::text as id from core.tenant where org_type')) return h.existing ? [{ id: 'x' }] : []
  if (q.text.includes('from auth."user" u')) return h.person ? [h.person] : []
  if (q.text.startsWith('select count(*)::int as n from auth.member')) return [{ n: h.seatsAtCommit }]
  if (q.text.startsWith('update auth."user" set status')) return h.person?.status === 'waitlisted' ? [{ id: h.person.id }] : []
  if (q.text.startsWith('update core.waitlist_entry')) return [{ id: 'w1' }]
  return []
}
const tx = { execute: async (q: Q) => answer(q) }

vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: async <T,>(_u: unknown, fn: (t: unknown) => Promise<T>) => fn(tx),
  raw: tag,
  rows: async (_t: unknown, q: Q) => answer(q),
}))
vi.mock('@/lib/queries/admin/sql', () => ({
  asAdmin: async <T,>(_s: unknown, fn: (t: unknown) => Promise<T>) => fn(tx),
  raw: tag,
  rows: async (_t: unknown, q: Q) => (q.text.includes('jurisdiction') ? [{ jurisdiction: 'TR' }] : answer(q)),
}))
vi.mock('@/lib/actions/auth/create-tenant', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/actions/auth/create-tenant')>()
  return {
    ...actual,
    createTenant: async (args: Record<string, unknown>, hooks: { before?: (t: unknown) => Promise<void>; after?: (t: unknown, m: { organizationId: string; memberId: string }) => Promise<void> } = {}) => {
      // The real input schema still has to accept what the door hands it.
      actual.CreateTenantInput.parse(args)
      h.created.push(args)
      if (hooks.before) await hooks.before(tx)
      if (h.createError) throw h.createError
      const made = { organizationId: '55555555-5555-4555-8555-555555555555', memberId: '66666666-6666-4666-8666-666666666666' }
      if (hooks.after) await hooks.after(tx, made)
      return { ...made, slug: actual.slugify(String(args.displayName)), orgType: args.orgType, kybTier: 'T0' }
    },
  }
})

const { createOrgAction } = await import('@/lib/actions/admin/orgs')
const { orgCreateRefusalFromDb } = await import('@/lib/actions/admin/org-create')

const IDLE = { status: 'idle' } as const
function form(over: Record<string, string> = {}): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries({ orgType: 'provider', name: 'Microsoft Azure', firstEmail: 'Pinar@Azure.example', idempotencyKey: 'k'.repeat(12), ...over })) f.append(k, v)
  return f
}

beforeEach(() => {
  h.audited.length = 0
  h.mailed.length = 0
  h.executed.length = 0
  h.created.length = 0
  h.existing = false
  h.person = { id: '44444444-4444-4444-8444-444444444444', name: 'Pınar Provider', email: 'pinar@azure.example', locale: 'tr', status: 'waitlisted', seats: 0 }
  h.seatsAtCommit = 0
  h.createError = null
  h.session.role = 'ops_admin'
  h.session.stepUpAt = new SystemClock().now().toISOString()
})

describe('createOrgAction — the bootstrap door', () => {
  it('creates a provider for a waitlisted person: staff_created, the owner role, the operating country, activated, entry closed, mailed, audited', async () => {
    const s = await createOrgAction(IDLE, form())
    expect(s).toMatchObject({ status: 'ok', code: 'created', ref: 'tenant:55555555-5555-4555-8555-555555555555' })
    expect(h.created[0]).toMatchObject({
      displayName: 'Microsoft Azure',
      orgType: 'provider',
      reason: 'staff_created',
      ownerRole: 'account_owner',
      ownerUserId: '44444444-4444-4444-8444-444444444444',
      jurisdiction: 'TR',
      decidedBy: h.session.userId,
    })
    expect(h.executed.some((q) => q.startsWith('update auth."user" set status = \'active\''))).toBe(true)
    expect(h.executed.some((q) => q.startsWith('update core.waitlist_entry'))).toBe(true)
    expect(h.mailed[0]).toMatchObject({ to: 'pinar@azure.example', template: 'waitlist.approved', locale: 'tr', vars: { inviteUrl: 'http://localhost:3000/tr/login' } })
    const row = h.audited.find((a) => a.action === 'admin.orgs.create' && a.meta?.orgType)
    expect(row?.meta).toMatchObject({ orgType: 'provider', activated: true, waitlistClosed: true })
  })

  it('the index administrator and the regulator get their own first role', async () => {
    await createOrgAction(IDLE, form({ orgType: 'benchmark_admin', name: 'Index Administration' }))
    await createOrgAction(IDLE, form({ orgType: 'regulator_readonly', name: 'The Regulator', idempotencyKey: 'r'.repeat(12) }))
    expect(h.created.map((c) => c.ownerRole)).toEqual(['index_admin', 'reader'])
  })

  it('asks for a fresh confirmation before anything is read', async () => {
    h.session.stepUpAt = null
    const s = await createOrgAction(IDLE, form())
    expect(s).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.executed).toHaveLength(0)
    expect(h.created).toHaveLength(0)
  })

  it('refuses each rule by name', async () => {
    h.existing = true
    expect(await createOrgAction(IDLE, form({ orgType: 'te_staff' }))).toMatchObject({ status: 'refused', code: 'staff_org_exists' })
    expect(await createOrgAction(IDLE, form({ orgType: 'benchmark_admin' }))).toMatchObject({ status: 'refused', code: 'index_org_exists' })
    h.existing = false
    h.person = null
    expect(await createOrgAction(IDLE, form())).toMatchObject({ status: 'refused', code: 'first_person_no_account' })
    h.person = { id: '77777777-7777-4777-8777-777777777777', name: 'X', email: 'x@y.example', locale: 'en', status: 'suspended', seats: 0 }
    expect(await createOrgAction(IDLE, form())).toMatchObject({ status: 'refused', code: 'first_person_no_account' })
    h.person = { id: '77777777-7777-4777-8777-777777777777', name: 'X', email: 'x@y.example', locale: 'en', status: 'active', seats: 1 }
    expect(await createOrgAction(IDLE, form())).toMatchObject({ status: 'refused', code: 'first_person_has_seat' })
    // A seat that arrived between the read and the commit, under the member lock.
    h.person = { id: '77777777-7777-4777-8777-777777777777', name: 'X', email: 'x@y.example', locale: 'en', status: 'active', seats: 0 }
    h.seatsAtCommit = 1
    expect(await createOrgAction(IDLE, form())).toMatchObject({ status: 'refused', code: 'first_person_has_seat' })
    expect(h.mailed).toHaveLength(0)
  })

  it('lifts the database: 0104 barrier_membership → org_type_exclusivity; the singleton index → index_org_exists', async () => {
    h.createError = Object.assign(new Error('Failed query'), { cause: { code: 'P0001', message: 'barrier_membership: a user holding a customer seat may not also hold a benchmark_admin seat' } })
    expect(await createOrgAction(IDLE, form({ orgType: 'benchmark_admin' }))).toMatchObject({ status: 'refused', code: 'org_type_exclusivity' })
    h.createError = Object.assign(new Error('Failed query'), { cause: { code: '23505', constraint_name: 'tenant_one_benchmark_admin', message: 'duplicate key' } })
    expect(await createOrgAction(IDLE, form({ orgType: 'benchmark_admin', idempotencyKey: 'z'.repeat(12) }))).toMatchObject({ status: 'refused', code: 'index_org_exists' })
    expect(orgCreateRefusalFromDb(new Error('something else'), 'provider')).toBeNull()
  })

  it('never makes a customer here, and a seat without admin.orgs is refused', async () => {
    expect(await createOrgAction(IDLE, form({ orgType: 'customer' }))).toMatchObject({ status: 'invalid' })
    h.session.role = 'desk'
    expect(await createOrgAction(IDLE, form())).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.created).toHaveLength(0)
  })
})
