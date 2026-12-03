/* A production database carries no mock schema (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13; plan
   "PART 3", Tests: "mock schema dropped on a clone with app.env=production"; P3-STAGE-A-SPEC "What stage A must NOT do":
   the mock schema is dropped only on the production bootstrap path).

     1  A FRESH database bootstrapped as production (scripts/db-bootstrap.ts): `app.env = production` is set on the
        database BEFORE the first migration, so every migration runs in its tier, the 1201/1203/1204/1205/1206 guards
        drop the mock schema as they go, and every migration still applies — nothing later in the history needs a mock
        table. A new session reads app.env = production, and core.current_env() says so.
     2  A clone of the dev-migrated template (the mock schema present: migrated before it was told its tier),
        bootstrapped as production: nothing left to migrate, and the bootstrap drops the mock schema itself.
     3  The same clone shape bootstrapped as STAGING keeps the mock schema (staging may run an explicit mock) and reads
        app.env = staging.

   Every database here is a clone or a fresh database under the test prefix; the founder's databases are never touched. */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, describe, expect, it } from 'vitest'

import { bootstrapDatabase } from '../../scripts/db-bootstrap'
import { superuserUrl, withDatabase } from '../../lib/db/migrate'
import { testDatabase } from '../helpers/db'
import { CLONE_PREFIX } from '../helpers/global-setup'

const files = readdirSync(join(process.cwd(), 'db', 'migrations')).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort()
const FRESH = `${CLONE_PREFIX}prod_fresh_${process.pid}`
const quiet = () => {}

function conn(url: string) {
  return postgres(url, { max: 1, prepare: false, onnotice: () => {} })
}

async function admin<T>(database: string, fn: (sql: ReturnType<typeof conn>) => Promise<T>): Promise<T> {
  const sql = conn(withDatabase(superuserUrl(), database))
  try {
    return await fn(sql)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

async function facts(migratorUrl: string) {
  const sql = conn(migratorUrl)
  try {
    const [r] = await sql<{ mock: boolean; env: string | null; current_env: string; applied: number }[]>`
      SELECT to_regnamespace('mock') IS NOT NULL AS mock,
             nullif(current_setting('app.env', true), '') AS env,
             core.current_env() AS current_env,
             (SELECT count(*)::int FROM ops.schema_migration) AS applied`
    return r!
  } finally {
    await sql.end({ timeout: 5 })
  }
}

const prodClone = testDatabase('prod_bootstrap')
const stagingClone = testDatabase('staging_bootstrap')

afterAll(async () => {
  await admin('postgres', (sql) => sql.unsafe(`DROP DATABASE IF EXISTS "${FRESH}" WITH (FORCE)`))
}, 60_000)

describe('1 · a fresh database bootstrapped as production', () => {
  it('migrates every file in the production tier and ends with no mock schema', async () => {
    await admin('postgres', async (sql) => {
      await sql.unsafe(`DROP DATABASE IF EXISTS "${FRESH}" WITH (FORCE)`)
      await sql.unsafe(`CREATE DATABASE "${FRESH}" TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'`)
    })
    const migratorUrl = withDatabase(process.env.DATABASE_MIGRATOR_URL as string, FRESH)
    const report = await bootstrapDatabase({ tier: 'production', migratorUrl, log: quiet })
    expect(report).toMatchObject({ tier: 'production', database: FRESH, appEnv: 'production', applied: files.length, head: files[files.length - 1], mockSchema: 'absent' })
    expect(await facts(migratorUrl)).toEqual({ mock: false, env: 'production', current_env: 'production', applied: files.length })
    // The runtime's doors are there without the mock: 1019's three definers.
    const fns = await admin(FRESH, (sql) => sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_proc WHERE oid IN ('ops.refresh_all()'::regprocedure, 'ops.retention_purge(jsonb)'::regprocedure, 'ops.migration_head()'::regprocedure) AND prosecdef`)
    expect(fns[0]!.n).toBe(3)
  }, 300_000)

  it('a second bootstrap changes nothing (idempotent)', async () => {
    const migratorUrl = withDatabase(process.env.DATABASE_MIGRATOR_URL as string, FRESH)
    const report = await bootstrapDatabase({ tier: 'production', migratorUrl, log: quiet })
    expect(report).toMatchObject({ applied: files.length, mockSchema: 'absent', appEnv: 'production' })
  }, 120_000)
})

describe('2 · a clone migrated as dev, then bootstrapped as production', () => {
  it('had the mock schema, and the bootstrap drops it', async () => {
    const migratorUrl = withDatabase(process.env.DATABASE_MIGRATOR_URL as string, prodClone.name)
    expect((await facts(migratorUrl)).mock).toBe(true)
    const report = await bootstrapDatabase({ tier: 'production', migratorUrl, log: quiet })
    expect(report).toMatchObject({ appEnv: 'production', applied: files.length, mockSchema: 'dropped' })
    expect(await facts(migratorUrl)).toMatchObject({ mock: false, env: 'production', current_env: 'production' })
  }, 120_000)
})

describe('3 · staging keeps its mock schema', () => {
  it('reads app.env = staging and leaves the mock schema where it is', async () => {
    const migratorUrl = withDatabase(process.env.DATABASE_MIGRATOR_URL as string, stagingClone.name)
    const report = await bootstrapDatabase({ tier: 'staging', migratorUrl, log: quiet })
    expect(report).toMatchObject({ appEnv: 'staging', mockSchema: 'present' })
    expect(await facts(migratorUrl)).toMatchObject({ mock: true, env: 'staging', current_env: 'staging' })
  }, 120_000)
})
