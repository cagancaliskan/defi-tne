/* Owner authority grants — the actions (lib/actions/auth/members.ts `grantAuthorityAction`,
   `revokeAuthorityAction`; W2-L1, F1; ADR-0003 #9 amended; BUILD-SPEC §3.10).

     · only an owner gives or takes away (`settings.authority.grant`): an admin is refused with an
       audit row, and nothing is written;
     · a grantee that is not an active owner is `grant_owner_only`; outside a customer organisation
       `grant_customer_only`; a live grant `already_granted`; nothing live `not_granted`;
     · impersonation is refused (the verb is a write), and so is a session without a fresh
       step-up (SEC-011 — the step-up IS the password check; the action takes no password);
     · a self-grant succeeds; `both` writes two rows, two audit rows and ONE notice;
     · every owner is told (`authority_granted` / `authority_revoked`, the authority named in
       each recipient's own words);
     · no password and no permission verb reaches an audit row: the input carries neither.

   The session, the SQL, the audit writer, the idempotency store, the notices and next/cache are
   mocked; the database half is tests/db/member-grants.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

const OWNER = '11111111-1111-4111-8111-111111111111'
const ORG = '22222222-2222-4222-8222-222222222222'
const TARGET = '33333333-3333-4333-8333-333333333333'

const h = vi.hoisted(() => ({
  /** The target seat as the locked read sees it (null: no seat here), and its person's status. */
  target: { role: 'owner' as string | null, status: 'active' },
  /** The target's live grants. */
  live: [] as string[],
  inserted: [] as { authority: string; grantedBy: string }[],
  revokedUpdates: [] as string[],
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  notified: [] as { event: string; subjectUserId: string | null; meta?: Record<string, unknown>; localized?: Record<string, Record<string, string>> }[],
  revalidated: [] as string[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Tom Castellanos',
    email: 'tom@pathfinder.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Pathfinder Systems Inc',
    role: 'owner' as string,
    orgType: 'customer' as string,
    kybTier: 'T2',
    grants: [] as string[],
    memberships: [] as unknown[],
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
  runtimeSql: () => { throw new Error('tests/actions: no database in this suite') },
  authSql: () => { throw new Error('tests/actions: no database in this suite') },
  migratorSql: () => { throw new Error('tests/actions: no database in this suite') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

type Q = { text: string; values: unknown[] }
vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
  rows: async (_tx: unknown, q: Q) => {
    const text = q.text.replace(/\s+/g, ' ')
    if (/for update/.test(text)) {
      // SEC-068: the owner seats and the target's own, locked.
      const out: { user_id: string; role: string }[] = [{ user_id: OWNER, role: 'owner' }]
      if (h.target.role !== null) out.push({ user_id: TARGET, role: h.target.role })
      return out
    }
    if (/select status from auth\."user"/.test(text)) return [{ status: h.target.status }]
    if (/select authority from core\.member_grant/.test(text)) return h.live.map((authority) => ({ authority }))
    if (/insert into core\.member_grant/.test(text)) {
      const authority = String(q.values[2])
      h.inserted.push({ authority, grantedBy: String(q.values[3]) })
      return [{ id: `grant-${authority}` }]
    }
    throw new Error(`unexpected query: ${text}`)
  },
  asStaff: async <T,>(_actor: string | null, fn: (tx: unknown) => Promise<T>) =>
    fn({
      execute: async (q: Q) => {
        const text = q.text.replace(/\s+/g, ' ').trim()
        if (/^update core\.member_grant/.test(text)) {
          h.revokedUpdates.push(text)
          const frag = q.values[4] as Q | undefined
          const only = frag && frag.values.length > 0 ? String(frag.values[0]).split(',') : null
          const taken = h.live.filter((a) => only === null || only.includes(a))
          h.live = h.live.filter((a) => !taken.includes(a))
          return taken.map((authority) => ({ id: `grant-${authority}`, authority }))
        }
        return []
      },
    }),
  readBootstrap: async <T,>(_what: string, fn: () => Promise<T>) => fn(),
  readOrNull: async <T,>(_what: string, fn: () => Promise<T>) => fn(),
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
  toIso: (v: unknown) => (v == null ? null : String(v)),
  toIsoDate: (v: unknown) => (v == null ? null : String(v)),
}))
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: { event: string; subjectUserId: string | null; meta?: Record<string, unknown>; localized?: Record<string, Record<string, string>> }) => {
    h.notified.push({ event: n.event, subjectUserId: n.subjectUserId, meta: n.meta, localized: n.localized })
    return { queued: 2, failed: 0 }
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'http://localhost:3000', auth: { api: {} } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => h.revalidated.push(p) }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined }))

const { grantAuthorityAction, revokeAuthorityAction } = await import('@/lib/actions/auth/members')
const { AUTH_ACTIONS } = await import('@/lib/actions/auth/registry')

const IDLE = { status: 'idle' } as const
let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  f.append('idempotencyKey', `authority-key-${++seq}`)
  return f
}
const grant = (authority: string, memberUserId = TARGET) => grantAuthorityAction(IDLE, form({ memberUserId, authority }))
const revoke = (authority: string, memberUserId = TARGET) => revokeAuthorityAction(IDLE, form({ memberUserId, authority }))

beforeEach(() => {
  h.target = { role: 'owner', status: 'active' }
  h.live = []
  h.inserted.length = 0
  h.revokedUpdates.length = 0
  h.audited.length = 0
  h.notified.length = 0
  h.revalidated.length = 0
  h.session.role = 'owner'
  h.session.orgType = 'customer'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().iso()
})

describe('who may give or take away a grant', () => {
  it('refuses an admin — permission_denied, audited, nothing written', async () => {
    h.session.role = 'admin'
    expect(await grant('sign')).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(await revoke('sign')).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.inserted).toEqual([])
    expect(h.revokedUpdates).toEqual([])
    expect(h.audited.map((a) => [a.action, a.meta?.reason])).toEqual([
      ['auth.member.grant_authority', 'permission_denied'],
      ['auth.member.revoke_authority', 'permission_denied'],
    ])
  })

  it('refuses an impersonated owner session (the verb writes)', async () => {
    h.session.impersonatedBy = '99999999-9999-4999-8999-999999999999'
    expect(await grant('sign')).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(await revoke('sign')).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.inserted).toEqual([])
  })

  it('refuses outside a customer organisation (grant_customer_only)', async () => {
    h.session.orgType = 'provider'
    h.session.role = 'owner' // a forged fit: the org type answers first
    const state = await grant('sign')
    expect(state.status).toBe('refused')
    expect(h.inserted).toEqual([])
  })

  it('asks for a fresh step-up (SEC-011) before anything is read or written', async () => {
    h.session.stepUpAt = null
    expect(await grant('buy')).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(await revoke('buy')).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.inserted).toEqual([])
    expect(h.revokedUpdates).toEqual([])
  })
})

describe('giving', () => {
  it('gives to another owner: one row, one audit row on the grant, every owner told, the page revalidated', async () => {
    expect(await grant('buy')).toMatchObject({ status: 'ok', code: 'authority_granted' })
    expect(h.inserted).toEqual([{ authority: 'buy', grantedBy: OWNER }])
    expect(h.audited[0]).toEqual({
      action: 'auth.member.grant_authority',
      resource: 'member_grant:grant-buy',
      meta: { tenantId: ORG, member: TARGET, authority: 'buy', self: false },
    })
    expect(h.notified).toHaveLength(1)
    expect(h.notified[0]).toMatchObject({ event: 'authority_granted', subjectUserId: TARGET, meta: { byName: 'Tom Castellanos' } })
    expect(h.notified[0].localized).toEqual({ en: { authority: 'Can buy for the company' }, tr: { authority: 'Şirket adına satın alabilir' } })
    expect(h.revalidated, 'W4 H-2: the one Settings page').toEqual(['/settings'])
  })

  it('a self-grant succeeds and says so', async () => {
    expect(await grant('sign', OWNER)).toMatchObject({ status: 'ok' })
    expect(h.audited[0].meta).toMatchObject({ member: OWNER, self: true })
  })

  it('both: two rows, two audit rows, ONE notice naming both', async () => {
    expect(await grant('both')).toMatchObject({ status: 'ok', code: 'authority_granted' })
    expect(h.inserted.map((i) => i.authority)).toEqual(['sign', 'buy'])
    expect(h.audited.filter((a) => a.action === 'auth.member.grant_authority' && a.resource?.startsWith('member_grant:'))).toHaveLength(2)
    expect(h.notified).toHaveLength(1)
    expect(h.notified[0].localized?.en.authority).toBe('Can sell and buy for the company')
  })

  it('both, with one already live: gives only the missing one', async () => {
    h.live = ['sign']
    expect(await grant('both')).toMatchObject({ status: 'ok' })
    expect(h.inserted.map((i) => i.authority)).toEqual(['buy'])
  })

  it('already_granted when nothing is missing; grant_owner_only for a seat that is not an active owner; not_found for no seat', async () => {
    h.live = ['sign']
    expect(await grant('sign')).toMatchObject({ status: 'refused', code: 'already_granted' })
    h.live = []
    h.target.role = 'finance'
    expect(await grant('sign')).toMatchObject({ status: 'refused', code: 'grant_owner_only' })
    h.target = { role: 'owner', status: 'suspended' }
    expect(await grant('sign')).toMatchObject({ status: 'refused', code: 'grant_owner_only' })
    h.target = { role: null, status: 'active' }
    expect(await grant('sign')).toMatchObject({ status: 'error', code: 'not_found' })
    expect(h.inserted).toEqual([])
  })
})

describe('taking away', () => {
  it('takes a live grant away without asking for anything but the step-up, reason `revoked`', async () => {
    h.live = ['sign', 'buy']
    expect(await revoke('sign')).toMatchObject({ status: 'ok', code: 'authority_revoked' })
    expect(h.live).toEqual(['buy'])
    expect(h.audited[0]).toEqual({
      action: 'auth.member.revoke_authority',
      resource: 'member_grant:grant-sign',
      meta: { tenantId: ORG, member: TARGET, authority: 'sign', reason: 'revoked' },
    })
    expect(h.notified[0]).toMatchObject({ event: 'authority_revoked', subjectUserId: TARGET })
  })

  it('not_granted when nothing of that authority is live', async () => {
    h.live = ['buy']
    expect(await revoke('sign')).toMatchObject({ status: 'refused', code: 'not_granted' })
    expect(h.notified).toEqual([])
  })
})

describe('what reaches the record', () => {
  it('no password, no permission verb, in any audit row', async () => {
    h.live = []
    await grant('both')
    await revoke('both')
    for (const a of h.audited) {
      const text = JSON.stringify(a.meta ?? {})
      expect(text).not.toMatch(/password|settings\.authority\.grant|signature\.sign|quote\.accept/)
    }
  })

  it('both actions are registered with the owner-only verb', () => {
    const rows = AUTH_ACTIONS.filter((a) => a.name.endsWith('grantAuthorityAction') || a.name.endsWith('revokeAuthorityAction'))
    expect(rows.map((r) => [r.auditAction, r.permission])).toEqual([
      ['auth.member.grant_authority', 'settings.authority.grant'],
      ['auth.member.revoke_authority', 'settings.authority.grant'],
    ])
  })
})
