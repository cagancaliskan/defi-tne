/* WHICH DATABASE URL EACH ROLE CONNECTS WITH (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; CONNECT
   LIST row 1). Pure: no I/O, no import of the pools, so the unit tests, the scripts and lib/db/client.ts all ask it.

   Four connections, and each has one shape:

     runtime   app_login   the request path          POOLED   (Neon's PgBouncer endpoint, transaction mode — every query
                                                              runs inside withSession's transaction and `prepare: false`)
     auth      app_auth    Better Auth's own pool    POOLED
     migrator  app_migrator DDL, the seed, CI only   DIRECT   (DDL, advisory locks and session state need a real backend)
     admin     the owner   roles, extensions,        DIRECT   (DATABASE_ADMIN_URL on a hosted database; the compose
               (CREATEROLE) app.env per database               superuser stays the local path — lib/db/migrate.ts adminUrl)

   WHERE A URL COMES FROM.
     · Explicitly: DATABASE_URL, DATABASE_AUTH_URL, DATABASE_MIGRATOR_URL, DATABASE_ADMIN_URL. This is the local path
       (the Docker values in .env) and the hosted one alike.
     · Derived, for a Neon preview branch (`PGHOST*`): Neon's Vercel integration gives every preview deployment its own
       branch and writes PGHOST (pooled), PGHOST_UNPOOLED (direct) and PGDATABASE — and ALSO overwrites DATABASE_URL with
       the branch OWNER's credentials. The owner must never be the runtime connection, so on a Vercel preview
       (VERCEL_ENV=preview) the runtime, auth and migrator URLs are built from PGHOST* with the app's own role names and
       DB_PASSWORD_APP_{LOGIN,AUTH,MIGRATOR} (a branch keeps its parent's roles and their passwords), whatever DATABASE_URL
       says. Elsewhere PGHOST is used only when the explicit URL is missing — a developer's shell PGHOST never wins over
       .env.
   WHAT IS ALWAYS DONE TO THE URL.
     · Off loopback, `sslmode=verify-full` — whatever the URL said (`require` checks nothing about who answers;
       `disable` is a Docker-local value, docs/adr/0002-deviations.md). On 127.0.0.1 / localhost / ::1 the URL is left
       as written.
     · libpq-only parameters postgres.js would otherwise send to the server as startup settings (Neon's
       `channel_binding=require` is one; the server refuses an unknown one) are removed.
     · On a `*.neon.tech` host the endpoint is chosen by the role: `-pooler` for runtime and auth, without it for the
       migrator and the admin.
   WHAT IS REFUSED. In the hardened tiers and on a Vercel preview, a runtime URL whose user is not app_login, or an
   auth URL whose user is not app_auth (the integration's owner URL left in place is exactly that mistake), throws —
   naming the variable, never printing the URL. */
import { isHardened } from '@/lib/env/app-env'

type Env = Readonly<Record<string, string | undefined>>

export type DbConnection = 'runtime' | 'auth' | 'migrator' | 'admin'

/** The role each connection logs in as (the admin is whoever owns the database: not fixed). */
export const LOGIN_ROLE: Readonly<Record<Exclude<DbConnection, 'admin'>, string>> = {
  runtime: 'app_login',
  auth: 'app_auth',
  migrator: 'app_migrator',
}

/** The explicit variable per connection. */
export const URL_VARIABLE: Readonly<Record<DbConnection, string>> = {
  runtime: 'DATABASE_URL',
  auth: 'DATABASE_AUTH_URL',
  migrator: 'DATABASE_MIGRATOR_URL',
  admin: 'DATABASE_ADMIN_URL',
}

/** The password variable a derived URL uses (lib/db/migrate.ts applyRoles sets the same passwords). */
export const PASSWORD_VARIABLE: Readonly<Record<Exclude<DbConnection, 'admin'>, string>> = {
  runtime: 'DB_PASSWORD_APP_LOGIN',
  auth: 'DB_PASSWORD_APP_AUTH',
  migrator: 'DB_PASSWORD_APP_MIGRATOR',
}

const POOLED: Readonly<Record<DbConnection, boolean>> = { runtime: true, auth: true, migrator: false, admin: false }

/** Hosts on which the Docker-local database lives (the URL is then left exactly as written). */
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])

/** URL parameters libpq understands and postgres.js would forward to the server as startup settings. */
const LIBPQ_ONLY = ['channel_binding', 'sslrootcert', 'sslcert', 'sslkey', 'sslcrl', 'sslpassword', 'gssencmode', 'requiressl', 'krbsrvname']

export class DatabaseUrlError extends Error {
  readonly code = 'database_url_refused'
  constructor(
    readonly variable: string,
    readonly reason: 'missing' | 'not_a_url' | 'wrong_role' | 'missing_password',
    detail: string,
  ) {
    super(`lib/db/urls: ${variable} — ${detail}`)
    this.name = 'DatabaseUrlError'
  }
}

function value(env: Env, name: string): string | undefined {
  const v = (env[name] ?? '').trim()
  return v === '' ? undefined : v
}

export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK.has(hostname)
}

/** A Neon endpoint host: `ep-<name>-<id>[-pooler].<region>.aws.neon.tech`. */
export function isNeonHost(hostname: string): boolean {
  return /^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(hostname)
}

/** The pooled (PgBouncer) or the direct endpoint of a Neon host; any other host is returned unchanged. */
export function neonEndpoint(hostname: string, pooled: boolean): string {
  if (!isNeonHost(hostname)) return hostname
  const [first, ...rest] = hostname.split('.')
  const bare = first!.replace(/-pooler$/, '')
  return [pooled ? `${bare}-pooler` : bare, ...rest].join('.')
}

/** True on a Vercel preview deployment (Neon branch per deployment, owner URL in DATABASE_URL). */
export function isVercelPreview(env: Env = process.env): boolean {
  return value(env, 'VERCEL_ENV') === 'preview'
}

/**
 * Normalise a URL for one connection: verify-full off loopback, libpq-only parameters removed, the Neon endpoint the
 * connection needs. The URL's user, password and database are untouched. Throws `not_a_url` naming `variable`.
 */
export function normaliseDatabaseUrl(raw: string, connection: DbConnection, variable: string = URL_VARIABLE[connection]): string {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw new DatabaseUrlError(variable, 'not_a_url', 'is not a postgres:// URL')
  }
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') throw new DatabaseUrlError(variable, 'not_a_url', 'is not a postgres:// URL')
  if (isLoopbackHost(u.hostname)) return raw
  u.hostname = neonEndpoint(u.hostname, POOLED[connection])
  for (const p of LIBPQ_ONLY) u.searchParams.delete(p)
  u.searchParams.delete('ssl')
  u.searchParams.set('sslmode', 'verify-full')
  return u.toString()
}

/** The user a URL logs in as (decoded), or undefined when it names none. */
export function userOf(url: string): string | undefined {
  try {
    const name = decodeURIComponent(new URL(url).username)
    return name === '' ? undefined : name
  } catch {
    return undefined
  }
}

/** A URL built from the Neon branch variables, or undefined when PGHOST (or the role's password) is missing. */
function derivedFromPgHost(connection: Exclude<DbConnection, 'admin'>, env: Env): string | undefined {
  const pooledHost = value(env, 'PGHOST')
  if (!pooledHost) return undefined
  const host = POOLED[connection] ? pooledHost : (value(env, 'PGHOST_UNPOOLED') ?? neonEndpoint(pooledHost, false))
  const database = value(env, 'PGDATABASE') ?? 'neondb'
  const password = value(env, PASSWORD_VARIABLE[connection])
  if (!password) throw new DatabaseUrlError(PASSWORD_VARIABLE[connection], 'missing_password', `is needed to reach the Neon branch named by PGHOST as ${LOGIN_ROLE[connection]}`)
  const u = new URL('postgres://placeholder/')
  u.hostname = host
  u.username = LOGIN_ROLE[connection]
  u.password = password
  u.pathname = `/${database}`
  return u.toString()
}

export type ResolvedUrl = { url: string; source: 'explicit' | 'neon_branch' }

/**
 * The URL one connection uses, or undefined when nothing names it. Never logs the URL. Throws DatabaseUrlError when a
 * derived URL lacks its password, or (hardened tiers and Vercel previews) when the runtime or auth URL logs in as the
 * wrong role.
 */
export function resolveDatabaseUrl(connection: DbConnection, env: Env = process.env): ResolvedUrl | undefined {
  const variable = URL_VARIABLE[connection]
  const preview = isVercelPreview(env)
  let resolved: ResolvedUrl | undefined
  if (connection !== 'admin' && preview && value(env, 'PGHOST')) {
    resolved = { url: derivedFromPgHost(connection, env)!, source: 'neon_branch' }
  } else {
    const explicit = value(env, variable)
    if (explicit) resolved = { url: explicit, source: 'explicit' }
    else if (connection !== 'admin') {
      const derived = derivedFromPgHost(connection, env)
      if (derived) resolved = { url: derived, source: 'neon_branch' }
    }
  }
  if (!resolved) return undefined
  const url = normaliseDatabaseUrl(resolved.url, connection, variable)
  if ((connection === 'runtime' || connection === 'auth') && (isHardened(env) || preview)) {
    const user = userOf(url)
    if (user !== LOGIN_ROLE[connection]) {
      throw new DatabaseUrlError(variable, 'wrong_role', `must log in as ${LOGIN_ROLE[connection]} in this tier (it names another role); the owner is never a runtime connection`)
    }
  }
  return { url, source: resolved.source }
}

/** The URL one connection uses; throws `missing` naming the variable when nothing names it. */
export function databaseUrl(connection: DbConnection, env: Env = process.env): string {
  const r = resolveDatabaseUrl(connection, env)
  if (!r) {
    throw new DatabaseUrlError(URL_VARIABLE[connection], 'missing', 'is not set — copy .env.example to .env and run `pnpm db:up`.')
  }
  return r.url
}

/* ── pool sizes and Fluid compute ─────────────────────────────────────────────────────────────────────────────────
   DB_POOL_MAX caps the runtime pool (default 10, as before); Better Auth's pool is half of it, at most 5; the
   migrator's is 3. On Vercel (VERCEL=1) a function instance is frozen between requests, and an idle socket it holds
   when frozen is cut by the pooler — so idle connections are released after 5 s instead of 20 s, and no connection
   lives longer than 5 minutes. This is what the plan's `attachDatabasePool` (ADR-0017 §3 decision 13) becomes for
   postgres.js: `@vercel/functions` attachDatabasePool releases a pool's idle clients before the instance suspends, but
   it works by hooking the pool's events, and the pools it supports (its reference, 12 Oct 2026: pg, mysql2, mariadb,
   mongodb, ioredis, cassandra-driver) are all event-emitting client pools. postgres.js's `sql` handle emits nothing to
   hook, so the package would attach to nothing; it is not installed, and the short idle timeout and the lifetime cap do
   the releasing instead. Orchestrator decision, pending the founder's line. */
export type PoolOptions = { max: number; idle_timeout: number; max_lifetime: number | null }

export function poolMax(env: Env = process.env): number {
  const raw = value(env, 'DB_POOL_MAX')
  if (raw === undefined) return 10
  const n = Number.parseInt(raw, 10)
  if (!/^\d+$/.test(raw) || n < 1 || n > 100) throw new DatabaseUrlError('DB_POOL_MAX', 'not_a_url', 'must be a whole number from 1 to 100')
  return n
}

export function poolOptions(connection: DbConnection, env: Env = process.env): PoolOptions {
  const max = connection === 'runtime' ? poolMax(env) : connection === 'auth' ? Math.max(1, Math.min(5, Math.ceil(poolMax(env) / 2))) : connection === 'migrator' ? 3 : 1
  const vercel = value(env, 'VERCEL') === '1'
  return { max, idle_timeout: vercel ? 5 : 20, max_lifetime: vercel ? 300 : null }
}
