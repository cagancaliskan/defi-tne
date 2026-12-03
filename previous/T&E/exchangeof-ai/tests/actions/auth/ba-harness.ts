/* The real-Better-Auth harness shared by SEC-L1's database-backed action tests
   (mfa.test.ts, account-lifecycle.test.ts, tests/actions/admin/users.test.ts): the same pattern
   better-auth-side-door.test.ts and impersonated-http.test.ts use — a clone of the migrated
   template, the library's own HTTP handler, and the application's own Server Actions with
   `next/headers` answering a cookie jar the test controls.

   The test file keeps the `vi.mock` calls (they are hoisted per file); this holds everything
   else. Call `pointAtClone(db)` in `beforeAll` BEFORE importing anything that opens a pool. */
import { createHmac } from 'node:crypto'

import { SystemClock } from '@/lib/clock'
import type { TestDb } from '../../helpers/db'
import { addMember, makeUser } from '../../helpers/factories'

export const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined, name: string): string {
  const u = new URL(url as string)
  u.pathname = `/${name}`
  return u.toString()
}

/** Point every pool at this file's clone and pin the business clock to EPOCH. */
export async function pointAtClone(db: TestDb): Promise<void> {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL, db.name)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL, db.name)
  process.env.DATABASE_AUTH_URL = onClone(process.env.DATABASE_AUTH_URL, db.name)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
              ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  const client = await import('@/lib/db/client')
  await client.loadClockOverride()
}

/** The cookies a response sets, last write per name winning (a delete then a set). */
export function jar(res: Response | Headers, prior = ''): string {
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

type Server = typeof import('@/lib/auth/server')

export function harness(db: TestDb, server: Server, domain: string) {
  const ORIGIN = server.appUrl()
  const api = server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<unknown>>

  async function http(path: string, init: { method?: string; cookie?: string; body?: unknown } = {}): Promise<{ status: number; body: unknown; res: Response }> {
    const method = init.method ?? 'POST'
    const res = await server.auth.handler(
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
    const ctx = await server.auth.$context
    await ctx.internalAdapter.createAccount({ userId, providerId: 'credential', accountId: userId, password: await ctx.password.hash(password) })
  }

  async function emailOf(userId: string): Promise<string> {
    return (await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${userId}`)[0].email
  }

  /** A person with a seat and a password. */
  async function person(name: string, orgId: string | null, role: string, password: string, over: { status?: string } = {}): Promise<string> {
    const id = await makeUser(db, { name, status: over.status, email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}.${Math.random().toString(36).slice(2, 7)}@${domain}` })
    if (orgId) await addMember(db, orgId, id, role)
    await withPassword(id, password)
    return id
  }

  /** Sign in over HTTP (APP_ENV=dev keeps `/sign-in/email` open); the session cookie. */
  async function signIn(userId: string, password: string): Promise<{ status: number; cookie: string; body: unknown }> {
    const r = await http('/api/auth/sign-in/email', { body: { email: await emailOf(userId), password } })
    return { status: r.status, cookie: jar(r.res), body: r.body }
  }

  /** A two-step sign-in challenge: the password step, server-side, answering the challenge cookie. */
  async function challenge(userId: string, password: string): Promise<string> {
    const r = (await api.signInEmail({ body: { email: await emailOf(userId), password }, headers: new Headers(), returnHeaders: true })) as {
      headers: Headers
      response: { twoFactorRedirect?: boolean }
    }
    if (r.response?.twoFactorRedirect !== true) throw new Error('no two-step challenge')
    return jar(r.headers)
  }

  /** Finish a challenge server-side with a code; the session cookie. */
  async function finishWithCode(challengeCookie: string, code: string): Promise<string> {
    const r = (await api.verifyTOTP({ body: { code }, headers: new Headers({ cookie: challengeCookie }), returnHeaders: true })) as { headers: Headers }
    return jar(r.headers)
  }

  /** The session row a cookie names. */
  async function sessionRowOf(cookie: string): Promise<{ id: string; step_up_at: string | null } | null> {
    const token = decodeURIComponent(/(?:^|; )(?:__Secure-)?better-auth\.session_token=([^;]+)/.exec(cookie)?.[1] ?? '').split('.')[0]
    if (!token) return null
    const [row] = await db.migrator<{ id: string; step_up_at: string | null }[]>`SELECT id::text, step_up_at::text FROM auth.session WHERE token = ${token}`
    return row ?? null
  }

  return { ORIGIN, api, http, withPassword, emailOf, person, signIn, challenge, finishWithCode, sessionRowOf }
}

/** RFC 6238 TOTP (SHA-1, 30 s, six digits) for the secret an `otpauth://` URI carries — what an
 *  authenticator app computes. `offset` in steps (−1 is the previous code). */
export function totpFromUri(uri: string, offset = 0): string {
  const secret = /[?&]secret=([A-Z2-7]+)/i.exec(uri)?.[1]
  if (!secret) throw new Error('no secret in the otpauth URI')
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const c of secret.toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0')
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => Number.parseInt(b, 2)))
  const counter = Math.floor(new SystemClock().now().getTime() / 30_000) + offset
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(counter))
  const mac = createHmac('sha1', key).update(msg).digest()
  const o = mac[mac.length - 1] & 0xf
  return ((mac.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0')
}

/** A six-digit code that is NOT one the app would accept now (nor its neighbours). */
export function wrongCode(uri: string): string {
  const near = new Set([totpFromUri(uri, -1), totpFromUri(uri, 0), totpFromUri(uri, 1)])
  for (let i = 0; i < 1_000_000; i += 1) {
    const c = String((123456 + i) % 1_000_000).padStart(6, '0')
    if (!near.has(c)) return c
  }
  throw new Error('unreachable')
}

let seq = 0
export function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  if (!('idempotencyKey' in fields)) f.append('idempotencyKey', `ba-harness-${Math.random().toString(36).slice(2, 10)}-${++seq}`)
  return f
}
