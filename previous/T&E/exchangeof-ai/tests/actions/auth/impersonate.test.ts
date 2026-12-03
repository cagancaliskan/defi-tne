/* `impersonateUserAction` (lib/actions/auth/impersonate.ts): who may be impersonated.

   ONLY A CUSTOMER SEAT (Wave 0, 24 Sep 2026; 08 §6). A staff seat was impersonable, and that
   made four eyes one person's: an ops_admin impersonated a customer owner to ask for a payout
   change, then a compliance officer to approve it. The target must now hold at least one seat,
   every one of them in a customer organisation. An index seat keeps its own `barrier_crossing`
   (GOV3); a staff, provider or regulator seat — alone or beside a customer seat — and a person
   with no seat at all are `impersonation_refused`. Every refusal writes its row BEFORE any
   session is minted, and Better Auth is never called. The e2e strip (admin.spec.ts) impersonates
   Ruth Adeyemi, Lakeshore's buyer_officer — a customer seat — and still does.

   SECURITY-R1 SEC-014 (24 Sep 2026): a REASON is required and recorded; a step-up within ten
   minutes is required (SEC-011); the start row is also written to every organisation chain the
   person holds a seat in (actor role `staff_impersonation`), and the person and the owners are
   told. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown>; tenantId?: string | null; actorRole?: string | null }[],
  notified: [] as { event: string; tenantId: string | null; subjectUserId: string | null }[],
  orgTypes: [] as string[],
  impersonated: [] as string[],
  redirected: [] as string[],
  cookies: [] as { op: 'set' | 'delete'; name: string; value?: string; options?: Record<string, unknown> }[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ops Admin',
    email: 'ops@te-staff.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Exchange of AI (staff)',
    role: 'ops_admin' as string,
    orgType: 'te_staff',
    kybTier: 'T0',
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
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown>; tenantId?: string | null; actorRole?: string | null }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta, tenantId: i.tenantId, actorRole: i.actorRole })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: { event: string; tenantId: string | null; subjectUserId: string | null }) => {
    h.notified.push({ event: n.event, tenantId: n.tenantId, subjectUserId: n.subjectUserId })
    return { queued: 1, failed: 0 }
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
const CUSTOMER_ORG = '44444444-4444-4444-8444-444444444444'
vi.mock('@/lib/queries/auth/tenant', () => ({
  memberOrgTypes: async () => h.orgTypes,
  membershipsOf: async () => (h.orgTypes.includes('customer') ? [{ organizationId: CUSTOMER_ORG, orgType: 'customer', role: 'buyer_officer' }] : []),
}))
vi.mock('@/lib/auth/server', () => ({
  auth: {
    api: {
      impersonateUser: async ({ body }: { body: { userId: string } }) => {
        h.impersonated.push(body.userId)
        return {}
      },
      stopImpersonating: async () => ({}),
    },
  },
  // The support-view marker (#31): the signing itself is proven in tests/unit/auth/support-view.test.ts;
  // here the marker is a readable stand-in so the test can see WHO the action names.
  SUPPORT_VIEW_COOKIE: 'te_support_view',
  signSupportView: (m: { operatorUserId: string; targetUserId: string; startedAtMs: number }) => `signed:${m.operatorUserId}:${m.targetUserId}:${m.startedAtMs}`,
  supportViewCookieOptions: () => ({ httpOnly: true, sameSite: 'lax', secure: false, path: '/', maxAge: 3600 + 12 * 3600 }),
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    set: (name: string, value: string, options: Record<string, unknown>) => h.cookies.push({ op: 'set', name, value, options }),
    delete: (name: string) => h.cookies.push({ op: 'delete', name }),
  }),
}))
vi.mock('@/i18n/navigation', () => ({
  redirect: ({ href }: { href: string }) => {
    h.redirected.push(href)
  },
}))

const { impersonateUserAction, stopImpersonatingAction } = await import('@/lib/actions/auth/impersonate')

const TARGET = '33333333-3333-4333-8333-333333333333'
const IDLE = { status: 'idle' } as const

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const impersonate = (reason = 'ticket SUP-1042') => impersonateUserAction(IDLE, form({ userId: TARGET, reason, idempotencyKey: 'idem-key-0001', locale: 'en' }))

beforeEach(() => {
  h.session.stepUpAt = new SystemClock().iso()
  h.notified.length = 0
  h.audited.length = 0
  h.impersonated.length = 0
  h.redirected.length = 0
  h.cookies.length = 0
  h.orgTypes = []
  h.session.role = 'ops_admin'
})

describe('only a customer seat is impersonated', () => {
  it('impersonates a person whose every seat is in a customer organisation', async () => {
    h.orgTypes = ['customer']
    expect(await impersonate()).toMatchObject({ status: 'ok', code: 'impersonating' })
    expect(h.impersonated).toEqual([TARGET])
    expect(h.audited.find((a) => a.meta?.outcome === 'started')?.meta).toMatchObject({ actor: h.session.userId, target: TARGET })
  })

  it.each([
    [['te_staff'], 'te_staff'],
    [['provider'], 'provider'],
    [['regulator_readonly'], 'regulator_readonly'],
    [['customer', 'te_staff'], 'te_staff'],
    [['customer', 'provider'], 'provider'],
  ])('refuses %j as `impersonation_refused`, audited, and mints no session', async (types, named) => {
    h.orgTypes = types
    expect(await impersonate()).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.impersonated).toEqual([])
    expect(h.redirected).toEqual([])
    const row = h.audited.find((a) => a.meta?.reason === 'impersonation_refused' && a.resource === `user:${TARGET}`)
    expect(row?.meta).toMatchObject({ outcome: 'refused', seats: named })
  })

  it('refuses a person with no seat at all — an unreadable membership list never reads as "customer"', async () => {
    h.orgTypes = []
    expect(await impersonate()).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.impersonated).toEqual([])
    expect(h.audited.find((a) => a.meta?.reason === 'impersonation_refused')?.meta).toMatchObject({ seats: 'none' })
  })

  it('keeps GOV3 its own code: an index seat is `barrier_crossing`', async () => {
    h.orgTypes = ['customer', 'benchmark_admin']
    expect(await impersonate()).toMatchObject({ status: 'refused', code: 'barrier_crossing' })
    expect(h.impersonated).toEqual([])
  })

  it('SEC-014: records the reason, writes the start row on the person’s own organisation chain, and tells them', async () => {
    h.orgTypes = ['customer']
    expect(await impersonate()).toMatchObject({ status: 'ok', code: 'impersonating' })
    expect(h.audited.find((a) => a.meta?.outcome === 'started')?.meta).toMatchObject({ supportReason: 'ticket SUP-1042' })
    const onTarget = h.audited.find((a) => a.action === 'auth.impersonate.started')
    expect(onTarget).toMatchObject({ tenantId: CUSTOMER_ORG, actorRole: 'staff_impersonation', resource: `user:${TARGET}` })
    expect(onTarget?.meta).toMatchObject({ operator: h.session.userId, supportReason: 'ticket SUP-1042' })
    expect(h.notified).toEqual([{ event: 'impersonation_started', tenantId: CUSTOMER_ORG, subjectUserId: TARGET }])
  })

  it('debt #31: starting sets the httpOnly support-view marker naming operator and target; stopping clears it; a refusal sets nothing', async () => {
    h.orgTypes = ['customer']
    expect(await impersonate()).toMatchObject({ status: 'ok', code: 'impersonating' })
    expect(h.cookies).toHaveLength(1)
    expect(h.cookies[0]).toMatchObject({ op: 'set', name: 'te_support_view', options: { httpOnly: true, sameSite: 'lax', path: '/' } })
    expect(h.cookies[0]?.value).toMatch(new RegExp(`^signed:${h.session.userId}:${TARGET}:\\d+$`))

    h.cookies.length = 0
    h.session.impersonatedBy = h.session.userId
    expect(await stopImpersonatingAction(IDLE, form({ idempotencyKey: 'idem-key-0002', locale: 'en' }))).toMatchObject({ status: 'ok', code: 'stopped' })
    expect(h.cookies).toEqual([{ op: 'delete', name: 'te_support_view' }])
    h.session.impersonatedBy = null

    h.cookies.length = 0
    h.orgTypes = ['te_staff']
    expect(await impersonate()).toMatchObject({ status: 'refused' })
    expect(h.cookies).toEqual([])
  })

  it('SEC-014: no reason is `impersonation_reason_required`, audited, and mints no session', async () => {
    h.orgTypes = ['customer']
    expect(await impersonate('')).toMatchObject({ status: 'refused', code: 'impersonation_reason_required' })
    expect(await impersonate('ab')).toMatchObject({ status: 'refused', code: 'impersonation_reason_required' })
    expect(h.impersonated).toEqual([])
    expect(h.audited.some((a) => a.meta?.reason === 'impersonation_reason_required')).toBe(true)
  })

  it('SEC-011: without a step-up in the last ten minutes it is `step_up_required`, and mints no session', async () => {
    h.orgTypes = ['customer']
    h.session.stepUpAt = null
    expect(await impersonate()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.impersonated).toEqual([])
    expect(h.audited.find((a) => a.meta?.reason === 'step_up_required')?.meta).toMatchObject({ outcome: 'refused', confirmedBefore: false })
  })

  it('is ops_admin’s verb alone', async () => {
    h.session.role = 'compliance'
    h.orgTypes = ['customer']
    expect(await impersonate()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.impersonated).toEqual([])
  })
})
