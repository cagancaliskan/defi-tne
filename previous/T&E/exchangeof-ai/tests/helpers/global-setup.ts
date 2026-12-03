/* vitest globalSetup for `pnpm test:db`.

   One Postgres for the whole run (the compose container, already up), one TEMPLATE
   database migrated once, and a clone per test file. Cloning is ~40 ms and gives every
   file a pristine schema with the 0014 rule seeds in it, which matters here more than
   usual: half of these tests are about constraints firing, and a test that leaves a half
   written listing behind would make the next one lie.

   The project database (`exchangeof_ai`) is NEVER touched — it belongs to the founder's
   live preview and is shared across the build. Everything here lives in
   `exchangeof_ai_tpl` and `exchangeof_ai_t_<file>`. */
import 'dotenv/config'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'
import { migrate, superuserUrl, withDatabase } from '../../lib/db/migrate'

export const TEMPLATE_DB = 'exchangeof_ai_tpl'
export const CLONE_PREFIX = 'exchangeof_ai_t_'

function root(): string {
  return process.cwd()
}

async function adminSql() {
  return postgres(withDatabase(superuserUrl(), 'postgres'), { max: 1, prepare: false, onnotice: () => {} })
}

async function dropDatabase(name: string): Promise<void> {
  const sql = await adminSql()
  try {
    await sql.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** Clones left by an interrupted run — never one another run is still connected to.
 *  (Wave-3 security fixer: dropping every clone on sight made two concurrent test runs
 *  kill each other. A clone with a live backend belongs to someone.) */
async function abandonedClones(): Promise<string[]> {
  const admin = await adminSql()
  try {
    return (
      await admin<{ datname: string }[]>`
        SELECT d.datname FROM pg_database d
         -- underscore is a LIKE wildcard: without ESCAPE, exchangeof_ai_t_% also matches
         -- the template exchangeof_ai_tpl, and teardown would drop the thing it keeps.
         WHERE d.datname LIKE ${CLONE_PREFIX.replace(/_/g, '\\_') + '%'} ESCAPE '\\'
           AND d.datname <> ${TEMPLATE_DB}
           AND NOT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE a.datname = d.datname)`
    ).map((r) => r.datname)
  } finally {
    await admin.end({ timeout: 5 })
  }
}

async function templateExists(): Promise<boolean> {
  const admin = await adminSql()
  try {
    return (await admin<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_database WHERE datname = ${TEMPLATE_DB}`)[0].n > 0
  } finally {
    await admin.end({ timeout: 5 })
  }
}

async function createTemplate(): Promise<number> {
  const create = await adminSql()
  try {
    await create.unsafe(`CREATE DATABASE "${TEMPLATE_DB}" TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'`)
    // The extensions the compose init script installs on a fresh volume; the template gets
    // them from the superuser here, then 0001 finds them already present.
    const tpl = postgres(withDatabase(superuserUrl(), TEMPLATE_DB), { max: 1, prepare: false, onnotice: () => {} })
    try {
      await tpl.unsafe(
        `CREATE EXTENSION IF NOT EXISTS btree_gist;
         CREATE EXTENSION IF NOT EXISTS pgcrypto;
         CREATE COLLATION IF NOT EXISTS tr_tr (provider = icu, locale = 'tr-TR');`,
      )
    } finally {
      await tpl.end({ timeout: 5 })
    }
  } finally {
    await create.end({ timeout: 5 })
  }

  const migrationsDir = join(root(), 'db', 'migrations')
  const count = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).length
  await migrate({
    migrationsDir,
    rolesPath: join(root(), 'db', 'roles.sql'),
    migratorUrl: withDatabase(process.env.DATABASE_MIGRATOR_URL as string, TEMPLATE_DB),
    log: () => {},
  })
  process.env.TEST_TEMPLATE_DB = TEMPLATE_DB
  return count
}

/** Build the migrated template if it is not there. Idempotent, and safe to call from a
 *  test file: `tests/actions/market-buyer/live-db.test.ts` runs the tests/db PATTERN under
 *  `pnpm test`, whose config has no globalSetup, so without this the file errors with
 *  "template database exchangeof_ai_tpl does not exist". */
export async function ensureTemplate(): Promise<void> {
  if (await templateExists()) {
    process.env.TEST_TEMPLATE_DB = TEMPLATE_DB
    return
  }
  await createTemplate()
}

export async function setup(): Promise<void> {
  if (!process.env.DATABASE_MIGRATOR_URL) {
    throw new Error(
      'tests/db: DATABASE_MIGRATOR_URL is not set. Copy .env.example to .env and run `pnpm db:up` first.',
    )
  }
  for (const s of await abandonedClones()) await dropDatabase(s)

  // `pnpm test:db` wants a template that matches the migrations on disk exactly, so it is
  // rebuilt rather than reused; a stray test file that only needs *a* template calls
  // ensureTemplate() instead.
  await dropDatabase(TEMPLATE_DB)
  const count = await createTemplate()
  console.log(`  tests/db: template ${TEMPLATE_DB} migrated (${count} migrations)`)
}

export async function teardown(): Promise<void> {
  // Only this run's leftovers, and only the clones: the template is left in place so a
  // later `pnpm test` (whose config has no globalSetup) can clone it, and so a concurrent
  // run is not left without one.
  for (const c of await abandonedClones()) await dropDatabase(c)
}
