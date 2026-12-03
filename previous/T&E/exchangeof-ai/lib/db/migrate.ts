/* The migration runner. Hand-written SQL is the truth (Drizzle mirrors it for typed reads;
   drizzle-kit is never allowed to `push`), so this is deliberately small and strict:

     1. Apply `db/roles.sql` as the superuser, idempotently. docker-compose mounts that
        file into /docker-entrypoint-initdb.d, but the init mount only runs on a FRESH
        volume — on an existing one the roles would silently not exist. Applying it here
        too makes `pnpm db:migrate` sufficient on its own. It is applied AGAIN after step 3:
        its last switch (app_login stops inheriting, SEC-055) waits for a migration's policies.
     2. Ensure `ops.schema_migration(filename, sha256, applied_at)` exists.
     3. Apply every `db/migrations/NNNN_*.sql` not yet recorded, in filename order, each in
        its own transaction, as app_migrator.

   A file whose sha256 differs from the recorded one is a CHANGED applied migration: that
   is an error, not a re-run. Migrations are numbered by owner range (00xx P1 · 01xx P2 ·
   02xx–11xx wave 2 · 12xx P4 · 13xx Q-platform) so packages never collide.

   THE ADMIN CONNECTION AND THE ROLE PASSWORDS (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13).
   `db/roles.sql` names no password any more. `applyRoles` runs it over the ADMIN connection and then sets the three
   login roles' passwords itself (`setRolePasswords`): DB_PASSWORD_APP_LOGIN / _AUTH / _MIGRATOR, each sent as a
   SCRAM-SHA-256 verifier computed here, so the plain text never reaches the server or its statement log. Where the
   admin connection is a loopback database and a variable is unset, the password is the role name, as it always was for
   the Docker-local database; anywhere else a missing or weak one (under 32 characters, a published placeholder, or
   containing the role's own name) is refused, by name, before any statement runs.
   The admin connection is, in order: DATABASE_SUPERUSER_URL (the local path, unchanged); DATABASE_ADMIN_URL (the hosted
   path: Neon's database owner, CREATEROLE but not a superuser) when the target is on the same server; the compose
   superuser swapped into the migrator URL on a loopback host only (SEC-048). */
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'

import { isWeakSecret } from '../env/secret'
import { isNeonHost, neonEndpoint, normaliseDatabaseUrl } from './urls'

export interface MigrationResult {
  applied: string[]
  skipped: string[]
  roles: 'applied'
}

const MIGRATION_RE = /^\d{4}_[a-z0-9_]+\.sql$/

export function migrationFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => MIGRATION_RE.test(f))
    .sort()
}

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** Hosts on which the compose superuser (postgres/postgres) may be assumed. */
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])

export function isLoopbackUrl(url: string): boolean {
  return LOOPBACK.has(new URL(url).hostname)
}

/** The trimmed value of a variable, or undefined when it is unset or empty (`.env.example` ships empty values). */
function envValue(name: string): string | undefined {
  const v = (process.env[name] ?? '').trim()
  return v === '' ? undefined : v
}

/** Two URLs on the same database server (a Neon endpoint's pooled and direct hosts count as one). */
function sameServer(a: string, b: string): boolean {
  const ua = new URL(a)
  const ub = new URL(b)
  return neonEndpoint(ua.hostname, false) === neonEndpoint(ub.hostname, false) && (ua.port || '5432') === (ub.port || '5432')
}

/**
 * The ADMIN URL: the connection that creates roles, sets their passwords, installs extensions and sets `app.env` on a
 * database. `db/roles.sql` creates roles, which app_migrator may not do, so this one privileged step needs it.
 *
 *   · DATABASE_SUPERUSER_URL, when set, is the answer — pointed at `base`'s database when a base is given (the test
 *     template clone). The local path, unchanged.
 *   · DATABASE_ADMIN_URL (the hosted path: Neon's database owner, CREATEROLE, not a superuser) when it names the same
 *     server as the target — pointed at `base`'s database likewise, with `sslmode=verify-full` off loopback.
 *   · Otherwise the compose superuser (postgres/postgres) is swapped into DATABASE_MIGRATOR_URL — but ONLY on a loopback
 *     host (SECURITY-R1 SEC-048). Aimed at any other host, guessing the default superuser password is not a fallback, it
 *     is a credential attempt against somebody's server; it refuses and names the variables to set.
 */
export function adminUrl(base?: string): string {
  const explicit = envValue('DATABASE_SUPERUSER_URL')
  if (explicit) return base ? withDatabase(explicit, new URL(base).pathname.slice(1)) : explicit
  const from = base ?? envValue('DATABASE_MIGRATOR_URL')
  const admin = envValue('DATABASE_ADMIN_URL')
  if (admin && (!from || sameServer(admin, from))) {
    const pointed = base ? withDatabase(admin, new URL(base).pathname.slice(1)) : admin
    return normaliseDatabaseUrl(pointed, 'admin')
  }
  if (!from) throw new Error('migrate: none of DATABASE_SUPERUSER_URL, DATABASE_ADMIN_URL or DATABASE_MIGRATOR_URL is set.')
  if (!isLoopbackUrl(from)) {
    throw new Error(
      `migrate: neither DATABASE_SUPERUSER_URL nor a DATABASE_ADMIN_URL on the same server is set, and ${new URL(from).hostname} is not a loopback host. ` +
        'The compose superuser (postgres/postgres) is only assumed on 127.0.0.1 / localhost; set DATABASE_ADMIN_URL (the hosted database owner).',
    )
  }
  const u = new URL(from)
  u.username = 'postgres'
  u.password = 'postgres'
  return u.toString()
}

/** The name every existing caller uses (tests/helpers/db.ts, global-setup, scripts): the admin URL. */
export const superuserUrl = adminUrl

/** The same connection string pointed at a different database — the test template clone. */
export function withDatabase(url: string, database: string): string {
  const u = new URL(url)
  u.pathname = `/${database}`
  return u.toString()
}

/* ── the role passwords ─────────────────────────────────────────────────────────────────────────────────────────── */

/** The three login roles and the variable each one's password comes from. */
export const ROLE_PASSWORDS = [
  { role: 'app_login', variable: 'DB_PASSWORD_APP_LOGIN' },
  { role: 'app_auth', variable: 'DB_PASSWORD_APP_AUTH' },
  { role: 'app_migrator', variable: 'DB_PASSWORD_APP_MIGRATOR' },
] as const

export class WeakRolePasswordError extends Error {
  readonly code = 'role_password_refused'
  constructor(readonly variable: string, readonly reason: 'missing' | 'weak') {
    super(
      `migrate: ${variable} is ${reason === 'missing' ? 'not set' : 'too weak (under 32 characters, a published placeholder, or containing the role name)'} ` +
        'and the database is not on a loopback host. Generate one with: openssl rand -hex 32',
    )
    this.name = 'WeakRolePasswordError'
  }
}

/** A password a hosted database refuses: missing, under 32 characters, a published placeholder, or the role's name in it. */
export function isWeakRolePassword(role: string, password: string | undefined): boolean {
  if (isWeakSecret(password)) return true
  return (password as string).toLowerCase().includes(role.toLowerCase())
}

/**
 * The password each login role gets. On a loopback database an unset variable keeps the role name (the Docker-local
 * convention, `.env`'s URLs); a SET variable is used as given, weak or not, because a developer chose it. Anywhere else
 * every password must be set and strong. Pure; never returns a value it was not given except the loopback default.
 */
export function rolePasswords(loopback: boolean, env: Readonly<Record<string, string | undefined>> = process.env): { role: string; password: string }[] {
  return ROLE_PASSWORDS.map(({ role, variable }) => {
    const raw = (env[variable] ?? '').trim()
    const password = raw === '' ? undefined : raw
    if (loopback) return { role, password: password ?? role }
    if (!password) throw new WeakRolePasswordError(variable, 'missing')
    if (isWeakRolePassword(role, password)) throw new WeakRolePasswordError(variable, 'weak')
    return { role, password }
  })
}

const SCRAM_ITERATIONS = 4096

/**
 * PostgreSQL's stored SCRAM-SHA-256 verifier for a password (RFC 5802/7677; the shape `pg_authid.rolpassword` keeps):
 * `SCRAM-SHA-256$<iterations>:<salt>$<StoredKey>:<ServerKey>`. ALTER ROLE … PASSWORD accepts it as already hashed, so
 * the server never sees the plain text. A password outside printable ASCII is refused rather than SASLprep-normalised.
 */
export function scramVerifier(password: string, salt: Buffer = randomBytes(16), iterations: number = SCRAM_ITERATIONS): string {
  if (!/^[\x20-\x7e]+$/.test(password)) throw new Error('migrate: a role password must be printable ASCII (openssl rand -hex 32)')
  const salted = pbkdf2Sync(password, salt, iterations, 32, 'sha256')
  const clientKey = createHmac('sha256', salted).update('Client Key').digest()
  const storedKey = createHash('sha256').update(clientKey).digest()
  const serverKey = createHmac('sha256', salted).update('Server Key').digest()
  return `SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${storedKey.toString('base64')}:${serverKey.toString('base64')}`
}

const VERIFIER_RE = /^SCRAM-SHA-256\$\d+:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/

/**
 * The ALTER ROLE statements that set the three passwords (a verifier is base64 and `$:` only, so it is a safe literal).
 *
 * `plaintext`: a Neon database. Neon's proxy takes `ALTER ROLE … PASSWORD` itself and hands it to its control plane, which
 * refuses a verifier ("Neon only supports being given plaintext passwords", 400, the first hosted bootstrap, 20 Oct 2026).
 * There the password goes as a quoted literal over the verify-full connection (adminUrl), printable ASCII only, and the
 * hosted rules above have already refused a weak one.
 */
export function rolePasswordStatements(loopback: boolean, env: Readonly<Record<string, string | undefined>> = process.env, plaintext = false): string[] {
  return rolePasswords(loopback, env).map(({ role, password }) => {
    if (!/^[a-z_]+$/.test(role)) throw new Error('migrate: refusing an unexpected role name')
    if (plaintext) {
      if (!/^[\x20-\x7e]+$/.test(password)) throw new Error('migrate: a role password must be printable ASCII (openssl rand -hex 32)')
      return `ALTER ROLE ${role} PASSWORD '${password.replace(/'/g, "''")}'`
    }
    const v = scramVerifier(password)
    if (!VERIFIER_RE.test(v)) throw new Error('migrate: refusing an unexpected verifier')
    return `ALTER ROLE ${role} PASSWORD '${v}'`
  })
}

export async function applyRoles(rolesPath: string, log: (s: string) => void, url?: string): Promise<void> {
  const body = readFileSync(rolesPath, 'utf8')
  const target = superuserUrl(url)
  // Judged BEFORE anything runs: a weak password on a hosted database refuses the whole step.
  const passwords = rolePasswordStatements(isLoopbackUrl(target), process.env, isNeonHost(new URL(target).hostname))
  const su = postgres(target, { max: 1, prepare: false, onnotice: () => {} })
  try {
    await su.unsafe(body)
    for (const statement of passwords) await su.unsafe(statement)
    log('  roles: db/roles.sql applied (idempotent); login role passwords set')
  } finally {
    await su.end({ timeout: 5 })
  }
}

/** A hardened tier a run declares (`--tier` through the bootstrap, APP_TIER in the deploy job, else APP_ENV), or undefined. */
export function declaredTier(tier?: string): 'staging' | 'production' | undefined {
  const t = (tier ?? envValue('APP_TIER') ?? envValue('APP_ENV') ?? '').toLowerCase()
  return t === 'staging' || t === 'production' ? t : undefined
}

export async function migrate(opts: {
  migrationsDir: string
  rolesPath: string
  log?: (s: string) => void
  /** Override the target database (the test template clone). Defaults to DATABASE_MIGRATOR_URL. */
  migratorUrl?: string
  /** The tier this run migrates (the bootstrap passes its `--tier`); defaults to declaredTier(). */
  tier?: string
}): Promise<MigrationResult> {
  const log = opts.log ?? ((s: string) => console.log(s))
  await applyRoles(opts.rolesPath, log, opts.migratorUrl)

  const raw = opts.migratorUrl ?? envValue('DATABASE_MIGRATOR_URL')
  if (!raw) throw new Error('migrate: DATABASE_MIGRATOR_URL is not set.')
  // The direct endpoint with verify-full off loopback, libpq-only parameters removed (lib/db/urls.ts); a loopback URL as written.
  const url = normaliseDatabaseUrl(raw, 'migrator')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  const applied: string[] = []
  const skipped: string[] = []
  try {
    /* THE TIER EACH MIGRATION SEES (20 Oct 2026, the first hosted bootstrap). The 12xx guards drop the mock schema when
       `app.env = production`, and a database normally carries its tier itself (`ALTER DATABASE … SET app.env`, the
       bootstrap's step 2). A host whose owner is not a superuser refuses that setting (PG15+: "permission denied to set
       parameter", Neon), so there the run's declared tier is set inside each migration's own transaction instead. A
       database that does carry one must agree with the run: two tiers for one database is refused. A dev run (no hardened
       tier declared) is unchanged. */
    const tier = declaredTier(opts.tier)
    const [own] = await sql<{ v: string | null }[]>`SELECT nullif(current_setting('app.env', true), '') AS v`
    if (tier && own?.v && own.v !== tier) {
      throw new Error(`migrate: the database carries app.env = ${own.v} and this run declares ${tier}; one database has one tier.`)
    }
    const localTier = tier && !own?.v ? tier : undefined
    if (localTier) log(`  migrate: app.env = ${localTier} inside each migration (the database carries none: its owner may not set it)`)

    await sql.unsafe(`
      CREATE SCHEMA IF NOT EXISTS ops;
      CREATE TABLE IF NOT EXISTS ops.schema_migration (
        filename   text PRIMARY KEY,
        sha256     char(64) NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
    `)
    const recorded = new Map<string, string>(
      (await sql<{ filename: string; sha256: string }[]>`SELECT filename, sha256 FROM ops.schema_migration`).map((r) => [r.filename, r.sha256]),
    )

    for (const file of migrationFiles(opts.migrationsDir)) {
      const body = readFileSync(join(opts.migrationsDir, file), 'utf8')
      const hash = sha256(body)
      const was = recorded.get(file)
      if (was === hash) {
        skipped.push(file)
        continue
      }
      if (was && was !== hash) {
        throw new Error(
          `migrate: ${file} has already been applied but its contents changed (recorded ${was.slice(0, 12)}…, now ${hash.slice(0, 12)}…).\n` +
            '  Migrations are immutable once applied. Add a new numbered file, or `pnpm db:reset` on a throw-away database.',
        )
      }
      const started = performance.now()
      await sql.begin(async (tx) => {
        if (localTier) await tx`SELECT set_config('app.env', ${localTier}, true)`
        await tx.unsafe(body)
        await tx`INSERT INTO ops.schema_migration (filename, sha256) VALUES (${file}, ${hash})`
      })
      applied.push(file)
      log(`  migrate: ${file} (${Math.round(performance.now() - started)} ms)`)
    }
  } finally {
    await sql.end({ timeout: 5 })
  }
  if (!applied.length) log(`  migrate: up to date — ${skipped.length} migration${skipped.length === 1 ? '' : 's'} already applied`)
  // Once more, AFTER the migrations (SECURITY-R1 SEC-055): roles.sql switches app_login's
  // memberships to `WITH INHERIT FALSE, SET TRUE` only when 1202's policies exist in this
  // database, and on a fresh database they did not exist yet when it ran above.
  await applyRoles(opts.rolesPath, log, opts.migratorUrl)
  return { applied, skipped, roles: 'applied' }
}
