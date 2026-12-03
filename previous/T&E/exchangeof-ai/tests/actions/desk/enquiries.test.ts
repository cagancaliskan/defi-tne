/* Desk › Deals › Enquiries — `inviteEnquiryAction` and `markEnquiryHandledAction`
   (lib/actions/desk/enquiries.ts; Round 3 · Stage 6, lane B; plan Part 5a).

     · `desk.lead.write` (desk, desk_lead): every other staff seat is refused with its audit row,
       and an impersonated desk seat too;
     · Invite to apply: sets invited_* as the person of the session, sends `lead.invite` once per
       message with the plain sign-up page in the message's own language — a page that opens
       nothing, so the outbox keeps it as it is; audit `desk.enquiry.invited`, `lead:<id>`;
     · Mark handled: sets handled_* as the person of the session, keeps an optional note; audit
       `desk.enquiry.handled`;
     · a message that is not there, or is already handled, is `not_found` — never an empty ok.

   Pure TypeScript, no database (tests/actions/** convention); 0914's policies themselves are proved
   in tests/db/lead-rls.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const dialect = new PgDialect()

const h = vi.hoisted(() => {
  const base = {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Deniz Masa',
    email: 'staff-desk@te-staff.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Exchange of AI',
    role: 'desk' as string,
    orgType: 'te_staff' as const,
    kybTier: 'T0' as const,
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
    stepUpAt: null as string | null,
  }
  return {
    base,
    session: { ...base },
    audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
    sql: [] as { text: string; params: unknown[] }[],
    answer: (() => []) as (text: string, params: unknown[]) => unknown[],
    outbox: [] as { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }[],
  }
})

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/auth/access', async () => {
  const { hasPermission, isReadVerb } = await import('@/lib/auth/roles')
  return {
    IMPERSONATION_REFUSED: 'impersonation_refused',
    assert: (s: typeof h.session, p: Parameters<typeof hasPermission>[1]) => {
      if (!hasPermission(s.role as Parameters<typeof hasPermission>[0], p)) throw new NotPermitted(p)
      if (s.impersonatedBy !== null && !isReadVerb(p)) throw new NotPermitted('impersonation_refused')
    },
    permissionRefusal: (s: typeof h.session, code: string) =>
      code === 'impersonation_refused'
        ? { code: 'impersonation_refused', meta: { outcome: 'refused', reason: 'impersonation_refused' }, detail: code }
        : { code: 'permission_denied', meta: { outcome: 'refused', reason: 'permission_denied', permission: code, role: s.role }, detail: code },
  }
})
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('no database') },
  authSql: () => { throw new Error('no database') },
  migratorSql: () => { throw new Error('no database') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'http://localhost:3000' }))
vi.mock('@/lib/queries/auth/outbox', () => ({
  enqueueOutbox: async (m: { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }) => {
    h.outbox.push(m)
    return { outboxId: 'o1' }
  },
}))

async function run(q: unknown): Promise<unknown[]> {
  const { sql: text, params } = dialect.sqlToQuery(q as Parameters<PgDialect['sqlToQuery']>[0])
  h.sql.push({ text, params })
  return h.answer(text, params)
}
vi.mock('@/lib/queries/desk/sql', async () => {
  const { sql } = await import('drizzle-orm')
  const tx = { execute: (q: unknown) => run(q) }
  return {
    raw: sql,
    rows: (_tx: unknown, q: unknown) => run(q),
    asDesk: async (_s: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    readAsDesk: async (_s: unknown, _n: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    asDeskJob: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    toIso: (v: unknown) => (v == null ? null : String(v)),
    toIsoDate: (v: unknown) => (v == null ? null : String(v).slice(0, 10)),
    readOrNull: async <T,>(_w: string, fn: () => Promise<T>) => fn(),
  }
})

const { inviteEnquiryAction, markEnquiryHandledAction } = await import('@/lib/actions/desk/enquiries')

const IDLE = { status: 'idle' } as const
const LEAD = '22222222-2222-4222-8222-222222222222'
const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries({ idempotencyKey: 'enq-key-0001', leadId: LEAD, ...fields })) f.append(k, v)
  return f
}
const updates = () => h.sql.filter((s) => /^update "?core"?\.?"?lead/i.test(s.text.trim()) || s.text.includes('update core.lead'))

beforeEach(() => {
  h.session = { ...h.base }
  h.audited.length = 0
  h.sql.length = 0
  h.outbox.length = 0
  h.answer = (text) => (text.includes('update core.lead') ? [{ name: 'Rosalind Beck', email: 'rosalind@cartwright.example', locale: 'tr', id: LEAD }] : [])
})

describe('Invite to apply', () => {
  it('sets invited_* as the person of the session, sends one plain sign-up link in the message’s language, and audits', async () => {
    expect(await inviteEnquiryAction(IDLE, form({}))).toMatchObject({ status: 'ok', code: 'invited' })
    const [u] = updates()
    expect(u.text).toContain('set invited_at = ops.now(), invited_by =')
    expect(u.text).toContain('handled_at is null')
    expect(u.params).toEqual([h.base.userId, LEAD])
    expect(h.outbox).toEqual([
      {
        to: 'rosalind@cartwright.example',
        template: 'lead.invite',
        locale: 'tr',
        vars: { name: 'Rosalind Beck', signupUrl: 'http://localhost:3000/tr/signup' },
        idempotencyKey: `lead_invite:${LEAD}`,
      },
    ])
    expect(h.audited.find((a) => a.action === 'desk.enquiry.invited' && a.resource === `lead:${LEAD}`)).toBeTruthy()
  })

  it('a message that is not there, or is already handled, is not_found and sends nothing', async () => {
    h.answer = () => []
    expect(await inviteEnquiryAction(IDLE, form({}))).toMatchObject({ status: 'error', code: 'not_found' })
    expect(h.outbox).toHaveLength(0)
  })

  it('a malformed id never reaches the database', async () => {
    expect((await inviteEnquiryAction(IDLE, form({ leadId: 'not-a-uuid' }))).status).toBe('invalid')
    expect(h.sql).toHaveLength(0)
  })
})

describe('Mark handled', () => {
  it('sets handled_* as the person of the session and keeps the note', async () => {
    expect(await markEnquiryHandledAction(IDLE, form({ note: 'Replied by phone.' }))).toMatchObject({ status: 'ok', code: 'handled' })
    const [u] = updates()
    expect(u.text).toContain('set handled_at = ops.now(), handled_by =')
    expect(u.text).toContain('handled_at is null')
    expect(u.params).toEqual([h.base.userId, 'Replied by phone.', LEAD])
    expect(h.outbox).toHaveLength(0)
    expect(h.audited.find((a) => a.action === 'desk.enquiry.handled')).toMatchObject({ resource: `lead:${LEAD}`, meta: { withNote: true } })
  })

  it('the note is optional: an empty box keeps whatever note was there', async () => {
    expect(await markEnquiryHandledAction(IDLE, form({ note: '  ' }))).toMatchObject({ status: 'ok' })
    expect(updates()[0].params).toEqual([h.base.userId, null, LEAD])
  })

  it('an already-handled message is not_found', async () => {
    h.answer = () => []
    expect(await markEnquiryHandledAction(IDLE, form({}))).toMatchObject({ status: 'error', code: 'not_found' })
  })
})

describe('desk.lead.write', () => {
  it('the desk lead may; compliance, ops admin and the officers may not — each refusal audited', async () => {
    h.session = { ...h.base, role: 'desk_lead' }
    expect((await markEnquiryHandledAction(IDLE, form({}))).status).toBe('ok')
    for (const role of ['compliance', 'head_compliance', 'ops_admin', 'officer_ceo', 'officer_fin']) {
      h.session = { ...h.base, role }
      h.audited.length = 0
      h.sql.length = 0
      const state = await inviteEnquiryAction(IDLE, form({}))
      expect(state, role).toMatchObject({ status: 'refused', code: 'permission_denied' })
      expect(h.sql, role).toHaveLength(0)
      expect(h.audited[0], role).toMatchObject({ action: 'desk.enquiry.invited', meta: { outcome: 'refused', reason: 'permission_denied' } })
    }
  })

  it('an impersonated desk seat writes nothing', async () => {
    h.session = { ...h.base, impersonatedBy: '99999999-9999-4999-8999-999999999999' }
    expect(await markEnquiryHandledAction(IDLE, form({}))).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.sql).toHaveLength(0)
  })
})
