/* #59 (Round 4 · Part 2, L-TRANSFERS): the desk lead re-freezes a settled price whose signed copy
   cannot be read back — and nobody else, and not without a fresh "Confirm it's you" or a reason.

   The door's refusals happen before any database session opens, so they are held here against a
   database that refuses to be opened (the impersonation suite's mocks):

     · an impersonated desk lead → impersonation_refused, one row naming the administrator;
     · the desk (it holds evidence_pack.write too) → permission_denied, before any read;
     · a customer seat → permission_denied;
     · the desk lead with no fresh step-up → step_up_required with the step-up rule (SEC-011);
     · no written reason → invalid at the zod boundary, no audit row, no database;
     · the desk lead, confirmed, with a reason → reaches the database.

   The rules that need the rows — rfq/desk only, executed/settled only, an unsealed pack, only
   while the copy is unreadable, a new document naming the one it replaces — are driven against a
   real database in tests/db/transfers-integrity.test.ts ('#59 · the desk lead re-freezes …'). */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SystemClock } from '@/lib/clock'

const ADMIN = '99999999-9999-4999-8999-999999999999'
const ORG = '22222222-2222-4222-8222-222222222222'
const USER = '11111111-1111-4111-8111-111111111111'
const SLICE = '0b6f7a3e-3c1d-4f6e-9f5b-2a7d8c9e0f11'

const h = vi.hoisted(() => ({
  audited: [] as { tenantId: string | null; actorUserId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }[],
  opened: [] as string[],
  session: null as Record<string, unknown> | null,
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

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  getSession: async () => h.session,
  requireSession: async () => {
    if (!h.session) throw new NotSignedIn()
    return h.session
  },
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { tenantId: string | null; actorUserId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ tenantId: i.tenantId, actorUserId: i.actorUserId, action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

vi.mock('@/lib/db/withSession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db/withSession')>()
  const refuse = (name: string) => async () => {
    h.opened.push(name)
    throw new Error(`tests: ${name} opened a database session`)
  }
  return { ...actual, withSession: refuse('withSession'), withStaff: refuse('withStaff'), withIndex: refuse('withIndex') }
})
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    h.opened.push('runtimeSql')
    throw new Error('tests: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests: no database in this suite')
  },
  db: {},
  closeDb: async () => {},
  loadClockOverride: async () => null,
}))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))

const { refreezeSettledPriceAction } = await import('@/lib/actions/transfers/refreeze')
const { STEP_UP_RULE } = await import('@/lib/auth/step-up')
const { REASON_RULES } = await import('@/lib/actions/lifecycle/types')
const { TRANSFERS_ACTIONS } = await import('@/lib/actions/transfers/registry')

type Seat = { role: string; orgType?: string; impersonatedBy?: string | null; stepUpAt?: string | null }

function seat({ role, orgType = 'te_staff', impersonatedBy = null, stepUpAt = null }: Seat): void {
  h.session = {
    sessionId: 's-1',
    userId: USER,
    name: 'Desk Lead',
    email: 'lead@te.example',
    status: 'active',
    locale: 'en',
    organizationId: ORG,
    organizationName: 'T&E',
    role,
    orgType,
    kybTier: 'T2',
    memberships: [],
    impersonatedBy,
    stepUpAt,
    ip: '203.0.113.7',
  }
}

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  f.append('idempotencyKey', `refreeze-${Math.random().toString(36).slice(2, 10)}`)
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const IDLE = { status: 'idle' } as const
const REASON = 'The stored copy was lost in the blob migration; both officers are on the call.'
const fresh = () => new SystemClock().iso()

beforeEach(() => {
  h.audited.length = 0
  h.opened.length = 0
  h.session = null
})

describe('#59 · who may re-freeze a settled price', () => {
  it('the registry row names the action, its verb and its audit action', () => {
    expect(TRANSFERS_ACTIONS.find((a) => a.name === 'transfers/refreeze.refreezeSettledPriceAction')).toMatchObject({
      permission: 'evidence_pack.write',
      auditAction: 'transfers.settled_price.refreeze',
    })
  })

  it('an impersonated desk lead is impersonation_refused, one row naming the administrator, no database', async () => {
    seat({ role: 'desk_lead', impersonatedBy: ADMIN, stepUpAt: fresh() })
    const state = await refreezeSettledPriceAction(IDLE, form({ sliceId: SLICE, reason: REASON }))
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused', rule: REASON_RULES.impersonation_refused })
    expect(h.opened).toEqual([])
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({ action: 'transfers.settled_price.refreeze', resource: `slice:${SLICE}`, meta: { outcome: 'refused', impersonatedBy: ADMIN } })
  })

  it('the desk holds evidence_pack.write too, and is refused: the desk lead re-freezes', async () => {
    seat({ role: 'desk', stepUpAt: fresh() })
    const state = await refreezeSettledPriceAction(IDLE, form({ sliceId: SLICE, reason: REASON }))
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.opened, 'refused before any read').toEqual([])
    expect(h.audited[0]).toMatchObject({ action: 'transfers.settled_price.refreeze', meta: { outcome: 'refused', code: 'permission_denied' } })
  })

  it('a customer seat is permission_denied', async () => {
    seat({ role: 'owner', orgType: 'customer', stepUpAt: fresh() })
    const state = await refreezeSettledPriceAction(IDLE, form({ sliceId: SLICE, reason: REASON }))
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.opened).toEqual([])
  })

  it('the desk lead without a fresh confirmation is step_up_required, with the step-up rule (SEC-011)', async () => {
    for (const stepUpAt of [null, '2026-01-01T00:00:00.000Z']) {
      h.audited.length = 0
      seat({ role: 'desk_lead', stepUpAt })
      const state = await refreezeSettledPriceAction(IDLE, form({ sliceId: SLICE, reason: REASON }))
      expect(state).toMatchObject({ status: 'refused', code: 'step_up_required', rule: STEP_UP_RULE })
      expect(h.opened).toEqual([])
      expect(h.audited[0]).toMatchObject({ action: 'transfers.settled_price.refreeze', meta: { outcome: 'refused', code: 'step_up_required' } })
    }
  })

  it('no written reason is invalid at the boundary: no audit row, no database', async () => {
    seat({ role: 'desk_lead', stepUpAt: fresh() })
    for (const fields of [{ sliceId: SLICE }, { sliceId: SLICE, reason: '   ' }] as Record<string, string>[]) {
      const state = await refreezeSettledPriceAction(IDLE, form(fields))
      expect(state.status).toBe('invalid')
      expect(state.status === 'invalid' && state.fields.reason).toBeTruthy()
    }
    expect(h.audited).toEqual([])
    expect(h.opened).toEqual([])
  })

  it('the desk lead, confirmed, with a reason, reaches the database', async () => {
    seat({ role: 'desk_lead', stepUpAt: fresh() })
    const state = await refreezeSettledPriceAction(IDLE, form({ sliceId: SLICE, reason: REASON }))
    expect(state.status).toBe('error')
    expect(h.opened.length).toBeGreaterThan(0)
  })
})
