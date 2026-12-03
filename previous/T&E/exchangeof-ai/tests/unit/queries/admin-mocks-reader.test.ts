/* SECURITY-R1 SEC-016 (fix round, verifier 3 #1): /admin/mocks called `mockPanel()` before its
   frame's gate and with no session, so any visitor ran eight reads of the outbox, the alerts,
   the KYB cases and the sanctions list. The panel is now EMPTY — and the database untouched — for
   anyone but an `admin.mocks` seat, so the page still renders its frame's refusal. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ reads: 0, session: null as Record<string, unknown> | null }))

vi.mock('@/adapters/mock/db', () => ({
  mockSql: () => {
    h.reads += 1
    const q = async () => []
    return q
  },
}))
vi.mock('@/adapters', () => ({ mockFlagState: () => ({ payments: true }) }))
vi.mock('@/lib/auth/session', () => ({ getSession: async () => h.session }))
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), authSql: () => ({}), loadClockOverride: async () => null }))

const { mockPanel, mayReadMocks } = await import('@/lib/queries/admin/mocks')

const seat = (over: Record<string, unknown>) => ({ userId: 'u', organizationId: null, hold: null, impersonatedBy: null, ...over })

beforeEach(() => {
  h.reads = 0
  h.session = null
})

describe('mockPanel — only an admin.mocks seat reads it', () => {
  it.each([
    ['signed out', null],
    ['a customer owner', seat({ role: 'owner', orgType: 'customer' })],
    ['a desk seat', seat({ role: 'desk', orgType: 'te_staff' })],
    ['an ops_admin held at enrolment', seat({ role: 'ops_admin', orgType: 'te_staff', hold: 'mfa_enrolment' })],
    ['an impersonated ops_admin', seat({ role: 'ops_admin', orgType: 'te_staff', impersonatedBy: 'x' })],
  ])('%s: an empty panel, and no read', async (_label, s) => {
    h.session = s
    const panel = await mockPanel()
    expect(panel.outbox).toEqual([])
    expect(panel.internalAlerts).toEqual([])
    expect(panel.kybCases).toEqual([])
    expect(h.reads).toBe(0)
  })

  it('an ops_admin seat reads', async () => {
    h.session = seat({ role: 'ops_admin', orgType: 'te_staff' })
    expect(mayReadMocks(h.session as never)).toBe(true)
    await mockPanel()
    expect(h.reads).toBe(1)
  })
})
