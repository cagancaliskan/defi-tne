/* Recovery, lockout, invitations, short staff sessions and GOV4 — end to end through the real
   Better Auth on a clone of the migrated template (SECURITY-R1 SEC-002, SEC-003, SEC-012,
   SEC-015, SEC-033, SEC-035, SEC-066).

     · forgot → reset: every request queues its OWN mail (keyed on the token's hash, not the
       constant callback URL), the link is the app's own `/<locale>/reset/<token>` page, the
       reset ends every session of the account and marks the address verified; forgot is
       throttled silently;
     · the lockout: four wrong for X, one right for Y, two more for X → X is locked (a success no
       longer clears the address's bucket); ten successes in a row never lock; a locked real and
       a locked unknown address answer alike; a success is recorded on the platform chain and on
       the person's organisation chain, naming them;
     · an invitation to a brand-new address is accepted on the FIRST submit, verifies the address
       and activates only a waitlisted account; a suspended account is refused;
     · a staff session ends 12 hours after it began and after 30 idle minutes; a customer's does
       not;
     · a staff seat without a fresh trading prohibition is held, and signing it lifts the hold. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../../helpers/db'
import { makeTenant, singletonTenant } from '../../helpers/factories'
import { form, harness, pointAtClone } from './ba-harness'

const h = vi.hoisted(() => ({ cookie: '', ip: '198.51.100.10' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ ...(h.cookie ? { cookie: h.cookie } : {}), 'x-forwarded-for': h.ip, 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Firefox/130.0' }),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))

const db = testDatabase('sec_l1_account_lifecycle')
const IDLE = { status: 'idle' } as const
const PW = 'lifecycle-password-00001'

type Mods = {
  server: typeof import('@/lib/auth/server')
  password: typeof import('@/lib/actions/auth/password')
  signIn: typeof import('@/lib/actions/auth/sign-in')
  invitation: typeof import('@/lib/actions/auth/invitation')
  prohibition: typeof import('@/lib/actions/auth/trading-prohibition')
  session: typeof import('@/lib/auth/session')
  client: typeof import('@/lib/db/client')
}
let m: Mods
let H: ReturnType<typeof harness>
let customer: string
let staffOrg: string

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    server: await import('@/lib/auth/server'),
    password: await import('@/lib/actions/auth/password'),
    signIn: await import('@/lib/actions/auth/sign-in'),
    invitation: await import('@/lib/actions/auth/invitation'),
    prohibition: await import('@/lib/actions/auth/trading-prohibition'),
    session: await import('@/lib/auth/session'),
    client: await import('@/lib/db/client'),
  }
  H = harness(db, m.server, 'lifecycle.example')
  customer = (await makeTenant(db, { name: 'Lifecycle Holdings', kybTier: 'T2' })).id
  staffOrg = (await singletonTenant(db, 'te_staff')).id
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

async function sessionAlive(cookie: string): Promise<boolean> {
  const r = await H.http('/api/auth/get-session', { method: 'GET', cookie })
  return r.status === 200 && r.body !== null && typeof r.body === 'object' && 'user' in (r.body as object)
}

describe('forgot → reset (SEC-002, SEC-003)', () => {
  it('queues one mail per request, each to the app’s own reset page; the reset ends every session and verifies the address', async () => {
    h.ip = '198.51.100.11'
    const user = await H.person('Resetting Owner', customer, 'owner', PW)
    const email = await H.emailOf(user)
    const oldCookie = (await H.signIn(user, PW)).cookie
    expect(await sessionAlive(oldCookie)).toBe(true)

    h.cookie = ''
    expect(await m.password.requestPasswordResetAction(IDLE, form({ email, locale: 'en' }))).toMatchObject({ status: 'ok', code: 'reset_sent' })
    expect(await m.password.requestPasswordResetAction(IDLE, form({ email, locale: 'en' }))).toMatchObject({ status: 'ok', code: 'reset_sent' })
    const mails = await db.migrator<{ id: string; body: string }[]>`SELECT id::text, body FROM ops.outbox_message WHERE template = 'password.reset' AND to_address = ${email}`
    expect(mails).toHaveLength(2)
    for (const mail of mails) {
      expect(mail.body).toMatch(/\/en\/reset\//)
      expect(mail.body).not.toMatch(/\/api\/auth\//)
      expect(mail.body).not.toMatch(/%3A%2F%2F|callbackURL/)
    }

    const [token] = await db.migrator<{ identifier: string }[]>`
      SELECT identifier FROM auth.verification WHERE identifier LIKE 'reset-password:%' AND value = ${user} ORDER BY created_at DESC LIMIT 1`
    const raw = token.identifier.slice('reset-password:'.length)
    expect(await m.password.resetPasswordAction(IDLE, form({ token: raw, password: 'brand-new-password-0001' }))).toMatchObject({ status: 'ok', code: 'password_set' })

    expect(await sessionAlive(oldCookie), 'the session from before the reset is gone').toBe(false)
    expect(await db.migrator`SELECT 1 FROM auth.session WHERE user_id = ${user}`).toHaveLength(0)
    const [u] = await db.migrator<{ v: boolean }[]>`SELECT email_verified AS v FROM auth."user" WHERE id = ${user}`
    expect(u.v).toBe(true)
    const rows = await db.migrator<{ tenant_id: string | null }[]>`SELECT tenant_id::text FROM ops.audit_event WHERE action = 'auth.password.reset' AND actor_user_id = ${user}`
    expect(rows.map((r) => r.tenant_id).sort()).toEqual([customer, null].sort())
    expect((await H.signIn(user, 'brand-new-password-0001')).status).toBe(200)
  })

  it('throttles forgot silently: past three an hour for one address, nothing more is queued and the answer does not change', async () => {
    h.ip = '198.51.100.12'
    const user = await H.person('Throttled Owner', customer, 'viewer', PW)
    const email = await H.emailOf(user)
    h.cookie = ''
    for (let i = 0; i < 5; i += 1) {
      expect(await m.password.requestPasswordResetAction(IDLE, form({ email, locale: 'en' }))).toMatchObject({ status: 'ok', code: 'reset_sent' })
    }
    const mails = await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'password.reset' AND to_address = ${email}`
    expect(mails).toHaveLength(3)
  })
})

describe('the sign-in lockout (SEC-012)', () => {
  const attempt = async (email: string, password: string) => {
    h.cookie = ''
    const s = await m.signIn.signInAction(IDLE, form({ email, password }))
    return s.status === 'ok' ? 'ok' : s.status === 'error' ? s.code : s.status
  }

  it('four wrong for X, one right for Y, two more for X → X is locked', async () => {
    h.ip = '198.51.100.20'
    const x = await H.person('Target X', customer, 'viewer', PW)
    const y = await H.person('Attacker Y', customer, 'viewer', PW)
    const ex = await H.emailOf(x)
    const ey = await H.emailOf(y)
    const out: string[] = []
    for (let i = 0; i < 4; i += 1) out.push(await attempt(ex, `guess-${i}`))
    out.push(await attempt(ey, PW))
    out.push(await attempt(ex, 'guess-4'))
    out.push(await attempt(ex, 'guess-5'))
    expect(out).toEqual(['sign_in_failed', 'sign_in_failed', 'sign_in_failed', 'sign_in_failed', 'ok', 'sign_in_failed', 'sign_in_locked'])
    // Locked means locked: the right password too.
    expect(await attempt(ex, PW)).toBe('sign_in_locked')
  }, 30_000) // many real sign-ins, each hashing a password: past the 5 s default on a two-core CI runner

  it('ten successes in a row never lock', async () => {
    h.ip = '198.51.100.21'
    const y = await H.person('Frequent Y', customer, 'viewer', PW)
    const ey = await H.emailOf(y)
    for (let i = 0; i < 10; i += 1) expect(await attempt(ey, PW), `sign-in ${i}`).toBe('ok')
  }, 30_000) // many real sign-ins, each hashing a password: past the 5 s default on a two-core CI runner

  it('a locked real address and a locked unknown address answer alike', async () => {
    h.ip = '198.51.100.22'
    const real = await H.emailOf(await H.person('Locked Real', customer, 'viewer', PW))
    const unknown = `nobody.${Math.random().toString(36).slice(2, 7)}@lifecycle.example`
    for (let i = 0; i < 5; i += 1) {
      await attempt(real, `wrong-${i}`)
      await attempt(unknown, `wrong-${i}`)
    }
    h.cookie = ''
    const a = await m.signIn.signInAction(IDLE, form({ email: real, password: 'wrong-x' }))
    const b = await m.signIn.signInAction(IDLE, form({ email: unknown, password: 'wrong-x' }))
    const shape = (s: typeof a) => ({ status: s.status, code: s.status === 'error' ? s.code : null })
    expect(shape(a)).toEqual({ status: 'error', code: 'sign_in_locked' })
    expect(shape(b)).toEqual(shape(a))
  }, 30_000) // many real sign-ins, each hashing a password: past the 5 s default on a two-core CI runner

  it('a success names the person on the platform chain and on their organisation’s chain (SEC-033)', async () => {
    h.ip = '198.51.100.23'
    const who = await H.person('Recorded', customer, 'finance', PW)
    expect(await attempt(await H.emailOf(who), PW)).toBe('ok')
    const rows = await db.migrator<{ tenant_id: string | null; detail: Record<string, unknown>; ip: string | null }[]>`
      SELECT tenant_id::text, detail, host(ip) AS ip FROM ops.audit_event WHERE action = 'auth.sign_in' AND actor_user_id = ${who}`
    expect(rows.map((r) => r.tenant_id).sort()).toEqual([customer, null].sort())
    expect(rows.every((r) => r.detail.outcome === 'ok')).toBe(true)
    // SEC-037: the chain keeps the network, not the machine.
    expect(rows.every((r) => r.ip === '198.51.100.0')).toBe(true)
    // SEC-034: a device this account had not used in 30 days is told about.
    const mails = await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'security.new_sign_in' AND to_address = ${await H.emailOf(who)}`
    expect(mails).toHaveLength(1)
    expect(await attempt(await H.emailOf(who), PW)).toBe('ok')
    expect(await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'security.new_sign_in' AND to_address = ${await H.emailOf(who)}`).toHaveLength(1)
  })
})

describe('invitations (SEC-002, SEC-066, SEC-001)', () => {
  it('a brand-new invitee is seated on the FIRST submit, verified, active, and the organisation hears of it', async () => {
    h.ip = '198.51.100.30'
    const owner = await H.person('Inviting Owner', customer, 'owner', PW)
    h.cookie = (await H.signIn(owner, PW)).cookie
    const row = await H.sessionRowOf(h.cookie)
    await db.migrator`UPDATE auth.session SET step_up_at = now() WHERE id = ${row!.id}`
    const address = `newcomer.${Math.random().toString(36).slice(2, 7)}@lifecycle.example`
    expect(await m.invitation.inviteMemberAction(IDLE, form({ email: address, role: 'viewer' }))).toMatchObject({ status: 'ok', code: 'invited' })
    const [inv] = await db.migrator<{ id: string }[]>`SELECT id::text FROM auth.invitation WHERE email = ${address}`

    h.cookie = ''
    // The fix round (SEC-002 residual): the bare id is on the inviter's own members list, so it
    // makes no account. Nothing is created for the address, and nothing is verified. Since
    // SEC2-031 it is also no oracle: signed out, it answers "sign in to accept" whatever exists —
    // never "no account yet" (`invitation_link_required`).
    const bare = await m.invitation.acceptInvitationAction(IDLE, form({ invitationId: inv.id, name: 'Not The Invitee', password: 'inviter-chosen-password-01', locale: 'en' }))
    expect(bare).toMatchObject({ status: 'error', code: 'sign_in_to_accept' })
    expect(await db.migrator`SELECT 1 FROM auth."user" WHERE email = ${address}`).toHaveLength(0)
    // A proof for ANOTHER invitation is a miss, not a pass.
    const { invitationLinkToken } = await import('@/lib/auth/invitation-link')
    const foreign = invitationLinkToken('00000000-0000-4000-8000-00000000abcd').split('.')[1]
    expect(await m.invitation.acceptInvitationAction(IDLE, form({ invitationId: `${inv.id}.${foreign}`, name: 'Not The Invitee', password: 'inviter-chosen-password-01', locale: 'en' })))
      .toMatchObject({ status: 'refused', code: 'invitation_expired' })
    expect(await db.migrator`SELECT 1 FROM auth."user" WHERE email = ${address}`).toHaveLength(0)

    // The mailed link carries `<id>.<proof>`; that one seats the newcomer on the first submit.
    const state = await m.invitation.acceptInvitationAction(IDLE, form({ invitationId: invitationLinkToken(inv.id), name: 'New Comer', password: 'newcomer-password-0001', locale: 'en' }))
    expect(state).toMatchObject({ status: 'ok', code: 'accepted' })
    const [u] = await db.migrator<{ id: string; status: string; v: boolean }[]>`SELECT id::text, status, email_verified AS v FROM auth."user" WHERE email = ${address}`
    expect(u).toMatchObject({ status: 'active', v: true })
    expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${u.id} AND organization_id = ${customer}`).toHaveLength(1)
    const joined = await db.migrator`SELECT 1 FROM ops.audit_event WHERE action = 'auth.member.joined' AND tenant_id = ${customer} AND actor_user_id = ${u.id}`
    expect(joined).toHaveLength(1)
    const ownerMail = await H.emailOf(owner)
    expect(await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'security.member_invited' AND to_address = ${ownerMail}`).toHaveLength(1)
    expect(await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'security.member_joined' AND to_address = ${ownerMail}`).toHaveLength(1)
  })

  it('a suspended account is refused — an invitation never lifts a suspension', async () => {
    h.ip = '198.51.100.31'
    const owner = await H.person('Second Owner', customer, 'owner', PW)
    const suspended = await H.person('Suspended Person', null, 'viewer', PW, { status: 'suspended' })
    const ownerCookie = (await H.signIn(owner, PW)).cookie
    const api = H.api
    const created = (await api.createInvitation({ body: { email: await H.emailOf(suspended), role: 'viewer', organizationId: customer }, headers: new Headers({ cookie: ownerCookie }) })) as { id: string }
    h.cookie = ''
    // SEC2-031: the bare id (on the inviter's members list) says nothing about the invitee — not
    // "suspended", only "sign in to accept". The mailed link reaches the invitee's own mailbox and
    // keeps its answer: the suspension stands.
    expect(await m.invitation.acceptInvitationAction(IDLE, form({ invitationId: created.id }))).toMatchObject({ status: 'error', code: 'sign_in_to_accept' })
    const { invitationLinkToken } = await import('@/lib/auth/invitation-link')
    expect(await m.invitation.acceptInvitationAction(IDLE, form({ invitationId: invitationLinkToken(created.id) }))).toMatchObject({ status: 'refused', code: 'account_suspended' })
    const [u] = await db.migrator<{ status: string }[]>`SELECT status FROM auth."user" WHERE id = ${suspended}`
    expect(u.status).toBe('suspended')
    expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${suspended} AND organization_id = ${customer}`).toHaveLength(0)
  })
})

describe('staff sessions end (SEC-035) — customer sessions do not', () => {
  it('12 hours after it began, and after 30 idle minutes; the row is deleted and recorded', async () => {
    h.ip = '198.51.100.40'
    const desk = await H.person('Desk Person', staffOrg, 'desk', PW)
    await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${desk}, ${staffOrg}, ops.now())`

    h.cookie = (await H.signIn(desk, PW)).cookie
    expect((await m.session.getSession())?.userId).toBe(desk)
    const row = await H.sessionRowOf(h.cookie)
    await db.migrator`UPDATE auth.session SET created_at = now() - interval '13 hours', last_active_at = now() WHERE id = ${row!.id}`
    expect(await m.session.getSession()).toBeNull()
    expect(await db.migrator`SELECT 1 FROM auth.session WHERE id = ${row!.id}`).toHaveLength(0)

    h.cookie = (await H.signIn(desk, PW)).cookie
    const idle = await H.sessionRowOf(h.cookie)
    await db.migrator`UPDATE auth.session SET last_active_at = now() - interval '31 minutes' WHERE id = ${idle!.id}`
    expect(await m.session.getSession()).toBeNull()
    const timeouts = await db.migrator<{ detail: Record<string, unknown> }[]>`SELECT detail FROM ops.audit_event WHERE action = 'auth.session.timeout' AND actor_user_id = ${desk}`
    expect(timeouts.map((t) => t.detail.reason).sort()).toEqual(['absolute', 'idle'])
  })

  it('a customer session thirteen hours old is still a session', async () => {
    const buyer = await H.person('Customer Buyer', customer, 'buyer_officer', PW)
    h.cookie = (await H.signIn(buyer, PW)).cookie
    const row = await H.sessionRowOf(h.cookie)
    await db.migrator`UPDATE auth.session SET created_at = now() - interval '13 hours' WHERE id = ${row!.id}`
    expect((await m.session.getSession())?.userId).toBe(buyer)
  })
})

describe('GOV4 (SEC-015)', () => {
  it('holds a staff seat without a fresh prohibition; signing it lifts the hold', async () => {
    const desk = await H.person('Unsigned Desk', staffOrg, 'desk_lead', PW)
    h.cookie = (await H.signIn(desk, PW)).cookie
    expect((await m.session.getSession())?.hold).toBe('trading_prohibition')
    expect(await m.prohibition.signTradingProhibitionAction(IDLE, form({ accept: 'on', statementVersion: 'gov4-draft' }))).toMatchObject({ status: 'ok', code: 'trading_prohibition_signed' })
    expect((await m.session.getSession())?.hold ?? null).toBeNull()
    const rows = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'auth.trading_prohibition.sign' AND tenant_id = ${staffOrg} AND actor_user_id = ${desk} AND detail ? 'statementVersion'`
    expect(rows.map((r) => r.detail)).toEqual([{ outcome: 'signed', statementVersion: 'gov4-draft' }])
  })

  it('a stale record (the later of signed and reaffirmed more than 365 days ago) holds; a reaffirmed one does not', async () => {
    const stale = await H.person('Stale Desk', staffOrg, 'desk', PW)
    await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at, reaffirmed_at) VALUES (${stale}, ${staffOrg}, ops.now() - interval '380 days', ops.now() - interval '366 days')`
    h.cookie = (await H.signIn(stale, PW)).cookie
    expect((await m.session.getSession())?.hold).toBe('trading_prohibition')
    const fresh = await H.person('Reaffirmed Desk', staffOrg, 'desk', PW)
    await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at, reaffirmed_at) VALUES (${fresh}, ${staffOrg}, ops.now() - interval '380 days', ops.now() - interval '30 days')`
    h.cookie = (await H.signIn(fresh, PW)).cookie
    expect((await m.session.getSession())?.hold ?? null).toBeNull()
  })
})
