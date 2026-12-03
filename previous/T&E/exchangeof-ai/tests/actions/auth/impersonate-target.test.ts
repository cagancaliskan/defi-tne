/* `impersonationTargetRefusal` (lib/actions/auth/guard.ts) is the action's own rule, not a copy
   of it (Wave 0 round 3, verdict2-1 #7).

   /admin/users drew Impersonate on every row — staff, provider, regulator and index seats
   included — and every one of those was a certain refusal on click. The page now draws the
   control only where `impersonationTargetRefusal(seats)` answers null. That is only honest if
   the predicate and `impersonateUserAction` (lib/actions/auth/impersonate.ts) give the same
   verdict for every combination of seats, so this runs the same table through both: the
   action, with `memberOrgTypes` answering the seats, and the predicate over the same list. A
   change to either that is not made to the other fails here. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

const h = vi.hoisted(() => ({
  orgTypes: [] as string[],
  impersonated: [] as string[],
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
    // SEC-011: impersonation needs a step-up; stamped fresh in beforeEach.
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
vi.mock('@/lib/queries/auth/audit', () => ({ writeAudit: async () => 'audit-1' }))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/auth/tenant', () => ({ memberOrgTypes: async () => h.orgTypes, membershipsOf: async () => [] }))
vi.mock('@/lib/notify/security', () => ({ notifySecurity: async () => ({ queued: 0, failed: 0 }) }))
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
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => {} }))

const { impersonateUserAction } = await import('@/lib/actions/auth/impersonate')
const { impersonationTargetRefusal } = await import('@/lib/actions/auth/guard')

/** Every shape a person's seats can take, as `memberOrgTypes` returns them (distinct types). */
const SEATS: readonly (readonly string[])[] = [
  ['customer'],
  [],
  ['te_staff'],
  ['provider'],
  ['regulator_readonly'],
  ['benchmark_admin'],
  ['customer', 'te_staff'],
  ['customer', 'provider'],
  ['customer', 'regulator_readonly'],
  ['customer', 'benchmark_admin'],
  ['te_staff', 'benchmark_admin'],
  ['provider', 'te_staff'],
]

let n = 0
function form(): FormData {
  const f = new FormData()
  n += 1
  for (const [k, v] of Object.entries({ userId: '33333333-3333-4333-8333-333333333333', reason: 'ticket SUP-1', idempotencyKey: `target-key-${n}`, locale: 'en' })) f.append(k, v)
  return f
}

beforeEach(() => {
  h.impersonated.length = 0
  h.session.stepUpAt = new SystemClock().iso()
})

describe('the page and the action agree on who may be impersonated', () => {
  it.each(SEATS.map((s) => [s.join(' + ') || '(no seat)', s] as const))('%s', async (_label, seats) => {
    h.orgTypes = [...seats]
    const state = await impersonateUserAction({ status: 'idle' }, form())
    const actionVerdict = state.status === 'ok' ? null : state.status === 'refused' ? state.code : `unexpected:${state.status}`
    expect(impersonationTargetRefusal(seats)).toBe(actionVerdict)
    // And the one allowed shape is the one that reaches Better Auth.
    expect(h.impersonated.length).toBe(actionVerdict === null ? 1 : 0)
  })

  it('only a person whose every seat is a customer seat is drawn a control', () => {
    expect(SEATS.filter((s) => impersonationTargetRefusal(s) === null)).toEqual([['customer']])
  })
})
