/* SECURITY-R1 SEC-033 — switching a feature flag names the flag and the change, and is not
   made unrecorded (lib/actions/admin/flags.ts).

     · the row is written FIRST, required, on `feature_flag:<key>`, with `{ from, to }`;
     · `from` is null for a flag never set;
     · an audit row that cannot be written stops the switch (`audit_unavailable`), and the flag
       is not touched;
     · the guard's own outcome row carries the resource too.

   Pure TypeScript, no database (tests/actions/** convention): the session, the audit writer,
   the idempotency store and lib/queries/admin/sql are mocked, as tests/actions/admin/instruments
   does. `events` records the order of what the action did. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Audited = { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }

const h = vi.hoisted(() => ({
  events: [] as string[],
  audited: [] as Audited[],
  auditDown: false,
  stored: null as boolean | null,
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

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

vi.mock('@/lib/queries/admin/sql', () => ({
  asAdmin: async <T>(_session: unknown, fn: (tx: unknown) => Promise<T>) => fn({}),
  raw: (strings: readonly string[], ...values: unknown[]) => ({ strings, values }),
  rows: async (_tx: unknown, query: { strings: readonly string[]; values: unknown[] }) => {
    const text = query.strings.join('?').trim().toLowerCase()
    if (text.startsWith('select')) return h.stored === null ? [] : [{ enabled: h.stored }]
    h.events.push('write:feature_flag')
    h.stored = query.values[1] as boolean
    return []
  },
}))

const { setFlagAction } = await import('@/lib/actions/admin/flags')

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  h.events.length = 0
  h.audited.length = 0
  h.auditDown = false
  h.stored = false
})

describe('setFlagAction (SEC-033)', () => {
  it('writes the row first, required, naming the flag and the change; then switches it', async () => {
    const state = await setFlagAction({ status: 'idle' }, form({ key: 'mfa', enabled: 'true', idempotencyKey: 'k'.repeat(10) }))
    expect(state).toMatchObject({ status: 'ok', code: 'enabled', ref: 'feature_flag:mfa' })
    expect(h.events).toEqual(['audit:admin.flags.set:required', 'write:feature_flag', 'audit:admin.flags.set'])
    expect(h.audited[0]).toMatchObject({ action: 'admin.flags.set', resource: 'feature_flag:mfa', meta: { from: false, to: true }, required: true })
    // The guard's outcome row names the flag as well.
    expect(h.audited[1]).toMatchObject({ action: 'admin.flags.set', resource: 'feature_flag:mfa', meta: { outcome: 'ok' } })
    expect(h.stored).toBe(true)
  })

  it('says `from: null` for a flag that was never set', async () => {
    h.stored = null
    await setFlagAction({ status: 'idle' }, form({ key: 'csv_only', enabled: 'false', idempotencyKey: 'k'.repeat(10) }))
    expect(h.audited[0]).toMatchObject({ resource: 'feature_flag:csv_only', meta: { from: null, to: false } })
  })

  it('does not switch a flag it cannot record', async () => {
    h.auditDown = true
    const state = await setFlagAction({ status: 'idle' }, form({ key: 'csv_only', enabled: 'true', idempotencyKey: 'k'.repeat(10) }))
    expect(state).toMatchObject({ status: 'error', code: 'audit_unavailable' })
    expect(h.events).not.toContain('write:feature_flag')
    expect(h.stored).toBe(false)
  })

  it('an unknown flag is invalid input: no row, no write', async () => {
    const state = await setFlagAction({ status: 'idle' }, form({ key: 'everything', enabled: 'true', idempotencyKey: 'k'.repeat(10) }))
    expect(state.status).toBe('invalid')
    expect(h.events).toEqual([])
  })
})
