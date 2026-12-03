/* SECURITY-R1 SEC-045 — what the Register guard keeps for a replay.

   `generateReportAction` answers `ok('report_generated', id, '/r/<id>?t=<token>')`: the token is
   the whole authentication perimeter of the report link and lib/report/token.ts promises it is
   never stored. The guard used to put the whole answer into `ops.idempotency_key.response`
   (readable by staff and the regulator, kept a day) under an UNSCOPED key. Now:

     · the first caller still receives the link;
     · the stored copy — and therefore a double submit's answer — is the same `ok` without it;
     · the key is scoped to the organisation, so two tenants presenting one client token each
       get their own answer;
     · an action's own `persist` runs first, the bearer rule after it. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

const h = vi.hoisted(() => ({
  stored: new Map<string, unknown>(),
  calls: [] as { key: string; action: string; scope: unknown }[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    organizationId: '22222222-2222-4222-8222-222222222222',
    role: 'owner',
    orgType: 'customer',
    kybTier: 'T2',
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
    locale: 'en',
  },
}))

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), authSql: () => ({}), loadClockOverride: async () => null }))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  activeTenant: (s: typeof h.session) => ({ tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId }),
}))
vi.mock('@/lib/auth/access', () => ({ assert: () => undefined, permissionRefusal: () => ({ code: 'permission_denied', meta: {} }) }))
vi.mock('@/lib/queries/auth/audit', () => ({ writeAudit: async () => 'audit-1' }))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  // The real store's contract (C0): the first caller gets the value; the table keeps
  // `persist(value)` under the scoped key; a replay answers what was kept.
  withIdempotency: async <T,>(rawKey: string, action: string, fn: () => Promise<T>, scope?: { id: string } | null, options?: { persist?: (v: T) => T }) => {
    const key = scope ? `${scope.id}:${rawKey}` : rawKey
    h.calls.push({ key, action, scope })
    if (h.stored.has(`${action}|${key}`)) return { replayed: true, value: h.stored.get(`${action}|${key}`) as T }
    const value = await fn()
    h.stored.set(`${action}|${key}`, options?.persist ? options.persist(value) : value)
    return { replayed: false, value }
  },
}))

const { guardedRegister, ok, replayBody } = await import('@/lib/actions/register/guard')

const LINK = '/r/3f0c2a1e-0000-4000-8000-000000000001?t=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
const schema = z.object({ idempotencyKey: z.string().min(8) })

function form(key = 'client-key-1'): FormData {
  const f = new FormData()
  f.set('idempotencyKey', key)
  return f
}

beforeEach(() => {
  h.stored.clear()
  h.calls.length = 0
  h.session.organizationId = '22222222-2222-4222-8222-222222222222'
})

describe('the Register guard keeps no bearer link (SEC-045)', () => {
  it('the first caller gets the link; the stored copy and the replay do not', async () => {
    const run = () => guardedRegister({ action: 'register.report.generate.request', permission: 'register.report.generate' as never, schema, form: form() }, async () => ok('report_generated', 'run-1', LINK))
    const first = await run()
    expect(first).toEqual({ status: 'ok', code: 'report_generated', ref: 'run-1', detail: LINK })
    const stored = [...h.stored.values()][0]
    expect(JSON.stringify(stored)).not.toContain('?t=')
    expect(stored).toEqual({ status: 'ok', code: 'report_generated', ref: 'run-1' })
    const replay = await run()
    expect(replay).toEqual({ status: 'ok', code: 'report_generated', ref: 'run-1' })
  })

  it('scopes the key to the organisation: two tenants with one client token get their own answers', async () => {
    await guardedRegister({ action: 'x.request', permission: 'register.read' as never, schema, form: form('same-token') }, async () => ok('first'))
    h.session.organizationId = '33333333-3333-4333-8333-333333333333'
    const second = await guardedRegister({ action: 'x.request', permission: 'register.read' as never, schema, form: form('same-token') }, async () => ok('second'))
    expect(second).toMatchObject({ status: 'ok', code: 'second' })
    expect(h.calls.map((c) => c.key)).toEqual(['22222222-2222-4222-8222-222222222222:same-token', '33333333-3333-4333-8333-333333333333:same-token'])
  })

  it("runs an action's own persist first, then the bearer rule", async () => {
    await guardedRegister(
      { action: 'y.request', permission: 'register.read' as never, schema, form: form(), persist: (s) => (s.status === 'ok' ? { ...s, ref: 'redacted-by-action' } : s) },
      async () => ok('done', 'secret-ref', LINK),
    )
    expect([...h.stored.values()][0]).toEqual({ status: 'ok', code: 'done', ref: 'redacted-by-action' })
  })

  it('replayBody leaves every answer without a bearer parameter exactly as it was', () => {
    for (const s of [ok('csv_validated', 'sha', '{"rows":3}'), ok('x'), { status: 'idle' as const }, { status: 'invalid' as const, fields: { a: 'b' } }]) expect(replayBody(s)).toEqual(s)
    expect(replayBody(ok('report_generated', 'id', `https://app.example/r/x?lang=en&t=abc`))).toEqual({ status: 'ok', code: 'report_generated', ref: 'id' })
  })
})
