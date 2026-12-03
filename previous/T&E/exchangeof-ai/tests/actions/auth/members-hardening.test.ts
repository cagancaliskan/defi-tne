/* Seat changes around owner authority grants (lib/actions/auth/members.ts; W2-L1, F1; ADR-0003
   #9 amended rules 3 and 5; BUILD-SPEC §3.10 `members-hardening`).

     · nobody changes their own role (`member_self_change`) — an owner included;
     · an admin still neither makes nor unmakes an owner (`owner_by_owner_only`);
     · demoting an owner, removing one and an owner leaving take the seat's live grants away FIRST,
       in the same transaction (`role_changed` / `member_removed`), and the grants' audit rows are
       written before the seat's own row.

   Same mocks as tests/actions/auth/authority.test.ts; the database backstop (`grants_live`) is
   tests/db/member-grants.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

const OWNER = '11111111-1111-4111-8111-111111111111'
const ORG = '22222222-2222-4222-8222-222222222222'
const TARGET = '33333333-3333-4333-8333-333333333333'

const h = vi.hoisted(() => ({
  /** The target seat as the locked read sees it (null: no seat here), and its person's status. */
  target: { role: 'owner' as string | null, status: 'active' },
  /** The target's live grants. */
  live: [] as string[],
  inserted: [] as { authority: string; grantedBy: string }[],
  revokedUpdates: [] as string[],
  /** Role changes written (`update auth.member set role`), and what the database throws at one. */
  roleUpdates: [] as string[],
  roleUpdateError: null as Error | null,
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  notified: [] as { event: string; subjectUserId: string | null; meta?: Record<string, unknown>; localized?: Record<string, Record<string, string>> }[],
  revalidated: [] as string[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Tom Castellanos',
    email: 'tom@pathfinder.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Pathfinder Systems Inc',
    role: 'owner' as string,
    orgType: 'customer' as string,
    kybTier: 'T2',
    grants: [] as string[],
    memberships: [] as unknown[],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
    stepUpAt: null as string | null,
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
  runtimeSql: () => { throw new Error('tests/actions: no database in this suite') },
  authSql: () => { throw new Error('tests/actions: no database in this suite') },
  migratorSql: () => { throw new Error('tests/actions: no database in this suite') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

type Q = { text: string; values: unknown[] }
vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
  rows: async (_tx: unknown, q: Q) => {
    const text = q.text.replace(/\s+/g, ' ')
    if (/for update/.test(text)) {
      // SEC-068: the owner seats and the target's own, locked.
      const out: { user_id: string; role: string }[] = [{ user_id: OWNER, role: 'owner' }]
      if (h.target.role !== null) out.push({ user_id: TARGET, role: h.target.role })
      return out
    }
    if (/select status from auth\."user"/.test(text)) return [{ status: h.target.status }]
    if (/select authority from core\.member_grant/.test(text)) return h.live.map((authority) => ({ authority }))
    if (/insert into core\.member_grant/.test(text)) {
      const authority = String(q.values[2])
      h.inserted.push({ authority, grantedBy: String(q.values[3]) })
      return [{ id: `grant-${authority}` }]
    }
    throw new Error(`unexpected query: ${text}`)
  },
  asStaff: async <T,>(_actor: string | null, fn: (tx: unknown) => Promise<T>) =>
    fn({
      execute: async (q: Q) => {
        const text = q.text.replace(/\s+/g, ' ').trim()
        if (/^update auth\.member set role/.test(text)) {
          if (h.roleUpdateError) throw h.roleUpdateError
          h.roleUpdates.push(String(q.values[0]))
          return []
        }
        if (/^update core\.member_grant/.test(text)) {
          h.revokedUpdates.push(text)
          const frag = q.values[4] as Q | undefined
          const only = frag && frag.values.length > 0 ? String(frag.values[0]).split(',') : null
          const taken = h.live.filter((a) => only === null || only.includes(a))
          h.live = h.live.filter((a) => !taken.includes(a))
          return taken.map((authority) => ({ id: `grant-${authority}`, authority }))
        }
        return []
      },
    }),
  readBootstrap: async <T,>(_what: string, fn: () => Promise<T>) => fn(),
  readOrNull: async <T,>(_what: string, fn: () => Promise<T>) => fn(),
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
  toIso: (v: unknown) => (v == null ? null : String(v)),
  toIsoDate: (v: unknown) => (v == null ? null : String(v)),
}))
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: { event: string; subjectUserId: string | null; meta?: Record<string, unknown>; localized?: Record<string, Record<string, string>> }) => {
    h.notified.push({ event: n.event, subjectUserId: n.subjectUserId, meta: n.meta, localized: n.localized })
    return { queued: 2, failed: 0 }
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'http://localhost:3000', auth: { api: new Proxy({}, { get: () => async () => ({}) }) } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => h.revalidated.push(p) }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined }))

const { changeMemberRoleAction, removeMemberAction, leaveOrganizationAction } = await import('@/lib/actions/auth/members')
const { assignableRoles, authoritySeatRefusal } = await import('@/lib/actions/auth/guard')
const { CUSTOMER_ROLES, PROVIDER_ROLES } = await import('@/lib/auth/roles')

const IDLE = { status: 'idle' } as const
let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  f.append('idempotencyKey', `hardening-key-${++seq}`)
  return f
}

beforeEach(() => {
  h.target = { role: 'owner', status: 'active' }
  h.live = []
  h.inserted.length = 0
  h.revokedUpdates.length = 0
  h.roleUpdates.length = 0
  h.roleUpdateError = null
  h.audited.length = 0
  h.notified.length = 0
  h.session.role = 'owner'
  h.session.orgType = 'customer'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().iso()
  h.session.memberships = [{ organizationId: ORG, orgType: 'customer', role: 'owner' }]
})

const actions = () => h.audited.map((a) => a.action)

describe('nobody changes their own role', () => {
  it('refuses an owner changing their own role — member_self_change, nothing written', async () => {
    h.target.role = 'owner'
    const state = await changeMemberRoleAction(IDLE, form({ memberUserId: OWNER, role: 'admin' }))
    expect(state).toMatchObject({ status: 'refused', code: 'member_self_change' })
    expect(h.revokedUpdates).toEqual([])
  })

  it('an admin is still owner_by_owner_only, to and from owner', async () => {
    h.session.role = 'admin'
    h.target.role = 'viewer'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'owner' }))).toMatchObject({ status: 'refused', code: 'owner_by_owner_only' })
    h.target.role = 'owner'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'viewer' }))).toMatchObject({ status: 'refused', code: 'owner_by_owner_only' })
  })
})

describe('a grant never outlives the owner seat', () => {
  it('demoting an owner takes the grants away first: revoke_authority rows, then update_role', async () => {
    h.live = ['sign', 'buy']
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'admin' }))).toMatchObject({ status: 'ok', code: 'role_changed' })
    expect(h.live).toEqual([])
    expect(h.revokedUpdates[0]).toMatch(/revoke_reason = \?/)
    const seq = actions().filter((a) => a === 'auth.member.revoke_authority' || a === 'auth.member.update_role')
    // The grants' rows, then the seat's own row, then the guard's outcome row for the action.
    expect(seq).toEqual(['auth.member.revoke_authority', 'auth.member.revoke_authority', 'auth.member.update_role', 'auth.member.update_role'])
    expect(h.audited.filter((a) => a.action === 'auth.member.revoke_authority').map((a) => a.meta?.reason)).toEqual(['role_changed', 'role_changed'])
  })

  it('an owner staying an owner keeps the grants', async () => {
    h.live = ['sign']
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'owner' }))).toMatchObject({ status: 'ok' })
    expect(h.live).toEqual(['sign'])
    expect(h.revokedUpdates).toEqual([])
  })

  it('removing an owner takes the grants away first, reason member_removed', async () => {
    h.live = ['buy']
    expect(await removeMemberAction(IDLE, form({ memberUserId: TARGET }))).toMatchObject({ status: 'ok', code: 'removed' })
    const seq = actions().filter((a) => a === 'auth.member.revoke_authority' || a === 'auth.member.remove')
    expect(seq).toEqual(['auth.member.revoke_authority', 'auth.member.remove', 'auth.member.remove'])
    expect(h.audited[0].meta).toMatchObject({ authority: 'buy', reason: 'member_removed', member: TARGET })
  })

  it('removing a seat that is not an owner touches no grant', async () => {
    h.target.role = 'finance'
    expect(await removeMemberAction(IDLE, form({ memberUserId: TARGET }))).toMatchObject({ status: 'ok' })
    expect(h.revokedUpdates).toEqual([])
  })
})

describe('an owner leaving', () => {
  it('takes their own grants away first, reason member_removed, then leaves', async () => {
    h.live = ['sign']
    h.target.role = 'owner' // another owner stays, so this is not the last one
    expect(await leaveOrganizationAction(IDLE, form({ organizationId: ORG }))).toMatchObject({ status: 'ok', code: 'left' })
    expect(h.live).toEqual([])
    const seq = actions().filter((a) => a === 'auth.member.revoke_authority' || a === 'auth.member.leave')
    expect(seq[0]).toBe('auth.member.revoke_authority')
    expect(h.audited[0].meta).toMatchObject({ member: OWNER, authority: 'sign', reason: 'member_removed' })
  })
})


/* ── SECURITY-R2 SEC2-002: officers are an owner's to appoint ─────────────────────────────── */
describe('an officer seat is made, changed and unmade by an owner only', () => {
  it.each(['signing_officer', 'buyer_officer', 'trader'])('refuses an admin making a viewer a %s — officer_by_owner_only, audited, nothing written', async (role) => {
    h.session.role = 'admin'
    h.target.role = 'viewer'
    const state = await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role }))
    expect(state).toMatchObject({ status: 'refused', code: 'officer_by_owner_only', detail: `role:${role} current:viewer held:admin` })
    expect(h.roleUpdates).toEqual([])
    expect(h.audited.find((a) => a.meta?.reason === 'officer_by_owner_only')?.meta).toMatchObject({ outcome: 'refused', role, currentRole: 'viewer', heldBy: 'admin' })
  })

  it('refuses an admin demoting an officer an owner appointed, or moving one between the acting seats', async () => {
    h.session.role = 'admin'
    h.target.role = 'signing_officer'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'viewer' }))).toMatchObject({ status: 'refused', code: 'officer_by_owner_only' })
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'buyer_officer' }))).toMatchObject({ status: 'refused', code: 'officer_by_owner_only' })
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'trader' }))).toMatchObject({ status: 'refused', code: 'officer_by_owner_only' })
    h.target.role = 'trader'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'viewer' }))).toMatchObject({ status: 'refused', code: 'officer_by_owner_only' })
    expect(h.roleUpdates).toEqual([])
  })

  it('an admin still changes seats that are neither an owner\'s nor an officer\'s', async () => {
    h.session.role = 'admin'
    h.target.role = 'viewer'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'finance' }))).toMatchObject({ status: 'ok', code: 'role_changed' })
    expect(h.roleUpdates).toEqual(['finance'])
  })

  it('an owner appoints, moves and demotes an officer', async () => {
    h.target.role = 'viewer'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'signing_officer' }))).toMatchObject({ status: 'ok', code: 'role_changed' })
    h.target.role = 'signing_officer'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'buyer_officer' }))).toMatchObject({ status: 'ok' })
    h.target.role = 'buyer_officer'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'trader' }))).toMatchObject({ status: 'ok' })
    h.target.role = 'trader'
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'viewer' }))).toMatchObject({ status: 'ok' })
    expect(h.roleUpdates).toEqual(['signing_officer', 'buyer_officer', 'trader', 'viewer'])
  })

  it('reads the database\'s own `officer_by_owner_only` (0106) as the refusal, never an error', async () => {
    h.target.role = 'viewer'
    h.roleUpdateError = new Error('officer_by_owner_only: only an owner appoints, changes or removes a signing or buying officer (SEC2-002; ADR-0003 #9)')
    expect(await changeMemberRoleAction(IDLE, form({ memberUserId: TARGET, role: 'signing_officer' }))).toMatchObject({ status: 'refused', code: 'officer_by_owner_only' })
  })
})

describe('authoritySeatRefusal and assignableRoles: the one rule the pages draw with', () => {
  it('an owner is offered every customer role; an admin none of owner and the three acting seats', () => {
    expect(assignableRoles({ role: 'owner', orgType: 'customer' })).toEqual([...CUSTOMER_ROLES])
    expect(assignableRoles({ role: 'admin', orgType: 'customer' })).toEqual(['admin', 'finops', 'finance', 'engineer', 'viewer'])
    expect(assignableRoles({ role: null, orgType: null })).toEqual([])
  })

  it('outside a customer organisation only the owner-equivalent rule applies', () => {
    expect(assignableRoles({ role: 'account_owner', orgType: 'provider' })).toEqual([...PROVIDER_ROLES])
    expect(assignableRoles({ role: 'provider_engineer', orgType: 'provider' })).toEqual(['provider_engineer', 'provider_viewer'])
  })

  it('names the owner rule first, the officer rule for a held or a new officer seat, and nothing else', () => {
    const admin = { role: 'admin', orgType: 'customer' as const }
    expect(authoritySeatRefusal(admin, ['signing_officer', 'owner'])).toBe('owner_by_owner_only')
    expect(authoritySeatRefusal(admin, ['viewer', 'buyer_officer'])).toBe('officer_by_owner_only')
    expect(authoritySeatRefusal(admin, ['signing_officer', 'viewer'])).toBe('officer_by_owner_only')
    expect(authoritySeatRefusal(admin, ['viewer', 'trader'])).toBe('officer_by_owner_only')
    expect(authoritySeatRefusal(admin, ['trader', 'finance'])).toBe('officer_by_owner_only')
    expect(authoritySeatRefusal(admin, ['viewer', 'finance'])).toBeNull()
    expect(authoritySeatRefusal({ role: 'owner', orgType: 'customer' }, ['signing_officer', 'buyer_officer'])).toBeNull()
  })
})
