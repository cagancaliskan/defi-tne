/* Better Auth's side door (lib/auth/server.ts, "THE HTTP PERIMETER"; verdict2 #1; BUILD-SPEC §2.5).

   THE DEFECT. `app/api/auth/[...all]/route.ts` hands every request under /api/auth to Better
   Auth, and Better Auth served every endpoint its plugins register. The round-2 re-probe, as one
   ops_admin: POST /admin/set-user-password on the owner and on head_compliance (200, 200), sign
   in as each — two REAL sessions, `impersonatedBy` null — then request and approve a payout
   change: four eyes completed by one person. POST /admin/impersonate-user minted a session for a
   compliance officer and for an index seat (GOV3) with no audit row. POST /admin/set-role made
   the owner an ops_admin.

   WHAT THIS FILE PROVES, through the library's own HTTP handler (`auth.handler`, exactly what the
   route exports) on a clone of the migrated template:
     · every endpoint the admin plugin registers answers 404 over HTTP — each read from the plugin
       and each of the fifteen named here, by every method it declares and by POST — and none of
       them did anything: the passwords, the roles, the users and the sessions are as they were;
     · every organisation-plugin write BUILD-SPEC §2.5 names answers 404, and since Round 4 · Part 2
       (debt register #51) so does `/organization/set-active` — the org switcher posts
       `setActiveOrganizationAction`, which calls it server-side and still switches;
     · a spelling of a closed path is never served (trailing slash, case, doubled slash, encoded
       hyphen, a query string);
     · the belt: a request that reached a closed endpoint through the router by any route would
       still be refused — `hooks.before` keys on the endpoint's own path and the router's marker;
     · ops_admin's admin access control is the one verb the application uses (`impersonate`), so
       even a reopened door answers 403 to set-password, set-role and create-user;
     · the application's OWN server-side calls still work: `impersonateUserAction` impersonates a
       customer seat end to end through the real Better Auth, audited; `stopImpersonatingAction`
       returns the admin; the endpoint itself re-checks the customer-only rule for any other
       server caller; and Better Auth's own server-side invitation create + accept (app_auth)
       seats the invitee — which also proves 0100's triggers and the disabled organisation paths
       leave that door working.

   It needs Postgres (the tests/db pattern: `testDatabase()` clones the template for this file
   and drops it after), because the proof is that sessions, passwords and seats did or did not
   change. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../../helpers/factories'

const h = vi.hoisted(() => ({ cookie: '' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(h.cookie ? { cookie: h.cookie, 'x-forwarded-for': '203.0.113.7' } : {}),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))

const db = testDatabase('better_auth_side_door')
const EPOCH = '2026-09-14T09:00:00.000Z'
const IDLE = { status: 'idle' } as const

/** The fifteen admin endpoints Better Auth 1.7 registers, named so the plugin-derived list
 *  cannot pass by being empty. */
const ADMIN_NAMED = [
  '/admin/set-role', '/admin/get-user', '/admin/create-user', '/admin/update-user', '/admin/list-users',
  '/admin/list-user-sessions', '/admin/unban-user', '/admin/ban-user', '/admin/impersonate-user',
  '/admin/stop-impersonating', '/admin/revoke-user-session', '/admin/revoke-user-sessions',
  '/admin/remove-user', '/admin/set-user-password', '/admin/has-permission',
]

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  server: typeof import('@/lib/auth/server')
  impersonate: typeof import('@/lib/actions/auth/impersonate')
  client: typeof import('@/lib/db/client')
}
let m: Mod
let ORIGIN = 'http://localhost:3000'

type World = {
  customer: string
  staffOrg: string
  indexOrg: string
  opsAdmin: string
  owner: string
  buyer: string
  headCompliance: string
  indexSeat: string
  opsCookie: string
  ownerCookie: string
}
let w: World

const PASSWORD = { ops: 'ops-admin-password-0001', owner: 'owner-password-000001', hc: 'head-compliance-pw-001', buyer: 'buyer-password-0000001', invitee: 'invitee-password-00001' }

/** The cookies a response sets, last write per name winning (a delete then a set). */
function jar(res: Response | Headers, prior = ''): string {
  const headers = res instanceof Response ? res.headers : res
  const map = new Map<string, string>()
  for (const pair of prior.split('; ').filter(Boolean)) {
    const i = pair.indexOf('=')
    map.set(pair.slice(0, i), pair.slice(i + 1))
  }
  for (const c of headers.getSetCookie?.() ?? []) {
    const [pair] = c.split(';')
    const i = pair.indexOf('=')
    map.set(pair.slice(0, i), pair.slice(i + 1))
  }
  return [...map].filter(([, v]) => v !== '').map(([k, v]) => `${k}=${v}`).join('; ')
}

async function http(path: string, init: { method?: string; cookie?: string; body?: unknown } = {}): Promise<{ status: number; body: unknown; res: Response }> {
  const method = init.method ?? 'POST'
  const res = await m.server.auth.handler(
    new Request(`${ORIGIN}${path}`, {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, ...(init.cookie ? { cookie: init.cookie } : {}) },
      body: method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(init.body ?? {}),
    }),
  )
  const text = await res.clone().text()
  let body: unknown = text
  try {
    body = JSON.parse(text)
  } catch {
    /* not JSON */
  }
  return { status: res.status, body, res }
}

async function withPassword(userId: string, password: string): Promise<void> {
  const ctx = await m.server.auth.$context
  await ctx.internalAdapter.createAccount({ userId, providerId: 'credential', accountId: userId, password: await ctx.password.hash(password) })
}
async function emailOf(userId: string): Promise<string> {
  return (await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${userId}`)[0].email
}
async function signIn(userId: string, password: string): Promise<{ status: number; cookie: string }> {
  const r = await http('/api/auth/sign-in/email', { body: { email: await emailOf(userId), password } })
  return { status: r.status, cookie: jar(r.res) }
}
async function person(name: string, orgId: string, role: string, password?: string): Promise<string> {
  const id = await makeUser(db, { name, email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}.${Math.random().toString(36).slice(2, 7)}@side-door.example` })
  await addMember(db, orgId, id, role)
  if (password) await withPassword(id, password)
  return id
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.DATABASE_AUTH_URL = onClone(process.env.DATABASE_AUTH_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    server: await import('@/lib/auth/server'),
    impersonate: await import('@/lib/actions/auth/impersonate'),
    client: await import('@/lib/db/client'),
  }
  ORIGIN = m.server.appUrl()
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
              ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()

  const customer = (await makeTenant(db, { name: 'Side Door Holdings', kybTier: 'T2' })).id
  const staffOrg = (await singletonTenant(db, 'te_staff')).id
  const indexOrg = (await singletonTenant(db, 'benchmark_admin')).id
  const opsAdmin = await person('Ops Admin', staffOrg, 'ops_admin', PASSWORD.ops)
  await db.migrator`UPDATE auth."user" SET role = 'ops_admin' WHERE id = ${opsAdmin}`
  // SECURITY-R1 SEC-015: a staff seat without a trading prohibition from the last year is held.
  await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${opsAdmin}, ${staffOrg}, ops.now())`
  const owner = await person('Owner', customer, 'owner', PASSWORD.owner)
  const buyer = await person('Buyer Officer', customer, 'buyer_officer', PASSWORD.buyer)
  const headCompliance = await person('Head Compliance', staffOrg, 'head_compliance', PASSWORD.hc)
  const indexSeat = await person('Index Seat', indexOrg, 'oversight_member')
  const ops = await signIn(opsAdmin, PASSWORD.ops)
  const own = await signIn(owner, PASSWORD.owner)
  expect(ops.status, 'the ops_admin signs in over HTTP — sign-in is not a side door').toBe(200)
  expect(own.status).toBe(200)
  w = { customer, staffOrg, indexOrg, opsAdmin, owner, buyer, headCompliance, indexSeat, opsCookie: ops.cookie, ownerCookie: own.cookie }
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('every /admin/* endpoint is closed over HTTP', () => {
  it('derives the closed list from the plugin, and the plugin registers every endpoint named here', () => {
    expect([...m.server.ADMIN_HTTP_CLOSED].sort()).toEqual([...ADMIN_NAMED].sort())
    for (const p of ADMIN_NAMED) expect(m.server.HTTP_CLOSED_PATHS, p).toContain(p)
  })

  it('answers 404 to an ops_admin at every admin path, by every declared method and by POST', async () => {
    const endpoints = Object.values(m.server.auth.api as Record<string, { path?: string; options?: { method?: string | string[] } }>)
      .filter((e) => typeof e?.path === 'string' && e.path.startsWith('/admin/'))
    expect(endpoints.length).toBe(ADMIN_NAMED.length)
    const served: string[] = []
    for (const e of endpoints) {
      const declared = e.options?.method
      const methods = new Set<string>(['POST', ...(Array.isArray(declared) ? declared : declared ? [declared] : [])].filter((x) => x !== '*'))
      for (const method of methods) {
        const r = await http(`/api/auth${e.path}`, { method, cookie: w.opsCookie, body: { userId: w.owner, role: 'ops_admin', newPassword: 'attacker-chosen-password-1', email: 'minted@side-door.example', password: 'attacker-chosen-password-1', name: 'Minted', sessionToken: 'x', data: { name: 'Renamed' }, permissions: { user: ['set-password'] } } })
        if (r.status !== 404) served.push(`${method} ${e.path} → ${r.status}`)
      }
    }
    expect(served).toEqual([])
  })

  it('B4 — set-user-password did nothing: the owner and head_compliance still sign in with their own passwords, not the attacker\'s', async () => {
    for (const [who, pw] of [[w.owner, PASSWORD.owner], [w.headCompliance, PASSWORD.hc]] as const) {
      const r = await http('/api/auth/admin/set-user-password', { cookie: w.opsCookie, body: { userId: who, newPassword: 'attacker-chosen-password-2' } })
      expect(r.status).toBe(404)
      expect((await signIn(who, 'attacker-chosen-password-2')).status, 'the attacker\'s password does not work').not.toBe(200)
      expect((await signIn(who, pw)).status, 'the person\'s own still does').toBe(200)
    }
  })

  it('B2/B3 — impersonate-user minted no session for a staff seat, an index seat or a customer seat', async () => {
    for (const target of [w.headCompliance, w.indexSeat, w.buyer]) {
      const r = await http('/api/auth/admin/impersonate-user', { cookie: w.opsCookie, body: { userId: target } })
      expect(r.status).toBe(404)
      expect(r.res.headers.getSetCookie().filter((c) => /session_token=[^;]+/.test(c))).toEqual([])
    }
    const minted = await db.migrator`SELECT 1 FROM auth.session WHERE impersonated_by = ${w.opsAdmin}`
    expect(minted).toHaveLength(0)
  })

  it('B5 — set-role, create-user, update-user, ban-user, remove-user and revoke-user-sessions changed nothing', async () => {
    const before = await db.migrator`SELECT id, name, role, banned FROM auth."user" ORDER BY id`
    const sessions = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.session`
    for (const [path, body] of [
      ['/admin/set-role', { userId: w.owner, role: 'ops_admin' }],
      ['/admin/create-user', { email: 'minted-admin@side-door.example', password: 'attacker-chosen-password-3', name: 'Minted', role: 'ops_admin' }],
      ['/admin/update-user', { userId: w.owner, data: { name: 'Renamed', role: 'ops_admin' } }],
      ['/admin/ban-user', { userId: w.owner }],
      ['/admin/remove-user', { userId: w.headCompliance }],
      ['/admin/revoke-user-sessions', { userId: w.owner }],
    ] as const) {
      expect((await http(`/api/auth${path}`, { cookie: w.opsCookie, body })).status, path).toBe(404)
    }
    expect(await db.migrator`SELECT id, name, role, banned FROM auth."user" ORDER BY id`).toEqual(before)
    expect((await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.session`)[0].n).toBeGreaterThanOrEqual(sessions[0].n)
  })

  it('serves no spelling of a closed path', async () => {
    const variants = [
      '/api/auth/admin/set-user-password/',
      '/api/auth/Admin/set-user-password',
      '/api/auth/ADMIN/SET-USER-PASSWORD',
      '/api/auth//admin/set-user-password',
      '/api/auth/admin//set-user-password',
      '/api/auth/admin/set%2Duser-password',
      '/api/auth/admin/set-user-password?next=/admin',
      '/api/auth/admin/./set-user-password',
      '/api/auth/x/../admin/set-user-password',
    ]
    const served: string[] = []
    for (const v of variants) {
      const r = await http(v, { cookie: w.opsCookie, body: { userId: w.owner, newPassword: 'attacker-chosen-password-4' } })
      if (r.status < 400) served.push(`${v} → ${r.status}`)
    }
    expect(served).toEqual([])
    expect((await signIn(w.owner, PASSWORD.owner)).status).toBe(200)
  })

  it('the belt: a closed endpoint reached with the router\'s marker is refused even without disabledPaths', async () => {
    // What the HTTP router hands an endpoint (better-call router.mjs): the Request and `_flag: 'router'`.
    // Calling the endpoint this way skips `disabledPaths`, which only the router consults.
    const cookieHeaders = new Headers({ cookie: w.opsCookie, origin: ORIGIN })
    const request = new Request(`${ORIGIN}/api/auth/admin/set-user-password`, { method: 'POST', headers: cookieHeaders })
    const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<unknown>>
    const refused = await api.setUserPassword({ body: { userId: w.owner, newPassword: 'attacker-chosen-password-5' }, headers: cookieHeaders, request }).then(
      () => 'served',
      (e: { status?: string; statusCode?: number }) => `${e.statusCode ?? ''} ${e.status ?? ''}`.trim(),
    )
    expect(refused).toBe('404 NOT_FOUND')
    expect(m.server.arrivedOverHttp({ _flag: 'router' })).toBe(true)
    expect(m.server.arrivedOverHttp({ request })).toBe(true)
    expect(m.server.arrivedOverHttp({})).toBe(false)
    expect(m.server.closedOverHttp('/admin/anything-a-future-release-adds')).toBe(true)
    // #51 (Round 4 · Part 2): the org switcher's endpoint is closed over HTTP too.
    expect(m.server.closedOverHttp('/organization/set-active')).toBe(true)
    expect((await signIn(w.owner, PASSWORD.owner)).status).toBe(200)
  })
})

describe('ops_admin holds the one admin verb the application uses', () => {
  it('authorises impersonate and nothing else', () => {
    const role = m.server.ADMIN_ROLES.ops_admin
    expect(role.authorize({ user: ['impersonate'] }).success).toBe(true)
    for (const verb of ['create', 'list', 'set-role', 'ban', 'impersonate-admins', 'delete', 'set-password', 'set-email', 'get', 'update']) {
      expect(role.authorize({ user: [verb] } as never).success, verb).toBe(false)
    }
    for (const verb of ['list', 'revoke', 'delete']) expect(role.authorize({ session: [verb] } as never).success, verb).toBe(false)
  })

  it('so a reopened door would still answer 403: set-password and set-role called server-side as the ops_admin are refused', async () => {
    const headers = new Headers({ cookie: w.opsCookie })
    const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<unknown>>
    const status = (p: Promise<unknown>) => p.then(() => 'served', (e: { statusCode?: number }) => e.statusCode ?? 'threw')
    expect(await status(api.setUserPassword({ body: { userId: w.owner, newPassword: 'attacker-chosen-password-6' }, headers }))).toBe(403)
    expect(await status(api.setRole({ body: { userId: w.owner, role: 'ops_admin' }, headers }))).toBe(403)
    expect(await status(api.createUser({ body: { email: 'minted-2@side-door.example', password: 'attacker-chosen-password-7', name: 'Minted' }, headers }))).toBe(403)
    expect((await signIn(w.owner, PASSWORD.owner)).status).toBe(200)
  })
})

describe('the organisation plugin\'s writes are closed, set-active included (#51)', () => {
  it('answers 404 at every write BUILD-SPEC §2.5 names', async () => {
    const served: string[] = []
    for (const path of m.server.ORGANIZATION_HTTP_CLOSED) {
      const r = await http(`/api/auth${path}`, { cookie: w.ownerCookie, body: { organizationId: w.customer, memberId: w.buyer, role: 'ops_admin', email: 'x@side-door.example', data: { name: 'Renamed' } } })
      if (r.status !== 404) served.push(`${path} → ${r.status}`)
    }
    expect(served).toEqual([])
    const [seat] = await db.migrator<{ role: string }[]>`SELECT role FROM auth.member WHERE user_id = ${w.buyer}`
    expect(seat.role).toBe('buyer_officer')
    expect(await db.migrator`SELECT 1 FROM auth.invitation WHERE organization_id = ${w.customer}`).toHaveLength(0)
  })

  it('#51: /organization/set-active answers 404 over HTTP, while the server-side call the switcher\'s action makes still switches', async () => {
    const r = await http('/api/auth/organization/set-active', { cookie: w.ownerCookie, body: { organizationId: w.customer } })
    expect(r.status).toBe(404)
    const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<{ id?: string } | null>>
    const switched = await api.setActiveOrganization({ body: { organizationId: w.customer }, headers: new Headers({ cookie: w.ownerCookie }) })
    expect(switched?.id).toBe(w.customer)
  })
})

describe('the application\'s own server-side calls still work', () => {
  it('impersonateUserAction impersonates a customer seat end to end, through the real Better Auth, audited', async () => {
    h.cookie = w.opsCookie
    // SECURITY-R1: a reason (SEC-014) and a step-up in the last ten minutes (SEC-011).
    const token = decodeURIComponent(/better-auth\.session_token=([^;]+)/.exec(w.opsCookie)?.[1] ?? '').split('.')[0]
    await db.migrator`UPDATE auth.session SET step_up_at = now() WHERE token = ${token}`
    const form = new FormData()
    form.set('reason', 'ticket SUP-7')
    form.set('userId', w.buyer)
    form.set('idempotencyKey', 'side-door-impersonate-0001')
    form.set('locale', 'en')
    const state = await m.impersonate.impersonateUserAction(IDLE, form)
    expect(state).toMatchObject({ status: 'ok', code: 'impersonating' })
    const minted = await db.migrator<{ user_id: string }[]>`SELECT user_id FROM auth.session WHERE impersonated_by = ${w.opsAdmin}`
    expect(minted.map((s) => s.user_id)).toEqual([w.buyer])
    const rows = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'auth.impersonate' AND resource_id = ${w.buyer} ORDER BY id`
    expect(rows.some((r) => r.detail.outcome === 'started' && r.detail.actor === w.opsAdmin)).toBe(true)
    // SEC-014: the start is on the customer's own chain too, naming the operator and the reason.
    const onCustomer = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'auth.impersonate.started' AND tenant_id = ${w.customer}`
    expect(onCustomer.map((r) => r.detail)).toContainEqual({ operator: w.opsAdmin, supportReason: 'ticket SUP-7' })
    await db.migrator`DELETE FROM auth.session WHERE impersonated_by = ${w.opsAdmin}`
  })

  it('stopImpersonatingAction returns the admin: the impersonated session is ended', async () => {
    const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<{ headers: Headers; response: unknown }>>
    const started = await api.impersonateUser({ body: { userId: w.buyer }, headers: new Headers({ cookie: w.opsCookie }), returnHeaders: true })
    h.cookie = jar(started.headers, w.opsCookie)
    expect((await db.migrator`SELECT 1 FROM auth.session WHERE impersonated_by = ${w.opsAdmin}`).length).toBe(1)
    const form = new FormData()
    form.set('idempotencyKey', 'side-door-stop-0001')
    form.set('locale', 'en')
    const state = await m.impersonate.stopImpersonatingAction(IDLE, form)
    expect(state).toMatchObject({ status: 'ok', code: 'stopped' })
    expect(await db.migrator`SELECT 1 FROM auth.session WHERE impersonated_by = ${w.opsAdmin}`).toHaveLength(0)
  })

  it('the endpoint re-checks the customer-only rule for any other server caller: a staff or an index seat is refused', async () => {
    const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<unknown>>
    for (const target of [w.headCompliance, w.indexSeat]) {
      const outcome = await api.impersonateUser({ body: { userId: target }, headers: new Headers({ cookie: w.opsCookie }) }).then(
        () => 'served',
        (e: { statusCode?: number; body?: { code?: string } }) => `${e.statusCode} ${e.body?.code ?? ''}`.trim(),
      )
      expect(outcome, target).toBe('403 impersonation_refused')
    }
    expect(await db.migrator`SELECT 1 FROM auth.session WHERE impersonated_by = ${w.opsAdmin}`).toHaveLength(0)
  })

  it('Better Auth\'s own server-side invitation create + accept seats the invitee (app_auth, 0100\'s triggers live), and refuses a staff role', async () => {
    const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<{ id?: string }>>
    const ownerHeaders = new Headers({ cookie: w.ownerCookie })
    const invitee = await makeUser(db, { name: 'Invitee', email: `invitee.${Math.random().toString(36).slice(2, 7)}@side-door.example` })
    await withPassword(invitee, PASSWORD.invitee)
    // SEC-002: only a verified address accepts (`requireEmailVerificationOnInvitation`).
    await db.migrator`UPDATE auth."user" SET email_verified = true WHERE id = ${invitee}`
    const created = await api.createInvitation({ body: { email: await emailOf(invitee), role: 'viewer', organizationId: w.customer }, headers: ownerHeaders })
    expect(created.id).toBeTruthy()
    const inv = await signIn(invitee, PASSWORD.invitee)
    await api.acceptInvitation({ body: { invitationId: created.id }, headers: new Headers({ cookie: inv.cookie }) })
    const [seat] = await db.migrator<{ role: string }[]>`SELECT role FROM auth.member WHERE user_id = ${invitee} AND organization_id = ${w.customer}`
    expect(seat?.role).toBe('viewer')

    // SEC-002: an UNVERIFIED account holding the invitation id is refused — the pre-registration
    // of an invitee's address no longer takes the seat.
    const squatter = await makeUser(db, { name: 'Squatter', email: `squatter.${Math.random().toString(36).slice(2, 7)}@side-door.example` })
    await withPassword(squatter, PASSWORD.invitee)
    const second = await api.createInvitation({ body: { email: await emailOf(squatter), role: 'viewer', organizationId: w.customer }, headers: ownerHeaders })
    const squat = await signIn(squatter, PASSWORD.invitee)
    const refusedCode = await api.acceptInvitation({ body: { invitationId: second.id }, headers: new Headers({ cookie: squat.cookie }) }).then(
      () => 'accepted',
      (e: { body?: { code?: string } }) => e.body?.code ?? 'threw',
    )
    expect(refusedCode).toBe('EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION')
    expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${squatter}`).toHaveLength(0)

    // Better Auth itself accepts any configured role; the database does not (0100).
    const refused = await api.createInvitation({ body: { email: `staff.${Math.random().toString(36).slice(2, 7)}@side-door.example`, role: 'ops_admin', organizationId: w.customer }, headers: ownerHeaders }).then(
      () => 'created',
      (e: Error & { cause?: { message?: string } }) => (/^role_not_in_org:/.test(String(e?.cause?.message)) ? 'role_not_in_org' : String(e?.message)),
    )
    expect(refused).toBe('role_not_in_org')
    expect(await db.migrator`SELECT 1 FROM auth.invitation WHERE organization_id = ${w.customer} AND role = 'ops_admin'`).toHaveLength(0)
  })
})
