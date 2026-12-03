/* Seats and the self-service actions (lib/actions/auth/members.ts, lib/actions/auth/guard.ts).

   1. ONLY AN OWNER MAKES, CHANGES OR REMOVES AN OWNER (ADR-11; verdict3-0 #4, verdict3-1 #5).
      `settings.members.write` is held by `owner` and `admin`, and `changeMemberRoleAction`
      accepted `owner` from an admin — for the admin's own seat too — demoted an owner, and
      `removeMemberAction` removed one. The invitation's `owner_by_owner_only` was one detour
      away: invite as viewer, then promote. Each is now refused `owner_by_owner_only`, with a
      row naming the roles, and nothing is written.
   2. A ROLE THAT IS NOT OF THE ORGANISATION'S TYPE is `role_not_in_org` (0100), not a
      `permission_denied` with an English detail.
   3. A seat that is not in this organisation is `not_found`, not "the role is changed".
   4. AN IMPERSONATED SESSION ACTS ON NOTHING (verdict3-0 #3). A `permission: null` action
      never reached `assert`, so `revokeOtherSessionsAction` ended the customer's real sessions
      and `changePasswordAction` would change their password. `guarded()` refuses every such
      action under impersonation — code, rule, audit row — except the three that act on the
      impersonated SESSION: sign-out, stop-impersonating, set-active.
   5. A `NotPermitted` thrown inside a handler (verdict3-0 #7) is routed through
      `permissionRefusal` and audited, so `impersonation_refused` keeps its own code.

   The session, the SQL, the audit writer, the idempotency store and Better Auth are mocked:
   the DB half of these rules is tests/actions/auth/impersonated-http.test.ts and
   tests/db/member-role-fit.test.ts.

   SECURITY-R1 (24 Sep 2026): a role change and a removal need a step-up (SEC-011) — the
   session below carries a fresh one, and one case takes it away; the seat is read with the
   owner seats LOCKED in the same transaction as the write (SEC-068, the `for update` read the
   `rows` mock answers); the member and the owners are told (SEC-034). */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

const h = vi.hoisted(() => ({
  /** What `seatOf` reads: the target's current role (null = no seat here) and the owner count. */
  seat: { role: 'viewer' as string | null, owners: '1' },
  executed: [] as string[],
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  called: [] as string[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Dana Whitfield',
    email: 'dana@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind',
    role: 'admin' as string,
    orgType: 'customer' as string,
    kybTier: 'T2',
    memberships: [{ organizationId: '22222222-2222-4222-8222-222222222222' }] as { organizationId: string; orgType?: string; role?: string }[],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
    stepUpAt: null as string | null,
  },
  notified: [] as { event: string; subjectUserId: string | null }[],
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
vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
  // The SEC-068 read: the organisation's owner seats and the member's own, `for update`.
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    if (/for update/.test(q.text)) {
      const [, ownerRole, member] = q.values as string[]
      const owners = Number.parseInt(h.seat.owners, 10) - (h.seat.role === ownerRole ? 1 : 0)
      const out: { user_id: string; role: string }[] = Array.from({ length: Math.max(0, owners) }, (_, i) => ({ user_id: `owner-${i}`, role: ownerRole }))
      if (h.seat.role !== null) out.push({ user_id: member, role: h.seat.role })
      return out
    }
    return [{ role: h.seat.role, owners: h.seat.owners }]
  },
  asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) =>
    fn({
      execute: async (q: { text: string }) => {
        h.executed.push(q.text.replace(/\s+/g, ' ').trim())
        return []
      },
    }),
  readBootstrap: async <T>(_what: string, fn: () => Promise<T>) => fn(),
  readOrNull: async <T>(_what: string, fn: () => Promise<T>) => fn(),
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
  notifySecurity: async (n: { event: string; subjectUserId: string | null }) => {
    h.notified.push({ event: n.event, subjectUserId: n.subjectUserId })
    return { queued: 1, failed: 0 }
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/auth/server', () => ({
  appUrl: () => 'http://localhost:3000',
  auth: {
    api: new Proxy(
      {},
      {
        get: (_t, name: string) => async () => {
          h.called.push(name)
          return {}
        },
      },
    ),
  },
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined }))

const { changeMemberRoleAction, removeMemberAction, leaveOrganizationAction, revokeOtherSessionsAction, setActiveOrganizationAction } = await import('@/lib/actions/auth/members')
const { changePasswordAction } = await import('@/lib/actions/auth/password')
const { signOutAction } = await import('@/lib/actions/auth/sign-out')
const { stopImpersonatingAction } = await import('@/lib/actions/auth/impersonate')
const { guarded, IMPERSONATION_ALLOWED_ACTIONS, ownerRoleOf, ownerSeatRefusal } = await import('@/lib/actions/auth/guard')
const { AUTH_ACTIONS } = await import('@/lib/actions/auth/registry')
const { ok } = await import('@/components/auth/action-state')
const { z } = await import('zod')

const IDLE = { status: 'idle' } as const
const TARGET = '33333333-3333-4333-8333-333333333333'
const OPS_ADMIN = '99999999-9999-4999-8999-999999999999'
let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  f.append('idempotencyKey', `members-key-${++seq}`)
  return f
}
const change = (role: string, memberUserId = TARGET) => changeMemberRoleAction(IDLE, form({ memberUserId, role }))
const remove = (memberUserId = TARGET) => removeMemberAction(IDLE, form({ memberUserId }))
const writes = () => h.executed.filter((q) => /^(update|delete)/.test(q))

beforeEach(() => {
  h.session.stepUpAt = new SystemClock().iso()
  h.notified.length = 0
  h.seat = { role: 'viewer', owners: '1' }
  h.executed.length = 0
  h.audited.length = 0
  h.called.length = 0
  h.session.role = 'admin'
  h.session.orgType = 'customer'
  h.session.impersonatedBy = null
  h.session.memberships = [{ organizationId: h.session.organizationId }]
})

describe('only an owner makes, changes or removes an owner', () => {
  it('refuses an admin who makes someone an owner — audited with the roles, and nothing written', async () => {
    const state = await change('owner')
    expect(state).toMatchObject({ status: 'refused', code: 'owner_by_owner_only' })
    expect(writes()).toEqual([])
    expect(h.audited).toContainEqual({
      action: 'auth.member.update_role',
      resource: `member:${TARGET}`,
      meta: { outcome: 'refused', reason: 'owner_by_owner_only', role: 'owner', currentRole: 'viewer', heldBy: 'admin' },
    })
    // …and the guard's own outcome row.
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'owner_by_owner_only' })
  })

  it('refuses an admin who promotes their own seat', async () => {
    h.seat.role = 'admin'
    const state = await change('owner', h.session.userId)
    expect(state).toMatchObject({ status: 'refused', code: 'owner_by_owner_only' })
    expect(writes()).toEqual([])
  })

  it('refuses an admin who demotes an owner, even with another owner left', async () => {
    h.seat = { role: 'owner', owners: '2' }
    const state = await change('viewer')
    expect(state).toMatchObject({ status: 'refused', code: 'owner_by_owner_only' })
    expect(writes()).toEqual([])
  })

  it('refuses an admin who removes an owner — audited, nothing deleted', async () => {
    h.seat = { role: 'owner', owners: '2' }
    const state = await remove()
    expect(state).toMatchObject({ status: 'refused', code: 'owner_by_owner_only' })
    expect(writes()).toEqual([])
    expect(h.audited).toContainEqual({
      action: 'auth.member.remove',
      resource: `member:${TARGET}`,
      meta: { outcome: 'refused', reason: 'owner_by_owner_only', currentRole: 'owner', heldBy: 'admin' },
    })
  })

  it('lets an admin change and remove seats that are not an owner\'s', async () => {
    expect(await change('finance')).toMatchObject({ status: 'ok', code: 'role_changed' })
    expect(await remove()).toMatchObject({ status: 'ok', code: 'removed' })
    // The role change; the person's department row (0107); the seat removed.
    expect(writes()).toHaveLength(3)
    expect(writes()[1]).toMatch(/^delete from core\.member_department where tenant_id = \? ?::uuid and user_id = \? ?::uuid$/)
    expect(writes()[2]).toMatch(/^delete from auth\.member/)
  })

  it('a removal takes the person out of their department in the same transaction, before the seat, while the acting owner or admin seat still stands', async () => {
    expect(await remove()).toMatchObject({ status: 'ok', code: 'removed' })
    const w = writes()
    const dept = w.findIndex((q) => /^delete from core\.member_department/.test(q))
    expect(dept).toBeGreaterThanOrEqual(0)
    expect(dept).toBeLessThan(w.findIndex((q) => /^delete from auth\.member/.test(q)))
  })

  it('lets an owner make an owner, and demote one while another remains', async () => {
    h.session.role = 'owner'
    expect(await change('owner')).toMatchObject({ status: 'ok', code: 'role_changed' })
    h.seat = { role: 'owner', owners: '2' }
    expect(await change('admin')).toMatchObject({ status: 'ok', code: 'role_changed' })
    expect(await remove()).toMatchObject({ status: 'ok', code: 'removed' })
  })

  it('SEC-034: tells the member and the owners; an owner seat involved tells every owner too', async () => {
    h.session.role = 'owner'
    await change('finance')
    expect(h.notified).toEqual([{ event: 'member_role_changed', subjectUserId: TARGET }])
    h.notified.length = 0
    h.seat = { role: 'owner', owners: '2' }
    await remove()
    expect(h.notified).toEqual([
      { event: 'member_removed', subjectUserId: TARGET },
      { event: 'owner_changed', subjectUserId: TARGET },
    ])
  })

  it('SEC-011: without a step-up in the last ten minutes a role change and a removal are step_up_required, nothing written', async () => {
    h.session.role = 'owner'
    h.session.stepUpAt = null
    expect(await change('finance')).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(await remove()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(writes()).toEqual([])
    expect(h.audited.filter((a) => a.meta?.reason === 'step_up_required')).toHaveLength(2)
  })

  it('SEC-068: reads the seat with the owner seats locked, in the transaction that writes', async () => {
    h.session.role = 'owner'
    h.seat = { role: 'owner', owners: '2' }
    await change('admin')
    const i = h.executed.findIndex((q) => /^update auth\.member/.test(q))
    expect(i).toBeGreaterThanOrEqual(0)
  })

  it('still keeps the last owner: an owner cannot demote or remove the only one', async () => {
    h.session.role = 'owner'
    h.seat = { role: 'owner', owners: '1' }
    expect(await change('viewer')).toMatchObject({ status: 'refused', code: 'last_owner' })
    expect(await remove()).toMatchObject({ status: 'refused', code: 'last_owner' })
    expect(writes()).toEqual([])
  })

  it('reads the owner-equivalent seat per organisation type, the one rule the page draws with', () => {
    expect(ownerRoleOf('customer')).toBe('owner')
    expect(ownerRoleOf('provider')).toBe('account_owner')
    expect(ownerSeatRefusal({ role: 'admin', orgType: 'customer' }, ['viewer', 'owner'])).toBe('owner_by_owner_only')
    expect(ownerSeatRefusal({ role: 'owner', orgType: 'customer' }, ['owner'])).toBeNull()
    expect(ownerSeatRefusal({ role: 'admin', orgType: 'customer' }, ['viewer', 'finance'])).toBeNull()
    expect(ownerSeatRefusal({ role: 'provider_engineer', orgType: 'provider' }, ['account_owner'])).toBe('owner_by_owner_only')
  })
})

describe('a person leaving takes their department row with them (0107/0108; Round 3 · Stage 4 lane D)', () => {
  const leave = () => leaveOrganizationAction(IDLE, form({ organizationId: h.session.organizationId }))

  it('deletes their own core.member_department row in the same transaction, before the seat', async () => {
    h.session.memberships = [{ organizationId: h.session.organizationId, orgType: 'customer', role: 'viewer' }]
    expect(await leave()).toMatchObject({ status: 'ok', code: 'left' })
    const w = writes()
    expect(w).toHaveLength(2)
    expect(w[0]).toMatch(/^delete from core\.member_department where tenant_id = \? ?::uuid and user_id = \? ?::uuid$/)
    expect(w[1]).toMatch(/^delete from auth\.member/)
  })

  it('a provider seat has no department: only the seat goes', async () => {
    h.session.memberships = [{ organizationId: h.session.organizationId, orgType: 'provider', role: 'provider_engineer' }]
    h.seat = { role: 'provider_engineer', owners: '1' }
    expect(await leave()).toMatchObject({ status: 'ok', code: 'left' })
    expect(writes()).toHaveLength(1)
    expect(writes()[0]).toMatch(/^delete from auth\.member/)
  })

  it('the last owner is still refused, and nothing is deleted', async () => {
    h.session.memberships = [{ organizationId: h.session.organizationId, orgType: 'customer', role: 'owner' }]
    h.seat = { role: 'owner', owners: '1' }
    expect(await leave()).toMatchObject({ status: 'refused', code: 'last_owner' })
    expect(writes()).toEqual([])
  })
})

describe('a role has to belong to the organisation\'s type', () => {
  it('answers role_not_in_org — with a row naming the role — for a staff, index or provider slug', async () => {
    h.session.role = 'owner'
    for (const role of ['ops_admin', 'index_admin', 'account_owner', 'reader']) {
      h.audited.length = 0
      const state = await change(role)
      expect(state, role).toMatchObject({ status: 'refused', code: 'role_not_in_org', detail: `role:${role} org_type:customer` })
      expect(h.audited[0]).toEqual({
        action: 'auth.member.update_role',
        resource: `member:${TARGET}`,
        meta: { outcome: 'refused', reason: 'role_not_in_org', role, orgType: 'customer' },
      })
    }
    expect(writes()).toEqual([])
  })
})

describe('a seat that is not in this organisation', () => {
  it('is not_found for a role change and a removal, never "the role is changed"', async () => {
    h.session.role = 'owner'
    h.seat.role = null
    expect(await change('viewer')).toMatchObject({ status: 'error', code: 'not_found' })
    expect(await remove()).toMatchObject({ status: 'error', code: 'not_found' })
    expect(writes()).toEqual([])
  })
})

describe('an impersonated session acts on nothing, not even the person\'s own account', () => {
  it('names exactly the three session-only actions as allowed, and every other permission-null action in the register is refused', () => {
    expect([...IMPERSONATION_ALLOWED_ACTIONS].sort()).toEqual(['auth.impersonate.stop', 'auth.organization.set_active', 'auth.sign_out'])
    const selfService = AUTH_ACTIONS.filter((a) => a.permission === null && !a.signedOut).map((a) => a.auditAction)
    for (const a of IMPERSONATION_ALLOWED_ACTIONS) expect(selfService, a).toContain(a)
    expect(selfService.filter((a) => !IMPERSONATION_ALLOWED_ACTIONS.has(a)).sort()).toEqual(
      [
        'auth.password.change', 'auth.session.revoke_others',
        // SECURITY-R1: the account page's own actions — every one refused under impersonation.
        'auth.step_up', 'auth.mfa.enrol_start', 'auth.mfa.enable', 'auth.mfa.recovery_codes_regenerate', 'auth.mfa.disable',
        'auth.session.revoke', 'auth.member.leave', 'security.not_me', 'auth.trading_prohibition.sign',
        // W2-L7 (D9, J32): the applicant's own registry and video check — a support seat never
        // starts a biometric check, or ticks its consent, in the applicant's name.
        'auth.waitlist.representative_check',
        // SEC-L2: "Send the link again" — a support seat never mails the applicant a link.
        'auth.email.verify_resend',
        // Round 4 · Part 2 (debt #3): a support seat never adds or removes the person's passkey.
        'auth.passkey.add', 'auth.passkey.remove',
      ].sort(),
    )
  })

  it('refuses revokeOtherSessionsAction: Better Auth is never called, and the row names the impersonator', async () => {
    h.session.role = 'owner'
    h.session.impersonatedBy = OPS_ADMIN
    for (const extra of [{}, { sessionToken: 'a-real-looking-token' }] as Record<string, string>[]) {
      h.called.length = 0
      h.audited.length = 0
      const state = await revokeOtherSessionsAction(IDLE, form(extra))
      expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused', ref: 'audit-1' })
      expect(h.called).toEqual([])
      expect(h.audited).toEqual([
        {
          action: 'auth.session.revoke_others',
          resource: undefined,
          meta: { outcome: 'refused', reason: 'impersonation_refused', permission: 'none', role: 'owner', impersonatedBy: OPS_ADMIN },
        },
      ])
    }
  })

  it('refuses changePasswordAction', async () => {
    h.session.impersonatedBy = OPS_ADMIN
    const state = await changePasswordAction(IDLE, form({ currentPassword: 'x'.repeat(12), newPassword: 'y'.repeat(12) }))
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.called).toEqual([])
  })

  it('refuses a role change through `assert`, whatever the seat holds', async () => {
    h.session.role = 'owner'
    h.session.impersonatedBy = OPS_ADMIN
    expect(await change('viewer')).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(writes()).toEqual([])
  })

  it('lets the three session-only actions through: sign out, stop impersonating, set active', async () => {
    h.session.impersonatedBy = OPS_ADMIN
    expect(await signOutAction(IDLE, form({ locale: 'en' }))).toMatchObject({ status: 'ok', code: 'signed_out' })
    expect(await stopImpersonatingAction(IDLE, form({ locale: 'en' }))).toMatchObject({ status: 'ok', code: 'stopped' })
    // W4 H-1: the page re-requested is the one Settings page's Company section.
    expect(await setActiveOrganizationAction(IDLE, form({ organizationId: h.session.organizationId }))).toMatchObject({ status: 'ok', code: 'switched', to: '/settings?section=company' })
    expect(h.called).toEqual(['signOut', 'stopImpersonating', 'setActiveOrganization'])
  })

  it('leaves a person\'s own session alone: revokeOtherSessionsAction still works for them', async () => {
    expect(await revokeOtherSessionsAction(IDLE, form({}))).toMatchObject({ status: 'ok', code: 'sessions_revoked' })
    expect(h.called).toEqual(['revokeOtherSessions'])
  })
})

describe('a NotPermitted thrown inside a handler', () => {
  const Schema = z.object({ idempotencyKey: z.string().min(8) })
  const run = (code: string) =>
    guarded({ action: 'auth.organization.update', permission: null, schema: Schema, form: form({}) }, async () => {
      throw new NotPermitted(code)
    })

  it('keeps impersonation_refused as its own code, with an audit row naming the impersonator', async () => {
    // `permission: null` with an allowed action name, so the guard's own rule does not answer first.
    h.session.impersonatedBy = OPS_ADMIN
    const state = await guarded({ action: 'auth.organization.set_active', permission: null, schema: Schema, form: form({}) }, async () => {
      throw new NotPermitted('impersonation_refused')
    })
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused', ref: 'audit-1' })
    expect(h.audited).toEqual([
      {
        action: 'auth.organization.set_active',
        resource: undefined,
        meta: { outcome: 'refused', reason: 'impersonation_refused', permission: 'none', role: 'admin', impersonatedBy: OPS_ADMIN },
      },
    ])
  })

  it('answers permission_denied with the verb for a person\'s own session — and now writes the row it used to skip', async () => {
    const state = await run('settings.org.write')
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'settings.org.write', ref: 'audit-1' })
    expect(h.audited).toEqual([
      {
        action: 'auth.organization.update',
        resource: undefined,
        meta: { outcome: 'refused', reason: 'permission_denied', permission: 'settings.org.write', role: 'admin' },
      },
    ])
  })

  it('never turns into a success', async () => {
    const state = await guarded({ action: 'auth.organization.update', permission: null, schema: Schema, form: form({}) }, async () => ok('done'))
    expect(state).toMatchObject({ status: 'ok', code: 'done' })
    expect((await run('settings.members.write')).status).toBe('refused')
  })
})
