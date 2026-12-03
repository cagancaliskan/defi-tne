/* Suspension stops something (SECURITY-R1 SEC-001) — /admin/users and /admin/orgs, end to end
   through the real Better Auth on a clone of the migrated template.

     · suspending a person writes `banned`, deletes every session they hold — their own and any
       they hold as an impersonating operator — and the next session read answers null; a new
       sign-in is refused; the person is told; restoring clears `banned`;
     · an administrator never suspends themselves (`cannot_suspend_self`);
     · both need a step-up in the last ten minutes (SEC-011), and the row names the person and
       `{from, to}` (SEC-033);
     · suspending an organisation refuses the staff organisation and the actor's own
       (`cannot_suspend_staff_org`), and ends the sessions of the members whose every seat is in
       it — a member with a seat elsewhere keeps theirs. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../../helpers/db'
import { addMember, makeTenant, singletonTenant } from '../../helpers/factories'
import { form, harness, jar, pointAtClone } from '../auth/ba-harness'

const h = vi.hoisted(() => ({ cookie: '' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ ...(h.cookie ? { cookie: h.cookie } : {}), 'x-forwarded-for': '198.51.100.60' }),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))

const db = testDatabase('sec_l1_admin_users')
const IDLE = { status: 'idle' } as const
const PW = 'admin-users-password-001'

type Mods = {
  server: typeof import('@/lib/auth/server')
  users: typeof import('@/lib/actions/admin/users')
  orgs: typeof import('@/lib/actions/admin/orgs')
  session: typeof import('@/lib/auth/session')
  client: typeof import('@/lib/db/client')
}
let m: Mods
let H: ReturnType<typeof harness>
let staffOrg: string
let customer: string
let opsAdmin: string
let opsCookie = ''

async function stepUp(cookie: string): Promise<void> {
  const row = await H.sessionRowOf(cookie)
  await db.migrator`UPDATE auth.session SET step_up_at = now() WHERE id = ${row!.id}`
}

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    server: await import('@/lib/auth/server'),
    users: await import('@/lib/actions/admin/users'),
    orgs: await import('@/lib/actions/admin/orgs'),
    session: await import('@/lib/auth/session'),
    client: await import('@/lib/db/client'),
  }
  H = harness(db, m.server, 'admin-users.example')
  staffOrg = (await singletonTenant(db, 'te_staff')).id
  customer = (await makeTenant(db, { name: 'Suspendable Ltd', kybTier: 'T2' })).id
  opsAdmin = await H.person('Ops Admin', staffOrg, 'ops_admin', PW)
  await db.migrator`UPDATE auth."user" SET role = 'ops_admin' WHERE id = ${opsAdmin}`
  await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${opsAdmin}, ${staffOrg}, ops.now())`
  opsCookie = (await H.signIn(opsAdmin, PW)).cookie
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('suspending a person (setUserStatusAction)', () => {
  it('needs a step-up', async () => {
    const target = await H.person('Needs Step Up', customer, 'viewer', PW)
    h.cookie = opsCookie
    await db.migrator`UPDATE auth.session SET step_up_at = NULL WHERE user_id = ${opsAdmin}`
    expect(await m.users.setUserStatusAction(IDLE, form({ userId: target, status: 'suspended' }))).toMatchObject({ status: 'refused', code: 'step_up_required' })
    const [u] = await db.migrator<{ status: string }[]>`SELECT status FROM auth."user" WHERE id = ${target}`
    expect(u.status).toBe('active')
  })

  it('bans, ends every session (own and impersonated), refuses a new one, and tells the person; restoring clears the ban', async () => {
    const target = await H.person('Phished Officer', customer, 'signing_officer', PW)
    const targetCookie = (await H.signIn(target, PW)).cookie
    // A second operator whose impersonation session must also end when THEY are suspended.
    const operator = await H.person('Second Operator', staffOrg, 'ops_admin', PW)
    await db.migrator`UPDATE auth."user" SET role = 'ops_admin' WHERE id = ${operator}`
    const opCookie = (await H.signIn(operator, PW)).cookie
    const started = (await H.api.impersonateUser({ body: { userId: target }, headers: new Headers({ cookie: opCookie }), returnHeaders: true })) as { headers: Headers }
    expect(jar(started.headers)).toMatch(/session_token=/)

    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.users.setUserStatusAction(IDLE, form({ userId: target, status: 'suspended' }))).toMatchObject({ status: 'ok', code: 'suspended' })
    const [u] = await db.migrator<{ status: string; banned: boolean }[]>`SELECT status, banned FROM auth."user" WHERE id = ${target}`
    expect(u).toEqual({ status: 'suspended', banned: true })
    expect(await db.migrator`SELECT 1 FROM auth.session WHERE user_id = ${target}`).toHaveLength(0)
    // A cookie minted before the suspension reads as nobody.
    h.cookie = targetCookie
    expect(await m.session.getSession()).toBeNull()
    // Signing in again is refused.
    expect((await H.signIn(target, PW)).status).not.toBe(200)
    // The row names the person and the change; the person is told.
    const [row] = await db.migrator<{ resource_id: string; detail: Record<string, unknown> }[]>`
      SELECT resource_id, detail FROM ops.audit_event WHERE action = 'admin.users.set_status' AND resource_id = ${target} AND detail ? 'to'`
    expect(row.detail).toMatchObject({ from: 'active', to: 'suspended', sessionsEnded: true })
    expect(await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'security.account_suspended' AND to_address = ${await H.emailOf(target)}`).toHaveLength(1)

    // Suspending the OPERATOR ends the impersonation session they hold on the target's account.
    const again = (await H.api.impersonateUser({ body: { userId: await H.person('Another Customer', customer, 'viewer', PW) }, headers: new Headers({ cookie: opCookie }), returnHeaders: true })) as { headers: Headers }
    expect(jar(again.headers)).toMatch(/session_token=/)
    expect((await db.migrator`SELECT 1 FROM auth.session WHERE impersonated_by = ${operator}`).length).toBeGreaterThan(0)
    h.cookie = opsCookie
    expect(await m.users.setUserStatusAction(IDLE, form({ userId: operator, status: 'suspended' }))).toMatchObject({ status: 'ok' })
    expect(await db.migrator`SELECT 1 FROM auth.session WHERE impersonated_by = ${operator} OR user_id = ${operator}`).toHaveLength(0)

    // Restoring clears the ban; the person signs in again.
    expect(await m.users.setUserStatusAction(IDLE, form({ userId: target, status: 'active' }))).toMatchObject({ status: 'ok', code: 'active' })
    const [back] = await db.migrator<{ status: string; banned: boolean }[]>`SELECT status, banned FROM auth."user" WHERE id = ${target}`
    expect(back).toEqual({ status: 'active', banned: false })
    expect((await H.signIn(target, PW)).status).toBe(200)
  })

  it('never suspends the administrator’s own account', async () => {
    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.users.setUserStatusAction(IDLE, form({ userId: opsAdmin, status: 'suspended' }))).toMatchObject({ status: 'refused', code: 'cannot_suspend_self' })
    const [u] = await db.migrator<{ status: string }[]>`SELECT status FROM auth."user" WHERE id = ${opsAdmin}`
    expect(u.status).toBe('active')
  })
})

describe('suspending an organisation (suspendOrgAction)', () => {
  it('refuses the staff organisation', async () => {
    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.orgs.suspendOrgAction(IDLE, form({ orgId: staffOrg, reason: 'test' }))).toMatchObject({ status: 'refused', code: 'cannot_suspend_staff_org' })
    const [t] = await db.migrator<{ at: string | null }[]>`SELECT admin_suspended_at::text AS at FROM core.tenant WHERE id = ${staffOrg}`
    expect(t.at).toBeNull()
  })

  it('ends the sessions of members whose every seat is in it; a member with a seat elsewhere keeps theirs', async () => {
    const org = (await makeTenant(db, { name: 'Fraud Suspected Ltd' })).id
    const other = (await makeTenant(db, { name: 'Elsewhere Ltd' })).id
    const onlyHere = await H.person('Only Here', org, 'owner', PW)
    const twoSeats = await H.person('Two Seats', org, 'viewer', PW)
    await addMember(db, other, twoSeats, 'viewer')
    const c1 = (await H.signIn(onlyHere, PW)).cookie
    const c2 = (await H.signIn(twoSeats, PW)).cookie

    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.orgs.suspendOrgAction(IDLE, form({ orgId: org, reason: 'fraud review' }))).toMatchObject({ status: 'ok', code: 'suspended' })
    expect(await db.migrator`SELECT 1 FROM auth.session WHERE user_id = ${onlyHere}`).toHaveLength(0)
    h.cookie = c1
    expect(await m.session.getSession()).toBeNull()
    h.cookie = c2
    const s = await m.session.getSession()
    expect(s?.userId).toBe(twoSeats)
    expect(s?.memberships.map((x) => x.organizationId)).toEqual([other])
  })

  it('needs a step-up to restore', async () => {
    const org = (await makeTenant(db, { name: 'Restorable Ltd' })).id
    h.cookie = opsCookie
    await stepUp(opsCookie)
    expect(await m.orgs.suspendOrgAction(IDLE, form({ orgId: org, reason: 'review' }))).toMatchObject({ status: 'ok' })
    await db.migrator`UPDATE auth.session SET step_up_at = NULL WHERE user_id = ${opsAdmin}`
    expect(await m.orgs.restoreOrgAction(IDLE, form({ orgId: org }))).toMatchObject({ status: 'refused', code: 'step_up_required' })
    await stepUp(opsCookie)
    expect(await m.orgs.restoreOrgAction(IDLE, form({ orgId: org }))).toMatchObject({ status: 'ok', code: 'restored' })
  })
})
