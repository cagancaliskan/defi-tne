/* Sessions for the journeys, minted through the application's own doors (never copied cookies).

   HOW A SEAT IS SIGNED IN (SECURITY-R1, 25 Sep 2026). Two doors, the fast one first:

     1. `POST /api/auth/sign-in/email` from the context's own request client — Better Auth's
        password sign-in, so the session cookie lands in that context exactly as a sign-in would
        put it there. SEC-012 closes this path over HTTP in PRODUCTION (`PRODUCTION_HTTP_CLOSED`,
        lib/auth/server.ts), and "production" is `isProduction()` there: `APP_ENV ?? NODE_ENV`.
        The journeys run `next start` (NODE_ENV=production, which Next requires) with
        `APP_ENV=dev` (playwright.config.ts), the same reading that turns the mocks and the
        writable demo clock on — so the path is open and one sign-in costs one request.
     2. THE LOGIN FORM, when that path answers 404: a run against a build where it is closed
        (APP_ENV unset or `production`) signs in the way production does — /en/login, the
        address, the password, `signInAction` — in a real page, and keeps the cookie it set.
        Slower (a page load per seat, and a browser launch for a storage state), and it only
        runs when the fast door is shut.

   A seat with two-step sign-in ON cannot be minted by a password alone: the answer is
   `twoFactorRedirect` (HTTP) or the /mfa code step (form), with no session. That fails loudly
   here, naming the cause — a journey that turned it on (account-security.spec.ts) clears it in
   its own `finally`.

   `storageStateFor(email)` does the sign-in once per user per run and caches the result under
   `e2e/fixtures/.auth/` (git-ignored by its own `.gitignore`), so the smoke sweep does not sign
   sixty people in twice.

   IS THE CACHED SESSION STILL LIVE? (SEC-035). A staff, index or regulator session ends after
   30 minutes without a request and 12 hours after it began — decided by the APPLICATION's
   session read (lib/auth/session.ts), which deletes the row on the next page. Better Auth's own
   `/get-session` does not apply that rule, so a session it still reports can be one the next
   page will end: the smoke sweep and the isolation fixture's ops-admin seat outlive thirty
   minutes in one project run. `hasSession` therefore answers the application's question: the
   row exists AND the short-session limits (the same pure `shortSessionVerdict`) have not run
   out, with a two-minute margin for the request that follows. Only short-session seats are
   held to it — the app writes `lastActiveAt` for nobody else, and a session without one is
   classified by its seats in the database (once per person per run).

   Better Auth rate-limits its sign-in endpoint (three per ten seconds per address in a
   production build). The helper honours `X-Retry-After` and waits rather than failing:
   the limit is the product working, and a journey that trips it is a journey that signs in
   too eagerly, not a reason to switch the limit off.

   The cache is invalidated by `resetWalkthroughDatabase()` (e2e/fixtures/db.ts): a reset
   truncates `auth.session`, and a storage state that names a deleted session is a signed-out
   browser that looks signed in.

   TWO PASSWORDS (FREE-STACK P8, 19 Oct 2026). The T&E staff and regulator seats have their own
   seed password (SEED_STAFF_PASSWORD, db/seed/passwords.ts). On this machine the seed gives them
   the customers' one unless the shell names another, and so does `passwordFor` here: with
   neither SEED_PASSWORD nor SEED_STAFF_PASSWORD set — the e2e run as it has always been — every
   seat signs in with PASSWORD, as before. */
import 'dotenv/config'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, request, type APIRequestContext, type BrowserContext } from '@playwright/test'
import postgres from 'postgres'

import { addressHoldsStaffPassword } from '../../db/seed/demo-set'
import { SHORT_SESSION_ORG_TYPES } from '../../lib/auth/roles'
import { IDLE_MS, ABSOLUTE_MS, isoMs } from '../../lib/auth/session-limits'
import { SystemClock } from '../../lib/clock'

/** The demo password every seeded customer, provider and index seat shares (db/seed/passwords.ts, the local
 *  default; `.env.example` documents SEED_PASSWORD). */
export const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')

/** The T&E staff and regulator seats' password: SEED_STAFF_PASSWORD when the shell names one, else PASSWORD — the
 *  seed's own rule on this machine (db/seed/passwords.ts). */
export const STAFF_PASSWORD = (process.env.SEED_STAFF_PASSWORD ?? '').trim() || PASSWORD

/** The password `email` signs in with: the staff one for an address of the T&E staff or the regulator. */
export function passwordFor(email: string): string {
  return addressHoldsStaffPassword(email) ? STAFF_PASSWORD : PASSWORD
}
export const AUTH_DIR = join(__dirname, '.auth')

/** The base URL every helper talks to — the same origin Better Auth checks against. */
export function baseURL(): string {
  return process.env.E2E_BASE_URL ?? 'http://localhost:3100'
}

const LOGIN = /^\/(en|tr)\/login\/?$/
const MFA = /^\/(en|tr)\/mfa\/?$/

class HttpSignInClosed extends Error {}

function twoStepOn(email: string): Error {
  return new Error(
    `e2e/fixtures/auth: ${email} has two-step sign-in on, so a password alone gives no session. ` +
      'Clear it (auth.two_factor + auth."user".two_factor_enabled) in the journey that turned it on, or finish the /mfa step there.',
  )
}

/** Door 1: Better Auth's password sign-in over HTTP. Throws `HttpSignInClosed` on a 404. */
async function postSignIn(api: APIRequestContext, email: string): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await api.post('/api/auth/sign-in/email', {
      data: { email, password: passwordFor(email) },
      headers: { Origin: baseURL() },
    })
    if (res.status() === 404) throw new HttpSignInClosed()
    if (res.status() === 429) {
      const wait = Number(res.headers()['x-retry-after'] ?? '3')
      await new Promise((r) => setTimeout(r, (Number.isFinite(wait) && wait > 0 ? wait : 3) * 1000 + 250))
      continue
    }
    if (!res.ok()) throw new Error(`e2e/fixtures/auth: sign-in for ${email} answered ${res.status()}: ${(await res.text()).slice(0, 200)}`)
    const body = (await res.json().catch(() => null)) as { twoFactorRedirect?: unknown } | null
    if (body?.twoFactorRedirect === true) throw twoStepOn(email)
    return
  }
  throw new Error(`e2e/fixtures/auth: sign-in for ${email} stayed rate-limited`)
}

/** Door 2: the login form, in a page of `context` — what production does. Returns once
 *  Better Auth reports the session the action set. */
async function formSignIn(context: BrowserContext, email: string): Promise<void> {
  const page = await context.newPage()
  try {
    await page.goto(new URL('/en/login', baseURL()).toString(), { waitUntil: 'load' })
    const form = page.locator('form', { has: page.locator('input[name="password"]') })
    await form.locator('input[name="email"]').fill(email)
    await form.locator('input[name="password"]').fill(passwordFor(email))
    await form.locator('button[type="submit"]').click()
    for (let waited = 0; waited < 30_000; waited += 250) {
      if (MFA.test(new URL(page.url()).pathname)) throw twoStepOn(email)
      if (await liveSession(context.request)) return
      await page.waitForTimeout(250)
    }
    const where = new URL(page.url()).pathname
    const said = LOGIN.test(where) ? ((await page.getByRole('alert').first().textContent({ timeout: 1_000 }).catch(() => null)) ?? '').trim() : ''
    throw new Error(`e2e/fixtures/auth: the login form never signed ${email} in (at ${where}${said ? `; the page says: ${said}` : ''})`)
  } finally {
    await page.close()
  }
}

// ── is the session live? ──────────────────────────────────────────────────────────────

/** The margin kept for the request that follows the check. */
const MARGIN_MS = 2 * 60 * 1000

/** Who holds a short-session seat, per person, once per run (seats do not move mid-run). */
const shortSeat = new Map<string, boolean>()

async function holdsShortSessionSeat(userId: string): Promise<boolean> {
  const known = shortSeat.get(userId)
  if (known !== undefined) return known
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('e2e/fixtures/auth: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    const found = await sql<{ short: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id
         WHERE m.user_id = ${userId}::uuid AND t.org_type::text = ANY(${[...SHORT_SESSION_ORG_TYPES]}::text[])
      ) AS short`
    const short = found[0]?.short === true
    shortSeat.set(userId, short)
    return short
  } finally {
    await sql.end({ timeout: 5 })
  }
}

type SessionBody = { session?: { createdAt?: unknown; lastActiveAt?: unknown } | null; user?: { id?: unknown } | null } | null

/** True when the context's cookies name a session the APPLICATION will still honour: Better
 *  Auth has the row, and — for a staff, index or regulator seat — SEC-035's idle and absolute
 *  limits have not run out (see the header). */
async function liveSession(api: APIRequestContext): Promise<boolean> {
  const text = (await (await api.get('/api/auth/get-session')).text()).trim()
  if (text === '' || text === 'null') return false
  let body: SessionBody
  try {
    body = JSON.parse(text) as SessionBody
  } catch {
    return false
  }
  if (!body?.session) return false
  const created = isoMs(typeof body.session.createdAt === 'string' ? body.session.createdAt : null)
  const lastActive = isoMs(typeof body.session.lastActiveAt === 'string' ? body.session.lastActiveAt : null)
  const now = new SystemClock().now().getTime()
  const since = (at: number | null) => (at === null ? 0 : now - at)
  const outlived = since(created) >= ABSOLUTE_MS - MARGIN_MS || since(lastActive ?? created) >= IDLE_MS - MARGIN_MS
  if (!outlived) return true
  // `lastActiveAt` is written only for short-session seats; without it, ask who this is.
  if (lastActive !== null) return false
  const userId = typeof body.user?.id === 'string' ? body.user.id : null
  return userId === null ? false : !(await holdsShortSessionSeat(userId))
}

/** True when the context's cookies name a live session (Better Auth answers `null` otherwise;
 *  a staff, index or regulator session past SEC-035's limits counts as ended). */
export async function hasSession(api: APIRequestContext): Promise<boolean> {
  return liveSession(api)
}

// ── the two helpers the journeys use ───────────────────────────────────────────────────

/** Sign `email` in inside an existing browser context (its cookies are replaced). */
export async function signInAs(context: BrowserContext, email: string): Promise<void> {
  await context.clearCookies()
  try {
    await postSignIn(context.request, email)
  } catch (e) {
    if (!(e instanceof HttpSignInClosed)) throw e
    await formSignIn(context, email)
  }
}

/** A storage-state file for `email`, minted once per run. With `verify`, a cached file whose
 *  session is no longer live (another journey reset the database, or SEC-035 ended it) is
 *  re-minted. */
export async function storageStateFor(email: string, opts: { verify?: boolean } = {}): Promise<string> {
  const file = join(AUTH_DIR, `${email}.json`)
  if (existsSync(file) && opts.verify) {
    const probe = await request.newContext({ baseURL: baseURL(), storageState: file })
    try {
      if (!(await hasSession(probe))) rmSync(file, { force: true })
    } finally {
      await probe.dispose()
    }
  }
  if (existsSync(file)) return file
  mkdirSync(AUTH_DIR, { recursive: true })
  if (!existsSync(join(AUTH_DIR, '.gitignore'))) writeFileSync(join(AUTH_DIR, '.gitignore'), '*\n')
  const api = await request.newContext({ baseURL: baseURL() })
  try {
    await postSignIn(api, email)
    await api.storageState({ path: file })
    return file
  } catch (e) {
    if (!(e instanceof HttpSignInClosed)) throw e
  } finally {
    await api.dispose()
  }
  // Door 2: the fast door is shut in this build — sign in through the form, in a browser.
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ baseURL: baseURL() })
    await formSignIn(context, email)
    await context.storageState({ path: file })
  } finally {
    await browser.close()
  }
  return file
}

/** Forget every cached session (called after a database reset). */
export function clearStorageStates(): void {
  rmSync(AUTH_DIR, { recursive: true, force: true })
}
