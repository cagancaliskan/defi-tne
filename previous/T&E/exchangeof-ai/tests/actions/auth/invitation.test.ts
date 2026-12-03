/* Invitations and the seats they become (lib/actions/auth/invitation.ts,
   lib/queries/auth/tenant.ts).

   1. `/invite/[token]` — a token is whatever the visitor typed. `auth.invitation.id` is a uuid
      and the lookup casts the segment to one, so a token that is not uuid-shaped made Postgres
      raise 22P02 and the page answered 500. The route map says that page renders — `auth.invite`
      with an unknown token is one of the routes the smoke sweep opens (e2e/routes.ts, `literal:
      'walkthrough-unknown-invitation'`), and what it must show is the `invitation_expired` REF,
      not an error page. A shape that cannot be an id is a MISS. The database is never asked.

   2. THE MEMBERSHIP PERIMETER (0100; BUILD-SPEC §2.5). The invite form's zod enum is every role
      there is, so a customer owner or admin could invite an `ops_admin` or an `index_admin` —
      staff or index verbs inside a customer organisation. The action now refuses a role that is
      not of the inviting organisation's type (`role_not_in_org`) and an owner seat offered by
      anyone but an owner (`owner_by_owner_only`), audited with the role offered, and Better Auth
      is never called. The database refuses the row at COMMIT on its own
      (tests/db/member-role-fit.test.ts).

   3. `membershipsOf` drops a seat whose role is not of its organisation's type, and logs it: the
      session built from it would otherwise carry the misfit role's verbs.

   4. SECURITY-R1 (24 Sep 2026): inviting needs a step-up (SEC-011) and tells the owners and
      admins (SEC-034); an acceptance activates only a WAITLISTED account and refuses a suspended
      one (SEC-001); an unverified existing account is told to verify first (SEC-002). */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

const h = vi.hoisted(() => ({
  sqlCalls: 0,
  rows: [] as Record<string, unknown>[],
  /** What the `auth."user"` lookup at acceptance answers; null → `rows`. */
  accountRows: null as Record<string, unknown>[] | null,
  /** W2-L7: what the inviting organisation's kind-and-domain read answers; null → `rows`. */
  tenantRows: null as Record<string, unknown>[] | null,
  signUpScope: [] as boolean[],
  executed: [] as string[],
  notified: [] as string[],
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  invited: [] as { email: string; role: string; organizationId: string }[],
  accept: null as null | (() => Promise<unknown>),
  /** SEC2-031: how many times the invitee's account was read. */
  userLookups: 0,
  /** SEC2-002: what `createInvitation` throws (null: it writes the row). */
  createError: null as Error | null,
  /** SEC2-031: the address Better Auth's own session belongs to (null: signed out). */
  ownSessionEmail: null as string | null,
  /** SEC2-012 (L1 hand-off): the sign-ins a brand-new invitee made, and the cookie accepted with. */
  signedIn: [] as string[],
  acceptedWithCookie: null as string | null,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Dana Whitfield',
    email: 'dana@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind',
    role: 'owner' as string,
    orgType: 'customer' as string,
    kybTier: 'T2',
    memberships: [],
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
  // The one direct write here: a new invitee's address marked verified (SEC-002). Recorded.
  authSql: () => async (strings: TemplateStringsArray) => {
    h.executed.push(strings.join('?').replace(/\s+/g, ' ').trim())
    return []
  },
  migratorSql: () => { throw new Error('tests/actions: no database in this suite') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
  rows: async (_tx: unknown, q: { text: string }) => {
    h.sqlCalls += 1
    if (h.tenantRows !== null && /from core\.tenant where id/.test(q.text)) return h.tenantRows
    if (/from auth\."user"/.test(q.text)) h.userLookups += 1
    return h.accountRows !== null && /from auth\."user"/.test(q.text) ? h.accountRows : h.rows
  },
  asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) =>
    fn({
      execute: async (q: { text: string }) => {
        h.executed.push(q.text.replace(/\s+/g, ' ').trim())
        return []
      },
    }),
  readBootstrap: async <T>(_what: string, fn: () => Promise<T>) => fn(),
  readOrNull: async <T>(_what: string, fn: () => Promise<T>) => fn(),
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
  notifySecurity: async (n: { event: string }) => {
    h.notified.push(n.event)
    return { queued: 1, failed: 0 }
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/auth/server', () => ({
  auth: {
    api: {
      createInvitation: async ({ body }: { body: { email: string; role: string; organizationId: string } }) => {
        if (h.createError) throw h.createError
        h.invited.push(body)
        return {}
      },
      cancelInvitation: async () => ({}),
      signUpEmail: async () => {
        const { freeMailAllowed } = await import('@/lib/auth/free-mail-scope')
        h.signUpScope.push(freeMailAllowed())
        return { headers: new Headers(), response: { user: { id: '77777777-7777-4777-8777-777777777777' } } }
      },
      signInEmail: async ({ body }: { body: { email: string } }) => {
        h.signedIn.push(body.email)
        return { headers: new Headers({ 'set-cookie': 'better-auth.session_token=t; Path=/' }) }
      },
      getSession: async () => (h.ownSessionEmail === null ? null : { user: { email: h.ownSessionEmail }, session: {} }),
      acceptInvitation: async ({ headers }: { headers: Headers }) => {
        h.acceptedWithCookie = headers.get('cookie')
        return h.accept ? h.accept() : {}
      },
      revokeOtherSessions: async () => ({}),
    },
  },
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

const { invitationById, membershipsOf } = await import('@/lib/queries/auth/tenant')
const { inviteMemberAction, acceptInvitationAction } = await import('@/lib/actions/auth/invitation')
const { log } = await import('@/lib/log')
const { CUSTOMER_ROLES, BENCHMARK_ROLES, STAFF_ROLES, PROVIDER_ROLES, REGULATOR_ROLES } = await import('@/lib/auth/roles')

const IDLE = { status: 'idle' } as const
let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const invite = (role: string, email = 'new.person@northwind.example') =>
  inviteMemberAction(IDLE, form({ email, role, idempotencyKey: `invite-key-${++seq}` }))

beforeEach(() => {
  h.session.stepUpAt = new SystemClock().iso()
  h.accountRows = null
  h.tenantRows = null
  h.signUpScope.length = 0
  h.executed.length = 0
  h.notified.length = 0
  h.sqlCalls = 0
  h.rows = []
  h.audited.length = 0
  h.invited.length = 0
  h.accept = null
  h.ownSessionEmail = null
  h.userLookups = 0
  h.createError = null
  h.signedIn.length = 0
  h.acceptedWithCookie = null
  h.session.role = 'owner'
  h.session.orgType = 'customer'
})

describe('invitationById', () => {
  it('answers null for a token that is not uuid-shaped, without querying', async () => {
    expect(await invitationById('walkthrough-unknown-invitation')).toBeNull()
    expect(await invitationById('')).toBeNull()
    expect(await invitationById('../../etc/passwd')).toBeNull()
    expect(h.sqlCalls, 'a token that cannot be an id never reaches SQL').toBe(0)
  })

  it('does query for a well-formed id, and answers null when there is no such row', async () => {
    expect(await invitationById('00000000-0000-4000-8000-000000000000')).toBeNull()
    expect(h.sqlCalls).toBe(1)
  })

  it('SEC-002 fix round: the mailed `<id>.<proof>` names the invitation and is handed on as its id; a wrong proof is a miss without a query', async () => {
    const { invitationLinkToken } = await import('@/lib/auth/invitation-link')
    const id = '00000000-0000-4000-8000-0000000000aa'
    h.rows = [{ id, email: 'x@northwind.example', role: 'viewer', status: 'pending', expires_at: '2026-09-27T00:00:00Z', expired: false, organization_id: 'o', name: 'Northwind', inviter_name: 'Dana' }]
    const token = invitationLinkToken(id)
    expect((await invitationById(token))?.id, 'the accept form posts the proof on').toBe(token)
    expect((await invitationById(id))?.id, 'a bare id stays a bare id').toBe(id)
    const calls = h.sqlCalls
    const foreign = invitationLinkToken('00000000-0000-4000-8000-0000000000bb').split('.')[1]
    expect(await invitationById(`${id}.${foreign}`)).toBeNull()
    expect(h.sqlCalls).toBe(calls)
  })
})

describe('an invitation offers a role of the inviting organisation\'s type (0100)', () => {
  it.each(['ops_admin', 'index_admin'])('refuses a customer owner inviting %s — `role_not_in_org`, audited with the role, Better Auth never called', async (role) => {
    const state = await invite(role)
    expect(state).toMatchObject({ status: 'refused', code: 'role_not_in_org' })
    expect(h.invited).toEqual([])
    const row = h.audited.find((a) => a.meta?.reason === 'role_not_in_org' && a.meta?.role === role)
    expect(row, 'the refusal records which role was offered').toBeDefined()
    expect(row?.meta).toMatchObject({ outcome: 'refused', orgType: 'customer' })
    expect(h.audited.some((a) => a.action === 'auth.invitation.create' && a.meta?.outcome === 'refused' && a.meta?.reason === 'role_not_in_org'), 'the guard\'s own refusal row').toBe(true)
  })

  it('refuses a customer admin inviting any staff, index, provider or regulator role', async () => {
    h.session.role = 'admin'
    for (const role of [...STAFF_ROLES, ...BENCHMARK_ROLES, ...PROVIDER_ROLES, ...REGULATOR_ROLES]) {
      expect(await invite(role), role).toMatchObject({ status: 'refused', code: 'role_not_in_org' })
    }
    expect(h.invited).toEqual([])
  })

  it('refuses a comma-joined role at the boundary — it is no role at all', async () => {
    expect(await invite('owner,signing_officer')).toMatchObject({ status: 'invalid' })
    expect(h.invited).toEqual([])
  })

  it('refuses an admin offering an owner seat — `owner_by_owner_only`, audited, Better Auth never called', async () => {
    h.session.role = 'admin'
    expect(await invite('owner')).toMatchObject({ status: 'refused', code: 'owner_by_owner_only' })
    expect(h.invited).toEqual([])
    expect(h.audited.find((a) => a.meta?.reason === 'owner_by_owner_only')?.meta).toMatchObject({ role: 'owner', heldBy: 'admin' })
  })

  it('lets an owner offer an owner seat and the three acting seats, and an admin every other customer role', async () => {
    // The seller, the buyer and (Round 3 · Stage 3) the trader, who sells and buys.
    const OFFICERS = ['signing_officer', 'buyer_officer', 'trader']
    for (const role of ['owner', ...OFFICERS]) {
      expect(await invite(role, `${role}@northwind.example`), role).toMatchObject({ status: 'ok', code: 'invited' })
    }
    h.session.role = 'admin'
    const others = CUSTOMER_ROLES.filter((r) => r !== 'owner' && !OFFICERS.includes(r))
    for (const role of others) {
      expect(await invite(role, `${role}@northwind.example`), role).toMatchObject({ status: 'ok', code: 'invited' })
    }
    expect(h.invited.map((i) => i.role)).toEqual(['owner', ...OFFICERS, ...others])
    expect(h.invited.every((i) => i.organizationId === h.session.organizationId)).toBe(true)
  })

  it('turns the database\'s own `role_not_in_org` at acceptance into the refusal, not an error', async () => {
    h.rows = [{ email: 'x@northwind.example', status: 'pending', expired: false, organization_id: h.session.organizationId }]
    h.ownSessionEmail = 'x@northwind.example'
    h.accept = async () => {
      throw new Error('role_not_in_org: ops_admin is not a role of a customer organisation (ADR-09; ADR-0003 #9)')
    }
    const state = await acceptInvitationAction(IDLE, form({ invitationId: '00000000-0000-4000-8000-000000000001', idempotencyKey: 'accept-key-0001' }))
    expect(state).toMatchObject({ status: 'refused', code: 'role_not_in_org' })
  })
})

describe('SECURITY-R1 · inviting and accepting', () => {
  const INVITATION = '00000000-0000-4000-8000-000000000002'
  const pending = () => [{ email: 'x@northwind.example', status: 'pending', expired: false, organization_id: h.session.organizationId }]
  const accept = () => acceptInvitationAction(IDLE, form({ invitationId: INVITATION, idempotencyKey: `accept-key-${++seq}` }))

  it('SEC-011: an invitation needs a step-up in the last ten minutes — Better Auth never called without one', async () => {
    h.session.stepUpAt = null
    expect(await invite('viewer')).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.invited).toEqual([])
  })

  it('SEC-034: the owners and admins are told of the invitation', async () => {
    expect(await invite('viewer')).toMatchObject({ status: 'ok', code: 'invited' })
    expect(h.notified).toEqual(['member_invited'])
  })

  it('SEC-001: a suspended account is refused `account_suspended`, and nothing is accepted', async () => {
    h.rows = pending()
    h.ownSessionEmail = 'x@northwind.example'
    h.accountRows = [{ id: '55555555-5555-4555-8555-555555555555', status: 'suspended' }]
    let accepted = false
    h.accept = async () => {
      accepted = true
      return {}
    }
    expect(await accept()).toMatchObject({ status: 'refused', code: 'account_suspended' })
    expect(accepted).toBe(false)
    expect(h.executed.filter((q) => /set status = 'active'/.test(q))).toEqual([])
  })

  it('SEC-001: acceptance activates a WAITLISTED account only, records the join and tells the organisation', async () => {
    h.rows = pending()
    h.ownSessionEmail = 'X@Northwind.example'
    h.accountRows = [{ id: '55555555-5555-4555-8555-555555555555', status: 'waitlisted' }]
    h.accept = async () => ({ member: { userId: '55555555-5555-4555-8555-555555555555' } })
    expect(await accept()).toMatchObject({ status: 'ok', code: 'accepted' })
    const activation = h.executed.find((q) => /set status = 'active'/.test(q))
    expect(activation).toMatch(/and status = 'waitlisted'/)
    expect(h.audited.some((a) => a.action === 'auth.member.joined')).toBe(true)
    expect(h.notified).toEqual(['member_joined'])
  })

  it('SEC-002 fix round: a brand-new account is made only from the MAILED link — the bare id the inviter can read makes nothing', async () => {
    h.rows = pending()
    h.accountRows = []
    let accepted = false
    h.accept = async () => {
      accepted = true
      return {}
    }
    const withPassword = (invitationId: string) =>
      acceptInvitationAction(IDLE, form({ invitationId, name: 'Somebody Else', password: 'inviter-chosen-pass-01', idempotencyKey: `accept-key-${++seq}` }))
    // SEC2-031: the bare id answers "sign in to accept" — never "no account yet".
    expect(await withPassword(INVITATION)).toMatchObject({ status: 'error', code: 'sign_in_to_accept' })
    expect(accepted).toBe(false)
    expect(h.executed.filter((q) => /email_verified|set status = 'active'/.test(q))).toEqual([])
    expect(h.audited.find((a) => a.meta?.reason === 'sign_in_to_accept')?.resource).toBe(`invitation:${INVITATION}`)

    const { invitationLinkToken } = await import('@/lib/auth/invitation-link')
    const foreignProof = invitationLinkToken('00000000-0000-4000-8000-00000000abcd').split('.')[1]
    expect(await withPassword(`${INVITATION}.${foreignProof}`)).toMatchObject({ status: 'refused', code: 'invitation_expired' })
    expect(accepted).toBe(false)
  })

  it('SEC-002: an existing account whose address is not verified is told to verify first', async () => {
    h.rows = pending()
    h.ownSessionEmail = 'x@northwind.example'
    h.accountRows = [{ id: '55555555-5555-4555-8555-555555555555', status: 'waitlisted' }]
    h.accept = async () => {
      throw Object.assign(new Error('verify'), { body: { code: 'EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION' } })
    }
    expect(await accept()).toMatchObject({ status: 'refused', code: 'invitation_email_unverified' })
  })
})

describe('membershipsOf drops a seat whose role is not of its organisation\'s type (0100)', () => {
  it('keeps the fitting seats, drops the misfits, and logs each one', async () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => {})
    h.rows = [
      { organization_id: 'o-1', name: 'Northwind', slug: 'northwind', role: 'owner', org_type: 'customer', kyb_tier: 'T2' },
      { organization_id: 'o-2', name: 'Lakeshore', slug: 'lakeshore', role: 'ops_admin', org_type: 'customer', kyb_tier: 'T2' },
      { organization_id: 'o-3', name: 'Meridian', slug: 'meridian', role: 'index_admin', org_type: 'customer', kyb_tier: 'T1' },
      { organization_id: 'o-4', name: 'Harbourline', slug: 'harbourline', role: 'owner,signing_officer', org_type: 'customer', kyb_tier: 'T1' },
      { organization_id: 'o-5', name: 'T&E', slug: 'te-staff', role: 'ops_admin', org_type: 'te_staff', kyb_tier: 'T0' },
      { organization_id: 'o-6', name: 'No tenant', slug: 'orphan', role: 'owner', org_type: null, kyb_tier: null },
    ]
    const seats = await membershipsOf('11111111-1111-4111-8111-111111111111')
    expect(seats.map((s) => `${s.role}@${s.orgType}`)).toEqual(['owner@customer', 'ops_admin@te_staff'])
    const logged = warn.mock.calls.filter(([event]) => event === 'auth.member.role_misfit').map(([, f]) => (f as { role: string }).role)
    expect(logged).toEqual(['ops_admin', 'index_admin', 'owner,signing_officer'])
    warn.mockRestore()
  })
})


/* ── W2-L7 (25 Sep 2026; DECISIONS-SPEC D9, D13) ───────────────────────────────────────── */
describe('who may be invited: the account\'s kind, and whether it proved a domain (W2-L7)', () => {
  it('a personal account invites nobody (`personal_account_single_member`), and Better Auth is never called', async () => {
    h.tenantRows = [{ account_kind: 'personal', proven: false, registry_path: false }]
    expect(await invite('viewer')).toMatchObject({ status: 'refused', code: 'personal_account_single_member' })
    expect(h.invited).toEqual([])
  })

  it('an organisation with a proven domain still refuses a free-mail invitee', async () => {
    h.tenantRows = [{ account_kind: 'company', proven: true, registry_path: false }]
    expect(await invite('viewer', 'someone@gmail.com')).toMatchObject({ status: 'refused', code: 'free_mail_domain' })
    expect(h.invited).toEqual([])
  })

  it('a company admitted on the registry path (no domain) invites a colleague on free mail', async () => {
    h.tenantRows = [{ account_kind: 'company', proven: false, registry_path: true }]
    expect(await invite('viewer', 'colleague@gmail.com')).toMatchObject({ status: 'ok', code: 'invited' })
    expect(h.invited[0]).toMatchObject({ email: 'colleague@gmail.com' })
  })

  it('accepting into a domainless company makes the free-mail account inside the scope — and only there', async () => {
    const { invitationLinkToken } = await import('@/lib/auth/invitation-link')
    const id = '00000000-0000-4000-8000-000000000003'
    const token = invitationLinkToken(id)
    h.rows = [{ email: 'colleague@gmail.com', status: 'pending', expired: false, organization_id: h.session.organizationId }]
    h.accountRows = []
    h.accept = async () => ({ member: { userId: '77777777-7777-4777-8777-777777777777' } })
    h.tenantRows = [{ account_kind: 'company', proven: false, registry_path: true }]
    const acceptWith = () =>
      acceptInvitationAction(IDLE, form({ invitationId: token, name: 'Colleague Person', password: 'a-long-enough-password', idempotencyKey: `accept-key-${++seq}` }))
    await acceptWith()
    expect(h.signUpScope).toEqual([true])
    h.tenantRows = [{ account_kind: 'company', proven: true, registry_path: true }]
    await acceptWith()
    expect(h.signUpScope).toEqual([true, false])
    // SEC2-032: a domain-path company whose proof was voided is not domainless.
    h.tenantRows = [{ account_kind: 'company', proven: false, registry_path: false }]
    await acceptWith()
    expect(h.signUpScope).toEqual([true, false, false])
  })
})


/* ── SECURITY-R2 (26 Sep 2026, SEC2-L2) ────────────────────────────────────────────────── */
describe('SEC2-002: a signing or buying officer is invited by an owner only', () => {
  it.each(['signing_officer', 'buyer_officer', 'trader'])('refuses an admin inviting %s — `officer_by_owner_only`, audited, before the step-up, Better Auth never called', async (role) => {
    h.session.role = 'admin'
    h.session.stepUpAt = null
    expect(await invite(role)).toMatchObject({ status: 'refused', code: 'officer_by_owner_only', detail: `role:${role} held:admin` })
    expect(h.invited).toEqual([])
    expect(h.audited.find((a) => a.meta?.reason === 'officer_by_owner_only')?.meta).toMatchObject({ outcome: 'refused', role, heldBy: 'admin' })
  })

  it('refuses every other customer seat that is not an owner too', async () => {
    for (const held of ['finops', 'finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer', 'trader']) {
      h.session.role = held
      // The guard refuses these seats `settings.members.write` first; the rule would refuse them anyway.
      expect((await invite('signing_officer')).status, held).toBe('refused')
      expect((await invite('trader')).status, held).toBe('refused')
    }
    expect(h.invited).toEqual([])
  })

  it('reads the database\'s own `officer_by_owner_only` (0106) as the refusal, at invitation and at acceptance', async () => {
    h.createError = new Error('officer_by_owner_only: only an owner invites a signing or buying officer (SEC2-002; ADR-0003 #9)')
    expect(await invite('signing_officer')).toMatchObject({ status: 'refused', code: 'officer_by_owner_only' })

    h.rows = [{ email: 'x@northwind.example', status: 'pending', expired: false, organization_id: h.session.organizationId }]
    h.ownSessionEmail = 'x@northwind.example'
    h.accountRows = [{ id: '55555555-5555-4555-8555-555555555555', status: 'active' }]
    h.accept = async () => {
      throw new Error('officer_by_owner_only: a signing or buying officer\'s seat comes only from an owner\'s invitation (SEC2-002; ADR-0003 #9)')
    }
    const state = await acceptInvitationAction(IDLE, form({ invitationId: '00000000-0000-4000-8000-000000000009', idempotencyKey: `accept-key-${++seq}` }))
    expect(state).toMatchObject({ status: 'refused', code: 'officer_by_owner_only' })
  })
})

describe('SEC2-031: a bare invitation id is one answer, whatever exists', () => {
  const BARE = '00000000-0000-4000-8000-000000000031'
  const bare = (extra: Record<string, string> = {}) =>
    acceptInvitationAction(IDLE, form({ invitationId: BARE, idempotencyKey: `accept-key-${++seq}`, ...extra }))
  const pending = [{ email: 'target@northwind.example', status: 'pending', expired: false, organization_id: h.session.organizationId }]

  it('no account, an active account, a suspended account: the same answer, and the account is never read', async () => {
    let accepted = 0
    h.accept = async () => {
      accepted += 1
      return {}
    }
    const answers: unknown[] = []
    for (const account of [[], [{ id: 'a', status: 'active' }], [{ id: 'a', status: 'suspended' }]]) {
      h.rows = pending
      h.accountRows = account
      answers.push(await bare())
      answers.push(await bare({ name: 'Somebody', password: 'inviter-chosen-pass-01' }))
    }
    for (const a of answers) expect(a).toMatchObject({ status: 'error', code: 'sign_in_to_accept' })
    expect(new Set(answers.map((a) => JSON.stringify({ ...(a as object), ref: undefined }))).size).toBe(1)
    expect(h.userLookups, 'nothing about the invitee\'s account is read').toBe(0)
    expect(accepted).toBe(0)
  })

  it('an unknown id and a session that is someone else\'s get the same answer', async () => {
    h.rows = []
    expect(await bare()).toMatchObject({ status: 'error', code: 'sign_in_to_accept' })
    h.rows = pending
    h.ownSessionEmail = 'dana@northwind.example'
    h.accountRows = [{ id: 'a', status: 'suspended' }]
    expect(await bare()).toMatchObject({ status: 'error', code: 'sign_in_to_accept' })
    expect(h.userLookups).toBe(0)
  })

  it('the invitee\'s own session goes on — and a suspended invitee is still told `account_suspended`', async () => {
    h.rows = pending
    h.ownSessionEmail = 'Target@Northwind.example'
    h.accountRows = [{ id: 'a', status: 'suspended' }]
    expect(await bare()).toMatchObject({ status: 'refused', code: 'account_suspended' })
  })

  it('the mailed link (proven) keeps its answers: a suspended invitee is told `account_suspended`', async () => {
    const { invitationLinkToken } = await import('@/lib/auth/invitation-link')
    h.rows = pending
    h.accountRows = [{ id: 'a', status: 'suspended' }]
    const state = await acceptInvitationAction(IDLE, form({ invitationId: invitationLinkToken(BARE), idempotencyKey: `accept-key-${++seq}` }))
    expect(state).toMatchObject({ status: 'refused', code: 'account_suspended' })
  })
})

describe('SEC2-012 (L1 hand-off): a brand-new invitee signs in with the password they chose', () => {
  it('makes the account, marks it verified, signs in, and accepts with that session\'s cookie', async () => {
    const { invitationLinkToken } = await import('@/lib/auth/invitation-link')
    const id = '00000000-0000-4000-8000-000000000012'
    h.rows = [{ email: 'new.person@northwind.example', status: 'pending', expired: false, organization_id: h.session.organizationId }]
    h.accountRows = []
    h.accept = async () => ({ member: { userId: '77777777-7777-4777-8777-777777777777' } })
    const state = await acceptInvitationAction(
      IDLE,
      form({ invitationId: invitationLinkToken(id), name: 'New Person', password: 'a-long-enough-password', idempotencyKey: `accept-key-${++seq}` }),
    )
    expect(state).toMatchObject({ status: 'ok', code: 'accepted' })
    expect(h.executed.some((q) => /set email_verified = true/.test(q))).toBe(true)
    expect(h.signedIn).toEqual(['new.person@northwind.example'])
    expect(h.acceptedWithCookie).toContain('better-auth.session_token=t')
  })
})
