/* The compliance and index guards (lib/actions/{compliance,index}/guard.ts) — SECURITY-R1 SEC-045
   and SEC-011, at the wrapper every action of the two areas goes through.

     · SEC-045: the idempotency key is namespaced by the caller's organisation before it reaches
       ops.idempotency_key — both guards used to pass no scope, so one officer's token could be
       answered with another's stored response;
     · SEC-011: a handler that calls `requireStepUp` is answered `step_up_required` — its own
       code, not `permission_denied` — with ONE audit row whose detail is the literal
       `{ outcome, reason, confirmedBefore }` (tests/perimeter/tenant-audit-no-screening.test.ts
       reads details as literals), and never an error. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { OffsetClock, SystemClock } from '@/lib/clock'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId: unknown; meta?: Record<string, unknown> }[],
  scopes: [] as unknown[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Officer',
    email: 'officer@te-staff.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222' as string | null,
    organizationName: 'Exchange of AI (staff)',
    role: 'compliance' as string,
    orgType: 'te_staff' as string,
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
  writeAudit: async (i: { action: string; tenantId: unknown; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, tenantId: i.tenantId, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>, scope?: unknown) => {
    h.scopes.push(scope)
    return { replayed: false, value: await fn() }
  },
}))
vi.mock('@/lib/queries/index/sql', () => ({ pgMessage: (e: unknown) => (e as { message?: string })?.message ?? null }))

const compliance = await import('@/lib/actions/compliance/guard')
const index = await import('@/lib/actions/index/guard')
const { requireStepUp } = await import('@/lib/auth/step-up')

const Schema = z.object({ idempotencyKey: z.string().min(8) })
const form = () => {
  const f = new FormData()
  f.append('idempotencyKey', 'same-token-0001')
  return f
}

beforeEach(() => {
  h.audited.length = 0
  h.scopes.length = 0
  h.session.role = 'compliance'
  h.session.orgType = 'te_staff'
  h.session.organizationId = '22222222-2222-4222-8222-222222222222'
  h.session.stepUpAt = new SystemClock().now().toISOString()
})

describe('SEC-045 — the key is scoped to the caller’s organisation', () => {
  it('compliance: { id: organisation, tenantId: organisation }', async () => {
    await compliance.guarded({ action: 'compliance.ladder.step_applied', permission: 'compliance.ladder.step', schema: Schema, form: form() }, async () => compliance.ok('x'))
    expect(h.scopes).toEqual([{ id: '22222222-2222-4222-8222-222222222222', tenantId: '22222222-2222-4222-8222-222222222222' }])
  })

  it('index: the same shape, for the administrator’s organisation', async () => {
    h.session.role = 'index_admin'
    h.session.orgType = 'benchmark_admin'
    h.session.organizationId = '33333333-3333-4333-8333-333333333333'
    await index.guarded({ action: 'index.point.suspend', permission: 'index.series.suspend', schema: Schema, form: form() }, async () => index.ok('x'))
    expect(h.scopes).toEqual([{ id: '33333333-3333-4333-8333-333333333333', tenantId: '33333333-3333-4333-8333-333333333333' }])
  })

  it('a seatless caller is scoped to themselves, with no tenant written', async () => {
    h.session.organizationId = null
    await compliance.guarded({ action: 'compliance.ladder.step_applied', permission: null, schema: Schema, form: form() }, async () => compliance.ok('x'))
    expect(h.scopes).toEqual([{ id: h.session.userId, tenantId: null }])
  })
})

describe('SEC-011 — `requireStepUp` inside a handler is a refusal with its own code and one audit row', () => {
  it('compliance: `step_up_required`, `confirmedBefore: false` when the session never confirmed', async () => {
    h.session.stepUpAt = null
    const state = await compliance.guarded({ action: 'compliance.halts.restored', permission: 'halt.restore', schema: Schema, form: form() }, async ({ session }) => {
      requireStepUp(session)
      return compliance.ok('should-not-happen')
    })
    expect(state).toEqual({ status: 'refused', code: 'step_up_required', ref: 'audit-1', detail: undefined })
    expect(h.audited).toEqual([{ action: 'compliance.halts.restored', tenantId: h.session.organizationId, meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } }])
  })

  it('index: `step_up_required`, `confirmedBefore: true` when the confirmation has gone stale', async () => {
    h.session.role = 'oversight_member'
    h.session.orgType = 'benchmark_admin'
    h.session.stepUpAt = new OffsetClock(new SystemClock(), -30 * 60 * 1000).iso()
    const state = await index.guarded({ action: 'index.series.restore', permission: 'index.override', schema: Schema, form: form() }, async ({ session }) => {
      requireStepUp(session)
      return index.ok('should-not-happen')
    })
    expect(state).toMatchObject({ status: 'refused', code: 'step_up_required', ref: 'audit-1' })
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0].meta).toEqual({ outcome: 'refused', reason: 'step_up_required', confirmedBefore: true })
  })

  it('a fresh confirmation passes straight through to the handler', async () => {
    const state = await compliance.guarded({ action: 'compliance.halts.restored', permission: 'halt.restore', schema: Schema, form: form() }, async ({ session }) => {
      requireStepUp(session)
      return compliance.ok('restored')
    })
    expect(state).toMatchObject({ status: 'ok', code: 'restored' })
  })
})
