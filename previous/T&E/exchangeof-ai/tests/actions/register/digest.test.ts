/* "Email me weekly" (lib/actions/register/digest.ts; B1-S N-7; w3-register.md §5.2, §9.1) —
   through `guardedRegister()` with a scripted transaction.

   Pinned here: the switch writes the PERSON'S OWN row (the session's person and organisation,
   never an id from the form) as an upsert; `register.read` is enough, so a viewer may hold it; the
   guard's audit row is named for what happened (`register.digest.subscribe` |
   `register.digest.unsubscribe`); an impersonated session changes nothing, though the verb is a
   read (the action refuses it itself). The row's perimeter — own row only, the job's definer
   read — is tests/db/digest-preference.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Sam Lee',
    email: 'sam@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind Systems',
    role: 'finops' as string,
    orgType: 'customer',
    kybTier: 'T2',
    grants: [] as string[],
    accountKind: 'company',
    activeMembers: 4,
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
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
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string; orgType: string; role: string; kybTier: string; userId: string }) => ({
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 4,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, tenantId: i.tenantId, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
    return []
  }
  const tx = { execute: async (q: unknown) => run(q as never) }
  return {
    ...actual,
    asRegisterTenant: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
    one: async (_tx: unknown, q: unknown) => run(q as never)[0] ?? null,
  }
})

const { setDigestPreferenceAction } = await import('@/lib/actions/register/digest')

const KEY = 'idem-key-0001'
const IDLE = { status: 'idle' } as const
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const setTo = (subscribed: string, extra: Record<string, string> = {}) => setDigestPreferenceAction(IDLE, form({ idempotencyKey: KEY, subscribed, ...extra }))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.session.role = 'viewer'
  h.session.impersonatedBy = null
})

describe('setDigestPreferenceAction', () => {
  it.each([
    ['on', 'register.digest.subscribe', true],
    ['off', 'register.digest.unsubscribe', false],
  ] as const)('%s writes the person’s own row and is audited %s', async (subscribed, action, value) => {
    // A foreign person or organisation in the form is not read at all.
    const out = await setTo(subscribed, { userId: '99999999-9999-4999-8999-999999999999', tenantId: '88888888-8888-4888-8888-888888888888' })
    expect(out).toMatchObject({ status: 'ok', code: 'digest_saved', detail: subscribed })
    const upsert = ran('insert into register.digest_preference')
    expect(upsert).toHaveLength(1)
    expect(upsert[0].text).toContain('on conflict (tenant_id, user_id) do update set subscribed = excluded.subscribed')
    expect(upsert[0].params).toEqual([h.session.organizationId, h.session.userId, value])
    expect(h.audited).toEqual([expect.objectContaining({ action, meta: { outcome: 'ok' } })])
  })

  it('register.read suffices: every customer seat holds its own switch', async () => {
    for (const role of ['viewer', 'engineer', 'finance', 'finops', 'owner', 'signing_officer']) {
      h.session.role = role
      expect(await setTo('on'), role).toMatchObject({ status: 'ok' })
    }
  })

  it('an impersonated session changes nothing, though the verb is a read', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    expect(await setTo('off')).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited[0]).toMatchObject({ action: 'register.digest.unsubscribe', meta: { outcome: 'refused', reason: 'impersonation_refused', impersonatedBy: '77777777-7777-4777-8777-777777777777' } })
  })

  it('anything but on or off is invalid, and nothing is written', async () => {
    expect(await setTo('yes')).toMatchObject({ status: 'invalid' })
    expect(h.executed).toHaveLength(0)
  })
})
