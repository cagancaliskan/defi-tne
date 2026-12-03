/* Per-file database helpers for `pnpm test:db`.

   `testDatabase('name')` clones the migrated template into its own database for the file and
   drops it afterwards, so a test can leave anything behind it likes.

   `asRole(role, tenantId)` is the important one: it opens a transaction on the app_login
   connection, does `SET LOCAL ROLE`, sets app.tenant_id / app.user_id / app.role / app.env,
   and runs the callback — the same four lines lib/db/withSession.ts runs in production.
   A test that asserts RLS must go through the same door the application does, or it is
   asserting something else. */
import 'dotenv/config'
import { afterAll, beforeAll } from 'vitest'
import postgres from 'postgres'
import { superuserUrl, withDatabase } from '../../lib/db/migrate'
import { CLONE_PREFIX, ensureTemplate, TEMPLATE_DB } from './global-setup'

export type Sql = ReturnType<typeof postgres>
export type RuntimeRole = 'app_tenant' | 'app_staff' | 'app_compliance' | 'app_index' | 'app_regulator'

export interface TestDb {
  name: string
  /** app_migrator: DDL, fixtures, and anything a policy would otherwise hide. */
  migrator: Sql
  /** app_login: the runtime connection. Only reachable through `as()`. */
  login: Sql
  /** postgres: for the handful of assertions that need to look at the cluster itself. */
  admin: Sql
  /** Run a callback in one transaction as `role`, with the session GUCs set. */
  as<T>(role: RuntimeRole, ctx: { tenantId?: string | null; userId?: string | null; roleSlug?: string | null; env?: string }, fn: (tx: Sql) => Promise<T>): Promise<T>
  /** Empty every table in the nine schemas, keeping the 0014 rule seeds out of the way. */
  truncateAll(): Promise<void>
}

let counter = 0

function conn(url: string, max = 3): Sql {
  return postgres(url, { max, prepare: false, onnotice: () => {} })
}

/* A CLONE KEEPS THE TEMPLATE'S DATABASE GRANTS (SECURITY-R2 SEC2-050). `CREATE DATABASE …
   TEMPLATE` copies the schemas and their grants but not the database's own ACL (`datacl`): a
   fresh clone starts from the default, in which PUBLIC holds TEMPORARY — exactly what db/roles.sql
   revokes on the template (SEC-056), because a runtime session with a temporary schema could
   shadow a name a SECURITY DEFINER function resolves. Every file's database is therefore given
   the template's database grants again, statement for statement from db/roles.sql, and asserted
   before any test in the file runs: a clone that still lets a runtime role make temporary objects
   fails the file's setup rather than passing tests on a looser database than production's. */
export const CLONE_DATABASE_GRANTS = (db: string): string[] => [
  `REVOKE TEMPORARY ON DATABASE "${db}" FROM PUBLIC`,
  `GRANT CREATE, CONNECT, TEMPORARY ON DATABASE "${db}" TO app_migrator`,
  `GRANT CONNECT ON DATABASE "${db}" TO app_login, app_auth`,
]

async function grantAsTemplate(admin: Sql, db: string): Promise<void> {
  for (const statement of CLONE_DATABASE_GRANTS(db)) await admin.unsafe(statement)
  const [r] = await admin<{ login_temp: boolean; auth_temp: boolean; public_temp: number }[]>`
    SELECT has_database_privilege('app_login', ${db}, 'TEMPORARY') AS login_temp,
           has_database_privilege('app_auth', ${db}, 'TEMPORARY') AS auth_temp,
           (SELECT count(*)::int FROM pg_database d, aclexplode(d.datacl) a
             WHERE d.datname = ${db} AND a.grantee = 0 AND a.privilege_type = 'TEMPORARY') AS public_temp`
  if (r.login_temp || r.auth_temp || r.public_temp !== 0) {
    throw new Error(`tests/helpers/db: clone ${db} still grants TEMPORARY beyond the migrator (SEC2-050): ${JSON.stringify(r)}`)
  }
}

/** Create a clone of the migrated template for this test file. Call at module top level.
 *  (Named `testDatabase`, not `useTestDb`: a `use` prefix makes ESLint's react-hooks rule
 *  treat it as a React hook and refuse the top-level call.) */
export function testDatabase(label: string): TestDb {
  const name = `${CLONE_PREFIX}${label.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_${++counter}`
  const state = {} as TestDb
  state.name = name

  beforeAll(async () => {
    // Under `pnpm test:db` globalSetup has already built it; under `pnpm test` (no
    // globalSetup) a file running this pattern would otherwise fail on a missing template.
    await ensureTemplate()
    const admin = conn(withDatabase(superuserUrl(), 'postgres'), 1)
    try {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
      await admin.unsafe(`CREATE DATABASE "${name}" TEMPLATE "${TEMPLATE_DB}"`)
      await grantAsTemplate(admin, name)
    } finally {
      await admin.end({ timeout: 5 })
    }
    state.migrator = conn(withDatabase(process.env.DATABASE_MIGRATOR_URL as string, name))
    state.login = conn(withDatabase(process.env.DATABASE_URL as string, name))
    state.admin = conn(withDatabase(superuserUrl(), name), 1)
  }, 60_000)

  afterAll(async () => {
    await Promise.allSettled([
      state.migrator?.end({ timeout: 5 }),
      state.login?.end({ timeout: 5 }),
      state.admin?.end({ timeout: 5 }),
    ])
    const admin = conn(withDatabase(superuserUrl(), 'postgres'), 1)
    try {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
    } finally {
      await admin.end({ timeout: 5 })
    }
  }, 60_000)

  state.as = (async (role: RuntimeRole, ctx: { tenantId?: string | null; userId?: string | null; roleSlug?: string | null; env?: string }, fn: (tx: Sql) => Promise<unknown>) => {
    return state.login.begin(async (tx) => {
      // The role name comes from the closed RuntimeRole union, never from a test string.
      await tx.unsafe(`SET LOCAL ROLE ${role}`)
      await tx`
        SELECT set_config('app.tenant_id', ${ctx.tenantId ?? ''}, true),
               set_config('app.user_id',   ${ctx.userId ?? ''}, true),
               set_config('app.role',      ${ctx.roleSlug ?? ''}, true),
               set_config('app.env',       ${ctx.env ?? 'test'}, true)
      `
      return fn(tx as unknown as Sql)
    })
  }) as TestDb['as']

  state.truncateAll = async function truncateAll() {
    const rows = await state.migrator<{ q: string }[]>`
      SELECT format('%I.%I', n.nspname, c.relname) AS q
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r'
         AND n.nspname IN ('auth','core','register','desk','market','index','compliance','ledger','ops')
         AND c.relname <> 'schema_migration'
    `
    if (!rows.length) return
    await state.migrator.unsafe(`TRUNCATE ${rows.map((r) => r.q).join(', ')} RESTART IDENTITY CASCADE`)
  }

  return state
}

/** The genesis hash of an audit chain: sha256 of the chain key, hex (ADR-05). */
export async function auditGenesis(db: TestDb, tenantId: string | null): Promise<string> {
  const [row] = await db.migrator<{ h: string }[]>`SELECT ops.audit_genesis(${tenantId}::uuid) AS h`
  return row.h
}
