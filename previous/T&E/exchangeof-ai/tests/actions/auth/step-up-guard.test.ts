/* SECURITY-R1 C0, the two things lib/actions/auth/guard.ts gained:

     1. `requireStepUp` inside a handler comes back as the REFUSAL `step_up_required`, with an
        audit row that says so — not as `permission_denied` and never as `action_failed`.
     2. `persist` reaches the idempotency store, so an action whose answer carries a secret
        can keep it out of `ops.idempotency_key` (SEC-045) — in both wrappers.

   Mocked like tests/actions/auth/guard.test.ts: this is a test of the wrapper. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

const audited: { action: string; meta?: Record<string, unknown> }[] = []
const persisted: { action: string; persist: unknown }[] = []
const session = {
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  name: 'Dana Whitfield',
  email: 'dana@northwind.example',
  status: 'active' as const,
  locale: 'en' as const,
  organizationId: '22222222-2222-4222-8222-222222222222',
  organizationName: 'Northwind Systems Inc',
  role: 'owner' as const,
  orgType: 'customer' as const,
  kybTier: 'T0' as const,
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.7',
  stepUpAt: null as string | null,
}

vi.mock('@/lib/auth/session', () => {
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
  return { NotSignedIn, NotPermitted, requireSession: async () => session }
})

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
  withIdempotency: async <T,>(
    _key: string,
    action: string,
    fn: () => Promise<T>,
    _scope?: unknown,
    options?: { persist?: (v: T) => T },
  ) => {
    persisted.push({ action, persist: options?.persist })
    return { replayed: false, value: await fn() }
  },
}))

const { guarded, guardedPublic } = await import('@/lib/actions/auth/guard')
const { ok } = await import('@/components/auth/action-state')
const { requireStepUp } = await import('@/lib/auth/step-up')

const Schema = z.object({ idempotencyKey: z.string().min(8) })
function form(): FormData {
  const f = new FormData()
  f.append('idempotencyKey', 'k'.repeat(10))
  return f
}

beforeEach(() => {
  audited.length = 0
  persisted.length = 0
  session.stepUpAt = null
})

describe('requireStepUp inside guarded()', () => {
  it('answers the refusal step_up_required and audits it', async () => {
    let effect = false
    const state = await guarded({ action: 'auth.member.remove', permission: 'settings.members.write', schema: Schema, form: form() }, async ({ session: s }) => {
      requireStepUp(s)
      effect = true
      return ok()
    })
    expect(effect).toBe(false)
    expect(state).toMatchObject({ status: 'refused', code: 'step_up_required', ref: 'audit-1' })
    expect(audited.at(-1)).toMatchObject({ action: 'auth.member.remove', meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } })
  })

  it('lets the act through when the session confirmed a moment ago', async () => {
    const { SystemClock } = await import('@/lib/clock')
    session.stepUpAt = new SystemClock().iso()
    const state = await guarded({ action: 'auth.member.remove', permission: 'settings.members.write', schema: Schema, form: form() }, async ({ session: s }) => {
      requireStepUp(s)
      return ok('removed')
    })
    expect(state).toMatchObject({ status: 'ok', code: 'removed' })
  })
})

describe('persist reaches the idempotency store', () => {
  it('in guarded()', async () => {
    const strip = (s: import('@/components/auth/action-state').ActionState) => s
    await guarded({ action: 'auth.mfa.enrol_start', permission: null, schema: Schema, form: form(), persist: strip }, async () => ok())
    expect(persisted.at(-1)).toEqual({ action: 'auth.mfa.enrol_start', persist: strip })
  })

  it('in guardedPublic()', async () => {
    const strip = (s: import('@/components/auth/action-state').ActionState) => s
    await guardedPublic({ action: 'auth.password.forgot', schema: Schema, form: form(), persist: strip }, async () => ok())
    expect(persisted.at(-1)).toEqual({ action: 'auth.password.forgot', persist: strip })
  })

  it('is absent unless the action asks for it', async () => {
    await guarded({ action: 'auth.session.revoke_others', permission: null, schema: Schema, form: form() }, async () => ok())
    expect(persisted.at(-1)).toEqual({ action: 'auth.session.revoke_others', persist: undefined })
  })
})
