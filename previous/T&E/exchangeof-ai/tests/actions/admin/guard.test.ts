/* `lib/actions/admin/guard.ts` — the same five-part discipline every wave-2 package's own
   guard.ts is built on (mirrors tests/actions/auth/guard.test.ts, P2, almost line for
   line): zod first, missing idempotency key refused before any work runs, a permission
   failure is a REFUSAL that is audited, a thrown `Refused` keeps its code, an unexpected
   error is logged and never turned into an empty result. `tests/actions/**` is declared
   pure TypeScript with no database (vitest.config.ts) — the session, audit writer and
   idempotency store are mocked, and `lib/db/client` is stubbed to throw so an accidental
   real-DB import in this package fails loudly rather than silently reaching Postgres. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import type { Role } from '@/lib/auth/roles'

const audited: { action: string; meta?: Record<string, unknown> }[] = []
const session = {
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  name: 'Cem Bilgin',
  email: 'staff-ops-admin@te-staff.example',
  status: 'active' as const,
  locale: 'en' as const,
  organizationId: '33333333-3333-4333-8333-333333333333',
  organizationName: 'Exchange of AI',
  role: 'ops_admin' as Role,
  orgType: 'te_staff' as const,
  kybTier: 'T0' as const,
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.9',
}
let signedIn = true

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
  requireSession: async () => {
    if (!signedIn) throw new NotSignedIn()
    return session
  },
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; meta?: Record<string, unknown> }) => {
    audited.push({ action: input.action, meta: input.meta })
    return 'audit-1'
  },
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

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

const { Refused, guarded } = await import('@/lib/actions/admin/guard')
const { ok } = await import('@/components/admin/action-state')

const Schema = z.object({ key: z.string().min(3, 'too short'), idempotencyKey: z.string().min(8) })
const SchemaWithoutKey = z.object({ key: z.string().min(3) })

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  audited.length = 0
  signedIn = true
  session.role = 'ops_admin'
})

describe('the zod boundary', () => {
  it('returns field errors rather than throwing', async () => {
    const state = await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ key: 'ab', idempotencyKey: 'k'.repeat(10) }) },
      async () => ok(),
    )
    expect(state.status).toBe('invalid')
    if (state.status === 'invalid') expect(state.fields.key).toBe('too short')
  })

  it('does not audit an input that never reached the handler', async () => {
    await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ key: 'ab', idempotencyKey: 'k'.repeat(10) }) },
      async () => ok(),
    )
    expect(audited).toEqual([])
  })
})

describe('the idempotency key (Invariant 23)', () => {
  it('refuses before the handler runs when the schema omits the key and none is supplied', async () => {
    let ran = false
    const state = await guarded(
      { action: 'test.action', permission: null, schema: SchemaWithoutKey, form: form({ key: 'value' }) },
      async () => {
        ran = true
        return ok()
      },
    )
    expect(state).toEqual({ status: 'error', code: 'missing_idempotency_key' })
    expect(ran).toBe(false)
  })
})

describe('permission — the static matrix (integrity §2.3)', () => {
  it('refuses a session without the permission, and audits the refusal', async () => {
    session.role = 'engineer' // no admin.* permission
    const state = await guarded(
      { action: 'admin.flags.set', permission: 'admin.flags', schema: Schema, form: form({ key: 'demo_clock', idempotencyKey: 'k'.repeat(10) }) },
      async () => ok(),
    )
    expect(state.status).toBe('refused')
    if (state.status === 'refused') expect(state.code).toBe('permission_denied')
    expect(audited).toHaveLength(1)
    expect(audited[0].action).toBe('admin.flags.set')
    expect(audited[0].meta?.reason).toBe('permission_denied')
  })

  it('lets ops_admin through admin.flags', async () => {
    session.role = 'ops_admin'
    const state = await guarded(
      { action: 'admin.flags.set', permission: 'admin.flags', schema: Schema, form: form({ key: 'demo_clock', idempotencyKey: 'k'.repeat(10) }) },
      async () => ok('enabled'),
    )
    expect(state.status).toBe('ok')
  })
})

describe('a thrown Refused', () => {
  it('keeps its code and audits it, so the page can print the corpus rule', async () => {
    const state = await guarded({ action: 'admin.instruments.mode_changed', permission: null, schema: Schema, form: form({ key: 'valid-key', idempotencyKey: 'k'.repeat(10) }) }, async () => {
      throw new Refused('standardised_needs_counsel')
    })
    expect(state.status).toBe('refused')
    if (state.status === 'refused') expect(state.code).toBe('standardised_needs_counsel')
    expect(audited[0].meta?.reason).toBe('standardised_needs_counsel')
  })
})

describe('an unexpected error', () => {
  it('is logged with a code, not turned into an empty result', async () => {
    const state = await guarded({ action: 'admin.jobs.run_now', permission: null, schema: Schema, form: form({ key: 'valid-key', idempotencyKey: 'k'.repeat(10) }) }, async () => {
      throw new Error('boom')
    })
    expect(state.status).toBe('error')
    if (state.status === 'error') expect(state.code).toBe('action_failed')
  })
})
