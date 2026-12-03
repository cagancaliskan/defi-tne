/* The end-to-end run's own database (Round 3 · Stage 1, lane L4).

   The gate used to reset whatever DATABASE_* in `.env` named — the founder's preview
   database. It now has its own, `exchangeof_ai_e2e`, in the same container: the same
   cluster (so the same roles and extensions), a different database, so a gate run can no
   longer wipe what the founder is looking at.

   `E2E_DATABASE_URL` is the runtime door (app_login). The migrator, superuser and auth doors
   the reset and the fixtures need are `E2E_DATABASE_MIGRATOR_URL`, `E2E_DATABASE_SUPERUSER_URL`
   and `E2E_DATABASE_AUTH_URL`. Each defaults to its `.env` counterpart with the database name
   replaced by `exchangeof_ai_e2e`, so a plain `.env` needs no extra line.

   `applyE2eDatabase()` points the four ordinary variables at those URLs. It is idempotent
   (a name replaced twice is the same name), so playwright.config.ts can call it in the main
   process and again in every worker, and everything that inherits the environment — the
   production server the config starts, `pnpm db:reset`, `pnpm clock`, `pnpm jobs`, the
   fixtures' `readDb` — talks to the e2e database without knowing it. */
import { join } from 'node:path'
import postgres from 'postgres'
import { migrate } from '../../lib/db/migrate'

export const E2E_DATABASE = 'exchangeof_ai_e2e'

type Env = Record<string, string | undefined>

/** [the ordinary variable, the e2e override of it] */
const DOORS = [
  ['DATABASE_URL', 'E2E_DATABASE_URL'],
  ['DATABASE_MIGRATOR_URL', 'E2E_DATABASE_MIGRATOR_URL'],
  ['DATABASE_SUPERUSER_URL', 'E2E_DATABASE_SUPERUSER_URL'],
  ['DATABASE_AUTH_URL', 'E2E_DATABASE_AUTH_URL'],
] as const

/** The same connection string pointed at another database. */
export function withDatabaseName(url: string, database: string): string {
  const u = new URL(url)
  u.pathname = `/${database}`
  return u.toString()
}

/** The e2e URL for each door that has either an explicit override or a `.env` base. */
export function e2eUrls(env: Env = process.env): Partial<Record<(typeof DOORS)[number][0], string>> {
  const out: Partial<Record<(typeof DOORS)[number][0], string>> = {}
  for (const [name, override] of DOORS) {
    const explicit = env[override]
    const base = env[name]
    if (explicit) out[name] = explicit
    else if (base) out[name] = withDatabaseName(base, E2E_DATABASE)
  }
  return out
}

/** Point DATABASE_URL / _MIGRATOR_ / _SUPERUSER_ / _AUTH_ at the e2e database. */
export function applyE2eDatabase(env: Env = process.env): void {
  Object.assign(env, e2eUrls(env))
}

/** The database a URL names. */
export function databaseOf(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1))
}

/** Refuse to reset anything that is not an e2e database: a mis-set `E2E_DATABASE_*_URL`
 *  must not become a truncate of the preview database. */
export function assertE2eTarget(env: Env = process.env): void {
  for (const [name] of DOORS) {
    const url = env[name]
    if (!url) continue
    const db = databaseOf(url)
    if (!/_e2e$/.test(db)) {
      throw new Error(`e2e: ${name} names database "${db}", which is not an e2e database (its name must end in _e2e). Refusing to reset it.`)
    }
  }
}

/** `CREATE DATABASE exchangeof_ai_e2e` through the superuser, if it is missing, with the
 *  extensions the compose init script installs on exchangeof_ai (it runs only there), then
 *  the migrations when the schema is not there yet — db-reset deletes from
 *  `ops.schema_migration` before it migrates, which needs `ops` to exist.
 *  Returns true when it created the database. */
export async function ensureE2eDatabase(env: Env = process.env, log: (s: string) => void = () => {}): Promise<boolean> {
  const urls = e2eUrls(env)
  const superuser = urls.DATABASE_SUPERUSER_URL
  if (!superuser) throw new Error('e2e: DATABASE_SUPERUSER_URL (or E2E_DATABASE_SUPERUSER_URL) is not set (copy .env.example to .env).')
  const name = databaseOf(superuser)
  if (!/_e2e$/.test(name)) throw new Error(`e2e: refusing to create "${name}": an e2e database name must end in _e2e.`)

  const admin = postgres(withDatabaseName(superuser, 'postgres'), { max: 1, prepare: false, onnotice: () => {} })
  let created = false
  try {
    const found = await admin<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_database WHERE datname = ${name}`
    if (found[0].n === 0) {
      await admin.unsafe(`CREATE DATABASE "${name}" TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'`)
      created = true
      log(`  db:e2e:create: created ${name}`)
    }
  } finally {
    await admin.end({ timeout: 5 })
  }

  let migrated = false
  const db = postgres(superuser, { max: 1, prepare: false, onnotice: () => {} })
  try {
    await db.unsafe(
      `CREATE EXTENSION IF NOT EXISTS btree_gist;
       CREATE EXTENSION IF NOT EXISTS pgcrypto;
       CREATE COLLATION IF NOT EXISTS tr_tr (provider = icu, locale = 'tr-TR');`,
    )
    migrated = (await db<{ r: string | null }[]>`SELECT to_regclass('ops.schema_migration')::text AS r`)[0].r !== null
  } finally {
    await db.end({ timeout: 5 })
  }
  if (!migrated) {
    const migrator = urls.DATABASE_MIGRATOR_URL
    if (!migrator) throw new Error('e2e: DATABASE_MIGRATOR_URL (or E2E_DATABASE_MIGRATOR_URL) is not set (copy .env.example to .env).')
    await migrate({ migrationsDir: join(process.cwd(), 'db', 'migrations'), rolesPath: join(process.cwd(), 'db', 'roles.sql'), migratorUrl: migrator, log })
  }
  return created
}
