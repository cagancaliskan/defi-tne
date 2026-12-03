/* Every area's guard names the administrator behind an impersonated session, on every row it
   writes (Wave 0 round 3, verdict2-0 #2, second half).

   THE DEFECT. An impersonated session carries the user id of the person being impersonated,
   so the guards' audit rows read as that person's own acts. The re-probe's E1: an ops_admin
   acting as a customer owner signed the `finality` acknowledgement, and the only record of it
   named the owner. Only lane A's `impersonation_refused` row (lib/auth/access.ts,
   `permissionRefusal`) carried `impersonatedBy`; the success row, the handler's own step rows,
   a thrown refusal and an error did not.

   What is asserted, for each of the eight guards —
   lib/actions/{auth,compliance,register,index,desk,admin,market-buyer,market-seller}/guard.ts:
     1. IMPERSONATED: the handler's step row and the outcome row carry `impersonatedBy` = the
        administrator's own id; so does the row for an error, and the row for a permission
        refusal. A handler cannot overwrite it by putting its own `impersonatedBy` in a detail.
     2. NOT IMPERSONATED: every detail is exactly what it was — no `impersonatedBy` key at all,
        so no existing chain reads differently.

   `lib/auth/access` is replaced here: this is a test of the WRAPPERS' audit rows, not of which
   verbs an impersonated session holds (that is access.ts's, and it is changing this round), so
   the permission check is a switch the test throws. Session, audit writer and idempotency are
   mocked as in tests/actions/auth/guard.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import type { Permission } from '@/lib/auth/roles'

type AuditFn = (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>

const ADMIN = '99999999-9999-4999-8999-999999999999'
const ORG = '22222222-2222-4222-8222-222222222222'

const h = vi.hoisted(() => ({
  audited: [] as { tenantId: string | null; action: string; meta?: Record<string, unknown> }[],
  /** The code `assert` throws, or null to let the verb through. */
  refuse: null as string | null,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ruth Adeyemi',
    email: 'lakeshore-buyer@lakeshore.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '22222222-2222-4222-8222-222222222222' as string | null,
    organizationName: 'Lakeshore',
    role: 'owner' as string | null,
    orgType: 'customer' as string | null,
    kybTier: 'T2' as const,
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.7',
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

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  getSession: async () => h.session,
  activeTenant: (s: typeof h.session) =>
    s.organizationId && s.orgType && s.role
      ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId }
      : null,
}))

vi.mock('@/lib/auth/access', () => ({
  assert: () => {
    if (h.refuse) throw new NotPermitted(h.refuse)
  },
  can: () => h.refuse === null,
  permissionRefusal: (s: typeof h.session, code: string) => ({
    code: 'permission_denied',
    meta: { outcome: 'refused', reason: 'permission_denied', permission: code, role: s.role ?? 'none' },
    detail: code,
  }),
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { tenantId: string | null; action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ tenantId: i.tenantId, action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

vi.mock('@/lib/queries/index/sql', () => ({ pgMessage: () => null }))

// The error cases log on purpose; the log line is not what this file is about.
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))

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

const auth = await import('@/lib/actions/auth/guard')
const compliance = await import('@/lib/actions/compliance/guard')
const register = await import('@/lib/actions/register/guard')
const index = await import('@/lib/actions/index/guard')
const desk = await import('@/lib/actions/desk/guard')
const admin = await import('@/lib/actions/admin/guard')
const buyer = await import('@/lib/actions/market-buyer/guard')
const seller = await import('@/lib/actions/market-seller/guard')

const Schema = z.object({ idempotencyKey: z.string().min(8) })
const PERMISSION: Permission = 'settings.org.write'

let n = 0
function form(): FormData {
  const f = new FormData()
  n += 1
  f.append('idempotencyKey', `stamp-key-${String(n).padStart(4, '0')}`)
  return f
}

/** The handler's own work: one step row, then whatever the case needs (a throw). */
type Body = (audit: AuditFn) => Promise<void>

const GUARDS: { name: string; run: (body: Body) => Promise<{ status: string }> }[] = [
  {
    name: 'auth',
    run: (body) => auth.guarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async ({ audit }) => (await body(audit), auth.ok('done'))),
  },
  {
    name: 'compliance',
    run: (body) => compliance.guarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async ({ audit }) => (await body(audit), compliance.ok('done'))),
  },
  {
    name: 'register',
    run: (body) => register.guardedRegister({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async ({ audit }) => (await body(audit), register.ok('done'))),
  },
  {
    name: 'index',
    run: (body) => index.guarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async ({ audit }) => (await body(audit), index.ok('done'))),
  },
  {
    name: 'desk',
    run: (body) => desk.guarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async ({ audit }) => (await body(audit), desk.ok('done'))),
  },
  {
    name: 'admin',
    run: (body) => admin.guarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async ({ audit }) => (await body(audit), admin.ok('done'))),
  },
  {
    name: 'market-buyer',
    run: (body) => buyer.guardedMarketBuyer({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async ({ audit }) => (await body(audit), buyer.ok('done'))),
  },
  {
    name: 'market-seller',
    run: (body) => seller.marketGuarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async ({ audit }) => (await body(audit), seller.ok('done'))),
  },
]

const step: Body = async (audit) => {
  await audit('test.stamp.step', 'thing:1', { k: 'v' })
}

beforeEach(() => {
  h.audited.length = 0
  h.refuse = null
  h.session.impersonatedBy = null
})

describe.each(GUARDS)('$name guard', ({ run }) => {
  describe('an impersonated session', () => {
    beforeEach(() => {
      h.session.impersonatedBy = ADMIN
    })

    it("stamps the administrator on the handler's step row and on the outcome row", async () => {
      const state = await run(step)
      expect(state.status).toBe('ok')
      expect(h.audited.length).toBe(2)
      expect(h.audited[0]).toMatchObject({ tenantId: ORG, action: 'test.stamp.step', meta: { k: 'v', impersonatedBy: ADMIN } })
      expect(h.audited[1]).toMatchObject({ tenantId: ORG, action: 'test.stamp', meta: { outcome: 'ok', impersonatedBy: ADMIN } })
    })

    it('a handler cannot write its own impersonatedBy over the real one', async () => {
      await run(async (audit) => {
        await audit('test.stamp.step', undefined, { impersonatedBy: 'someone-else' })
      })
      expect(h.audited[0]?.meta?.impersonatedBy).toBe(ADMIN)
    })

    it('stamps the row for an error', async () => {
      const state = await run(async (audit) => {
        await step(audit)
        throw new Error('the database went away')
      })
      expect(state.status).toBe('error')
      const last = h.audited.at(-1)
      expect(last).toMatchObject({ action: 'test.stamp', meta: { outcome: 'error', impersonatedBy: ADMIN } })
    })

    it('stamps the row for a permission refusal', async () => {
      h.refuse = PERMISSION
      const state = await run(step)
      expect(state.status).toBe('refused')
      expect(h.audited).toHaveLength(1)
      expect(h.audited[0]?.meta).toMatchObject({ outcome: 'refused', impersonatedBy: ADMIN })
    })
  })

  describe("a person's own session", () => {
    it('writes exactly the detail it always did — no impersonatedBy key at all', async () => {
      await run(step)
      expect(h.audited[0]?.meta).toEqual({ k: 'v' })
      expect(h.audited[1]?.meta).not.toHaveProperty('impersonatedBy')
      await run(async (audit) => {
        await step(audit)
        throw new Error('the database went away')
      })
      expect(h.audited.at(-1)?.meta).toEqual({ outcome: 'error' })
      h.refuse = PERMISSION
      await run(step)
      expect(h.audited.at(-1)?.meta).not.toHaveProperty('impersonatedBy')
    })
  })
})

describe('the auth guard: a RETURNED failure names its reason on its one row, and carries the row id', () => {
  it("answers failed('not_found') with the id of the row that says not_found", async () => {
    const state = await auth.guarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async () => auth.failed('not_found'))
    expect(state).toEqual({ status: 'error', code: 'not_found', ref: 'audit-1' })
    expect(h.audited).toEqual([{ tenantId: ORG, action: 'test.stamp', meta: { outcome: 'error', reason: 'not_found' } }])
  })

  it('keeps a reference the handler already had, and leaves an ok row as it was', async () => {
    const kept = await auth.guarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async () => auth.failed('not_found', 'row-0'))
    expect(kept).toEqual({ status: 'error', code: 'not_found', ref: 'row-0' })
    h.audited.length = 0
    const done = await auth.guarded({ action: 'test.stamp', permission: PERMISSION, schema: Schema, form: form() }, async () => auth.ok('done'))
    expect(done).toEqual({ status: 'ok', code: 'done', ref: undefined })
    expect(h.audited).toEqual([{ tenantId: ORG, action: 'test.stamp', meta: { outcome: 'ok' } }])
  })
})
