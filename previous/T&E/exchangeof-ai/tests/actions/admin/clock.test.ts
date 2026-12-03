/* SECURITY-R1 SEC-033 — moving the business clock is recorded before it is made
   (lib/actions/admin/clock.ts).

     · `set`, `reset` and `advance` each write, FIRST and required, a row on `clock_override`
       carrying the override before and after (`null` = no override);
     · a move that cannot be recorded is not made (`audit_unavailable`);
     · the guard's own rows — the outcome, and a refusal — carry the same resource.

   Pure TypeScript, no database: the session, the audit writer, the idempotency store, the job
   runner and lib/queries/admin/sql are mocked (the tests/actions/admin/instruments pattern).
   `events` records the order of what the action did. */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { FixedClock, resetClockProvider, setClockProvider } from '@/lib/clock'

type Audited = { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }

const h = vi.hoisted(() => ({
  events: [] as string[],
  audited: [] as Audited[],
  auditDown: false,
  override: null as string | null,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Cem Bilgin',
    email: 'staff-ops-admin@te-staff.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Exchange of AI',
    role: 'ops_admin' as const,
    orgType: 'te_staff' as const,
    kybTier: 'T0' as const,
    memberships: [],
    impersonatedBy: null,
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
  writeAudit: async (input: Audited) => {
    if (h.auditDown && input.required) throw Object.assign(new Error('audit_unavailable'), { code: 'audit_unavailable' })
    h.audited.push(input)
    h.events.push(`audit:${input.action}${input.required ? ':required' : ''}`)
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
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

vi.mock('@/lib/jobs/runner', () => ({
  runAllDue: async () => {
    h.events.push('jobs:run_all_due')
    return [{ kind: 'alerts' }, { kind: 'digest' }]
  },
}))

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/* A scripted transaction: the override row, Postgres' reading of an instant (here: the ISO
   string itself — the canonical form is the driver's job, not this test's), and the two writes. */
vi.mock('@/lib/queries/admin/sql', () => ({
  asAdmin: async <T>(_session: unknown, fn: (tx: unknown) => Promise<T>) => fn({}),
  raw: (strings: readonly string[], ...values: unknown[]) => ({ strings, values }),
  toIso: (v: string | null | undefined) => v ?? null,
  rows: async (_tx: unknown, query: { strings: readonly string[]; values: unknown[] }) => {
    const text = query.strings.join('?').replace(/\s+/g, ' ').trim().toLowerCase()
    if (text.startsWith('select now_at from ops.clock_override')) return h.override === null ? [] : [{ now_at: h.override }]
    if (text.startsWith('select ?::timestamptz as at')) return [{ at: query.values[0] }]
    if (text.startsWith('insert into ops.clock_override')) {
      h.events.push('write:clock_override')
      h.override = query.values[0] as string
      return []
    }
    if (text.startsWith('delete from ops.clock_override')) {
      h.events.push('delete:clock_override')
      h.override = null
      return []
    }
    throw new Error(`unexpected query: ${text}`)
  },
}))

const { advanceClockAction, resetClockAction, setClockAction } = await import('@/lib/actions/admin/clock')

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const KEY = { idempotencyKey: 'k'.repeat(10) }

beforeEach(() => {
  h.events.length = 0
  h.audited.length = 0
  h.auditDown = false
  h.override = '2026-09-14T09:00:00.000Z'
  setClockProvider(() => new FixedClock('2026-09-14T09:00:00.000Z'))
})

afterAll(() => resetClockProvider())

describe('setClockAction (SEC-033)', () => {
  it('records the override before and after, first and required, then sets it', async () => {
    const state = await setClockAction({ status: 'idle' }, form({ at: '2026-10-01T12:00:00.000Z', ...KEY }))
    expect(state).toMatchObject({ status: 'ok', code: 'set' })
    expect(h.events).toEqual(['audit:admin.clock.set:required', 'write:clock_override', 'audit:admin.clock.set'])
    expect(h.audited[0]).toMatchObject({ resource: 'clock_override', meta: { from: '2026-09-14T09:00:00.000Z', to: '2026-10-01T12:00:00.000Z' }, required: true })
    expect(h.audited[1]).toMatchObject({ resource: 'clock_override', meta: { outcome: 'ok' } })
  })

  it('an unreadable instant is refused with a row on the same resource, and nothing moves', async () => {
    const state = await setClockAction({ status: 'idle' }, form({ at: 'next tuesday-ish', ...KEY }))
    expect(state).toMatchObject({ status: 'refused', code: 'invalid_instant' })
    expect(h.events).toEqual(['audit:admin.clock.set'])
    expect(h.audited[0]).toMatchObject({ resource: 'clock_override', meta: { outcome: 'refused', reason: 'invalid_instant' } })
    expect(h.override).toBe('2026-09-14T09:00:00.000Z')
  })

  it('does not move a clock it cannot record', async () => {
    h.auditDown = true
    const state = await setClockAction({ status: 'idle' }, form({ at: '2026-10-01T12:00:00.000Z', ...KEY }))
    expect(state).toMatchObject({ status: 'error', code: 'audit_unavailable' })
    expect(h.events).not.toContain('write:clock_override')
    expect(h.override).toBe('2026-09-14T09:00:00.000Z')
  })
})

describe('resetClockAction (SEC-033)', () => {
  it('records the override it removes (to: null), then removes it', async () => {
    const state = await resetClockAction({ status: 'idle' }, form(KEY))
    expect(state).toMatchObject({ status: 'ok', code: 'reset' })
    expect(h.events).toEqual(['audit:admin.clock.reset:required', 'delete:clock_override', 'audit:admin.clock.reset'])
    expect(h.audited[0]).toMatchObject({ resource: 'clock_override', meta: { from: '2026-09-14T09:00:00.000Z', to: null } })
  })

  it('with no override, says so: from null to null', async () => {
    h.override = null
    await resetClockAction({ status: 'idle' }, form(KEY))
    expect(h.audited[0]).toMatchObject({ meta: { from: null, to: null } })
  })

  it('does not reset a clock it cannot record', async () => {
    h.auditDown = true
    expect(await resetClockAction({ status: 'idle' }, form(KEY))).toMatchObject({ status: 'error', code: 'audit_unavailable' })
    expect(h.events).not.toContain('delete:clock_override')
  })
})

describe('advanceClockAction (SEC-033)', () => {
  it('records the move before it is made and before any job runs; the after-row keeps the jobs count', async () => {
    const state = await advanceClockAction({ status: 'idle' }, form({ amount: '2d', ...KEY }))
    expect(state.status).toBe('ok')
    expect(h.events.slice(0, 3)).toEqual(['audit:admin.clock.advance:required', 'write:clock_override', 'jobs:run_all_due'])
    expect(h.audited[0]).toMatchObject({ resource: 'clock_override', meta: { from: '2026-09-14T09:00:00.000Z', to: '2026-09-16T09:00:00.000Z' }, required: true })
    const after = h.audited.find((a) => a.meta?.jobsRun !== undefined)
    expect(after).toMatchObject({ action: 'admin.clock.advance', resource: 'clock_override', meta: { from: '2026-09-14T09:00:00.000Z', jobsRun: 2 } })
  })

  it('does not advance, or run a job, when it cannot record', async () => {
    h.auditDown = true
    expect(await advanceClockAction({ status: 'idle' }, form({ amount: '1h', ...KEY }))).toMatchObject({ status: 'error', code: 'audit_unavailable' })
    expect(h.events).not.toContain('write:clock_override')
    expect(h.events).not.toContain('jobs:run_all_due')
  })
})
