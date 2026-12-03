/* An impersonated session only looks — over Better Auth's own HTTP surface too
   (lib/auth/server.ts, "AN IMPERSONATED SESSION ONLY LOOKS"; Wave 0 round 4, verdict3-0 #3).

   THE DEFECT. Round 3 made impersonation read-only in `can`/`assert`, but Better Auth's core
   endpoints never pass through either. With the impersonated cookie an ops_admin could still,
   with no audit row:
     · rename the customer (`/update-user`) — `kyb.ts` reads `session.name`;
     · read `/list-sessions` — the customer's REAL sessions, tokens included (the admin plugin's
       after-hook hides only impersonated ones);
     · end every one of them with `/revoke-session`, `/revoke-sessions` or
       `/revoke-other-sessions`, logging the real person out.
   And the application's own `revokeOtherSessionsAction` (`permission: null`) did the same
   from a form, because a null permission never reached `assert`.

   WHAT THIS FILE PROVES, through `auth.handler` (exactly what app/api/auth/[...all]/route.ts
   exports) on a clone of the migrated template, with a real impersonation minted by the
   admin plugin's own server-side `impersonateUser`:
     · the impersonated cookie reaches get-session and sign-out and NOTHING else (set-active closed
       to everyone with debt register #51, Round 4 · Part 2):
       every other endpoint Better Auth serves — read from `auth.api`, by every method it
       declares — answers 403 `impersonation_refused` (or the 404 of a path closed to
       everyone), and writes an `auth.impersonate` row naming the endpoint and the impersonator;
     · the revokes did nothing: the customer's own session still answers get-session;
     · `/update-user` and `/update-session` are closed to everyone, the customer included, and
       the name is unchanged;
     · `/list-sessions` over HTTP carries no `token` for anybody, and no server-side read maps
       one either (`sessionsOf` is deleted, SECURITY-R2 SEC2-049);
     · the application's own permission-null actions under impersonation: ending the
       customer's other sessions and changing their password are refused and audited; sign-out
       is not.

   It needs Postgres, like better-auth-side-door.test.ts (the tests/db pattern:
   `testDatabase()` clones the template for this file and drops it after). */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../../helpers/db'
import { makeTenant, makeUser, addMember, singletonTenant } from '../../helpers/factories'

const h = vi.hoisted(() => ({ cookie: '' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(h.cookie ? { cookie: h.cookie, 'x-forwarded-for': '203.0.113.8' } : {}),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))

const db = testDatabase('impersonated_http')
const EPOCH = '2026-09-14T09:00:00.000Z'
const IDLE = { status: 'idle' } as const
const PASSWORD = { ops: 'ops-admin-password-0002', owner: 'owner-password-000002' }

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  server: typeof import('@/lib/auth/server')
  members: typeof import('@/lib/actions/auth/members')
  password: typeof import('@/lib/actions/auth/password')
  signOut: typeof import('@/lib/actions/auth/sign-out')
  tenant: typeof import('@/lib/queries/auth/tenant')
  client: typeof import('@/lib/db/client')
}
let m: Mod
let ORIGIN = 'http://localhost:3000'
let w: { customer: string; opsAdmin: string; owner: string; opsCookie: string; ownerCookie: string }

type Endpoint = { path?: string; options?: { method?: string | string[]; metadata?: { SERVER_ONLY?: boolean } } }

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
async function signIn(userId: string, password: string): Promise<string> {
  const r = await http('/api/auth/sign-in/email', { body: { email: await emailOf(userId), password } })
  expect(r.status, 'a person signs in over HTTP').toBe(200)
  return jar(r.res)
}
async function person(name: string, orgId: string, role: string, password: string): Promise<string> {
  const id = await makeUser(db, { name, email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}.${Math.random().toString(36).slice(2, 7)}@impersonated-http.example` })
  await addMember(db, orgId, id, role)
  await withPassword(id, password)
  return id
}

/** A fresh impersonation of the owner, minted the way `impersonateUserAction` mints it. */
async function impersonateOwner(): Promise<string> {
  const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<{ headers: Headers }>>
  const started = await api.impersonateUser({ body: { userId: w.owner }, headers: new Headers({ cookie: w.opsCookie }), returnHeaders: true })
  const cookie = jar(started.headers, w.opsCookie)
  const minted = await db.migrator<{ user_id: string }[]>`SELECT user_id FROM auth.session WHERE impersonated_by = ${w.opsAdmin}`
  expect(minted.map((s) => s.user_id)).toContain(w.owner)
  return cookie
}

async function ownerSessionAlive(): Promise<boolean> {
  const r = await http('/api/auth/get-session', { method: 'GET', cookie: w.ownerCookie })
  return r.status === 200 && (r.body as { user?: { id?: string } } | null)?.user?.id === w.owner
}

async function refusalRows(): Promise<{ resource_id: string; actor_user_id: string; detail: Record<string, unknown> }[]> {
  return db.migrator`SELECT resource_id, actor_user_id::text AS actor_user_id, detail FROM ops.audit_event
                      WHERE action = 'auth.impersonate' AND resource_type = 'endpoint' ORDER BY at, id`
}

/** A concrete URL for an endpoint path: `/reset-password/:token` → `/reset-password/probe`. */
const concrete = (p: string) => p.replace(/:[a-zA-Z]+/g, 'probe')

/** A body that would do damage if any of these endpoints served it. */
const DAMAGE = {
  name: 'Renamed By Impersonator',
  image: 'https://attacker.example/x.png',
  locale: 'tr',
  token: 'x'.repeat(32),
  currentPassword: PASSWORD.owner,
  newPassword: 'attacker-chosen-password-9',
  password: 'attacker-chosen-password-9',
  email: 'renamed@impersonated-http.example',
  organizationId: '00000000-0000-4000-8000-000000000000',
  callbackURL: '/',
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.DATABASE_AUTH_URL = onClone(process.env.DATABASE_AUTH_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    server: await import('@/lib/auth/server'),
    members: await import('@/lib/actions/auth/members'),
    password: await import('@/lib/actions/auth/password'),
    signOut: await import('@/lib/actions/auth/sign-out'),
    tenant: await import('@/lib/queries/auth/tenant'),
    client: await import('@/lib/db/client'),
  }
  ORIGIN = m.server.appUrl()
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
              ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()

  const customer = (await makeTenant(db, { name: 'Impersonated Holdings', kybTier: 'T2' })).id
  const staffOrg = (await singletonTenant(db, 'te_staff')).id
  const opsAdmin = await person('Ops Admin', staffOrg, 'ops_admin', PASSWORD.ops)
  await db.migrator`UPDATE auth."user" SET role = 'ops_admin' WHERE id = ${opsAdmin}`
  const owner = await person('Owner', customer, 'owner', PASSWORD.owner)
  w = { customer, opsAdmin, owner, opsCookie: await signIn(opsAdmin, PASSWORD.ops), ownerCookie: await signIn(owner, PASSWORD.owner) }
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('over HTTP, an impersonated session reaches get-session and sign-out, and nothing else', () => {
  it('names exactly two endpoints as allowed (set-active closed to everyone with #51), and neither is closed to everyone', () => {
    expect([...m.server.IMPERSONATION_HTTP_ALLOWED].sort()).toEqual(['/get-session', '/sign-out'])
    for (const p of m.server.IMPERSONATION_HTTP_ALLOWED) expect(m.server.closedOverHttp(p), p).toBe(false)
    expect(m.server.allowedWhileImpersonating('/update-user')).toBe(false)
    expect(m.server.allowedWhileImpersonating('/list-sessions')).toBe(false)
  })

  it('get-session answers, and says whose impersonation it is', async () => {
    const cookie = await impersonateOwner()
    const r = await http('/api/auth/get-session', { method: 'GET', cookie })
    expect(r.status).toBe(200)
    const body = r.body as { user: { id: string }; session: { impersonatedBy: string } }
    expect(body.user.id).toBe(w.owner)
    expect(body.session.impersonatedBy).toBe(w.opsAdmin)
  })

  it('#51: set-active is closed to everyone over HTTP — the impersonated cookie included', async () => {
    const cookie = await impersonateOwner()
    const r = await http('/api/auth/organization/set-active', { cookie, body: { organizationId: w.customer } })
    expect(r.status).toBe(404)
  })

  it('every other endpoint Better Auth serves answers 403 impersonation_refused, by every method it declares, or 404 when it is closed to everyone', async () => {
    const cookie = await impersonateOwner()
    const before = (await refusalRows()).length
    const endpoints = Object.values(m.server.auth.api as unknown as Record<string, Endpoint>).filter(
      (e) => typeof e?.path === 'string' && !m.server.allowedWhileImpersonating(e.path),
    )
    // Better Auth 1.7 + organisation + admin: a list that is not empty proves the sweep swept.
    expect(endpoints.length).toBeGreaterThan(60)

    const wrong: string[] = []
    let refusals = 0
    for (const e of endpoints) {
      const path = e.path as string
      const declared = e.options?.method
      const methods = new Set<string>((Array.isArray(declared) ? declared : declared ? [declared] : ['POST']).filter((x) => x !== '*'))
      if (methods.size === 0) methods.add('POST')
      for (const method of methods) {
        const r = await http(`/api/auth${concrete(path)}`, { method, cookie, body: DAMAGE })
        const code = (r.body as { code?: string } | null)?.code
        if (m.server.closedOverHttp(path) || e.options?.metadata?.SERVER_ONLY) {
          if (r.status !== 404) wrong.push(`${method} ${path} → ${r.status} (expected the closed path's 404)`)
        } else if (r.status !== 403 || code !== 'impersonation_refused') {
          wrong.push(`${method} ${path} → ${r.status} ${code ?? ''}`.trim())
        } else {
          refusals += 1
        }
      }
    }
    expect(wrong).toEqual([])
    // Better Auth 1.7 served thirty-eight of them to a cookie before SECURITY-R1 closed sign-up,
    // the reset endpoints, /verify-password, the slug reads and every /two-factor/* path to
    // everyone (those now take the 404 branch above); the sweep is the proof, the floor only
    // says it did not come back empty.
    // The fix round closed eight more to everyone (the password change and the rest of the
    // person's own record, SEC-011), so twenty remain to refuse.
    expect(refusals).toBeGreaterThanOrEqual(15)

    // Each refusal is a row: the endpoint, the customer as the session's user, the operator as
    // the impersonator. The 404s write nothing (lib/auth/server.ts, "Why a 404").
    const rows = (await refusalRows()).slice(before)
    expect(rows).toHaveLength(refusals)
    for (const row of rows) {
      expect(row.actor_user_id).toBe(w.owner)
      expect(row.detail).toMatchObject({ outcome: 'refused', reason: 'impersonation_refused', impersonatedBy: w.opsAdmin })
    }
    // /change-password is closed to everyone since the fix round (SEC-011) and takes the 404.
    expect(rows.map((r) => r.resource_id)).toEqual(expect.arrayContaining(['/list-sessions', '/revoke-other-sessions', '/revoke-sessions']))

    // And nothing was done: the name, the password and the customer's own session are as they were.
    const [u] = await db.migrator<{ name: string; email: string }[]>`SELECT name, email FROM auth."user" WHERE id = ${w.owner}`
    expect(u.name).toBe('Owner')
    expect(u.email).not.toBe(DAMAGE.email)
    expect(await ownerSessionAlive(), 'the customer is still signed in on their own device').toBe(true)
    expect(await signIn(w.owner, PASSWORD.owner)).not.toBe('')
  })

  it('the three revokes that logged the real customer out are refused and change nothing', async () => {
    const cookie = await impersonateOwner()
    const [own] = await db.migrator<{ token: string }[]>`
      SELECT token FROM auth.session WHERE user_id = ${w.owner} AND impersonated_by IS NULL ORDER BY created_at LIMIT 1`
    const sessionsBefore = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.session WHERE user_id = ${w.owner} AND impersonated_by IS NULL`
    for (const [path, body] of [
      ['/revoke-session', { token: own.token }],
      ['/revoke-sessions', {}],
      ['/revoke-other-sessions', {}],
    ] as const) {
      const r = await http(`/api/auth${path}`, { cookie, body })
      expect(`${r.status} ${(r.body as { code?: string } | null)?.code ?? ''}`, path).toBe('403 impersonation_refused')
    }
    const sessionsAfter = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.session WHERE user_id = ${w.owner} AND impersonated_by IS NULL`
    expect(sessionsAfter[0].n).toBe(sessionsBefore[0].n)
    expect(await ownerSessionAlive()).toBe(true)
  })

  it('sign-out answers, and ends the impersonated session only', async () => {
    const cookie = await impersonateOwner()
    const count = async () => (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.session WHERE impersonated_by = ${w.opsAdmin}`)[0].n
    const before = await count()
    const r = await http('/api/auth/sign-out', { cookie })
    expect(r.status).toBe(200)
    expect(await count()).toBe(before - 1)
    expect(await ownerSessionAlive()).toBe(true)
  })
})

describe('the person\'s own record is closed over HTTP to everyone', () => {
  it('/update-user and /update-session answer 404 to the customer themselves, and the name is unchanged', async () => {
    for (const path of ['/update-user', '/update-session']) {
      const r = await http(`/api/auth${path}`, { cookie: w.ownerCookie, body: { name: 'Renamed By Owner', locale: 'tr' } })
      expect(r.status, path).toBe(404)
    }
    // The two email-verification paths joined the list in Wave 0 round 4 (verify4 N1); sign-up,
    // the reset request and redirector, and the server-scope password check in SECURITY-R1
    // (SEC-002, SEC-003, SEC-011).
    expect([...m.server.CORE_HTTP_CLOSED].sort()).toEqual(
      [
        '/request-password-reset', '/reset-password', '/reset-password/:token', '/send-verification-email', '/sign-up/email',
        '/update-session', '/update-user', '/verify-email', '/verify-password',
        // The fix round: the password change and the rest of the person's own record (SEC-011).
        '/change-password', '/change-email', '/delete-user', '/delete-user/callback', '/link-social', '/unlink-account',
        '/get-access-token', '/refresh-token',
      ].sort(),
    )
    for (const p of m.server.CORE_HTTP_CLOSED) expect(m.server.HTTP_CLOSED_PATHS, p).toContain(p)
    const [u] = await db.migrator<{ name: string }[]>`SELECT name FROM auth."user" WHERE id = ${w.owner}`
    expect(u.name).toBe('Owner')
  })

  it('/change-password answers 404 to the customer\'s own cookie with the right current password, and the password is unchanged (SEC-011 fix round)', async () => {
    const r = await http('/api/auth/change-password', {
      cookie: w.ownerCookie,
      body: { currentPassword: PASSWORD.owner, newPassword: 'attacker-chosen-password-1', revokeOtherSessions: false },
    })
    expect(r.status).toBe(404)
    expect(await signIn(w.owner, PASSWORD.owner)).not.toBe('')
    expect(await ownerSessionAlive()).toBe(true)
  })
})

describe('no session token leaves over HTTP', () => {
  it('/list-sessions answers the customer\'s own cookie without a token on any row', async () => {
    const r = await http('/api/auth/list-sessions', { method: 'GET', cookie: w.ownerCookie })
    expect(r.status).toBe(200)
    const list = r.body as Record<string, unknown>[]
    expect(list.length).toBeGreaterThan(0)
    for (const row of list) {
      expect(Object.keys(row)).not.toContain('token')
      expect(row.userId).toBe(w.owner)
    }
    const tokens = await db.migrator<{ token: string }[]>`SELECT token FROM auth.session WHERE user_id = ${w.owner}`
    for (const { token } of tokens) expect(JSON.stringify(r.body)).not.toContain(token)
  })

  it('no server-side read maps session tokens any more (SEC2-049: sessionsOf is deleted)', () => {
    expect('sessionsOf' in m.tenant).toBe(false)
  })
})

describe('the application\'s own permission-null actions under impersonation (guarded())', () => {
  it('revokeOtherSessionsAction is refused, audited with the impersonator, and the customer stays signed in', async () => {
    h.cookie = await impersonateOwner()
    const f = new FormData()
    f.set('idempotencyKey', 'imp-http-revoke-others-0001')
    const state = await m.members.revokeOtherSessionsAction(IDLE, f)
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    const ref = (state as { ref?: string }).ref
    expect(ref).toBeTruthy()
    const [row] = await db.migrator<{ action: string; detail: Record<string, unknown> }[]>`SELECT action, detail FROM ops.audit_event WHERE id::text = ${ref as string}`
    expect(row.action).toBe('auth.session.revoke_others')
    expect(row.detail).toMatchObject({ outcome: 'refused', reason: 'impersonation_refused', impersonatedBy: w.opsAdmin })
    expect(await ownerSessionAlive()).toBe(true)
  })

  it('changePasswordAction is refused, and the password is the customer\'s still', async () => {
    h.cookie = await impersonateOwner()
    const f = new FormData()
    f.set('currentPassword', PASSWORD.owner)
    f.set('newPassword', 'attacker-chosen-password-8')
    f.set('idempotencyKey', 'imp-http-change-password-0001')
    const state = await m.password.changePasswordAction(IDLE, f)
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(await signIn(w.owner, PASSWORD.owner)).not.toBe('')
  })

  it('signOutAction is not refused: ending the impersonated session is the operator\'s own act', async () => {
    const cookie = await impersonateOwner()
    h.cookie = cookie
    const f = new FormData()
    f.set('idempotencyKey', 'imp-http-sign-out-0001')
    f.set('locale', 'en')
    const state = await m.signOut.signOutAction(IDLE, f)
    expect(state).toMatchObject({ status: 'ok', code: 'signed_out' })
    expect(await ownerSessionAlive()).toBe(true)
  })
})
