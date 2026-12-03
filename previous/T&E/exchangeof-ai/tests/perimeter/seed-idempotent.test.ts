/* The walkthrough scenario is idempotent and builds from nothing (P6 build item 1).

   On a database of its own — never the founder's — this file:

     1. creates it from template0 and applies every migration from 0001 (the proof that the
        migration ledger surgery of wave 2 left nothing that only applies on top of an old
        database);
     2. runs `db/seed` in the `walkthrough` scenario, which ends in db/seed/walkthrough.ts and
        throws if a precondition of the 20-minute demo does not hold;
     3. counts every row in every table, runs the seed AGAIN one file at a time (`--only`, in
        dependency order), counting after each — the counts must not move, and a table that
        grows names the seed file that grew it;
     4. resolves every name in `CROSS_AREA_NAMES` (db/seed/ids.ts) to exactly one row — the
        catalogue that wins when two area seeds disagree;
     5. holds the demo set (round 3, Stage 3; db/seed/demo-set.ts): eight organisations, twenty
        seats, a Trader — and then runs the seed once more under `gate`, which must succeed and
        leave one seat for every role (the coverage seats, ALL_ROLES).

   Slow by nature (a full migrate and three full seeds, about three minutes), so it has its own
   timeout; it needs Postgres and is skipped without it. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, beforeAll, expect, it } from 'vitest'

import { readdirSync } from 'node:fs'

import { ALL_ROLES } from '../../lib/auth/roles'
import { DEMO_ORGS, DEMO_SEATS } from '../../db/seed/demo-set'
import { CROSS_AREA_NAMES, id } from '../../db/seed/ids'
import { orderSeedFiles } from '../../db/seed/index'
import { NOT_A_SEED_FILE } from '../../db/seed/registry'
import { describeDb, ROOT } from '../helpers/perimeter'

const DB = 'exchangeof_ai_perimeter_seed'

function urlFor(envName: string, database: string): string {
  const u = new URL(process.env[envName] as string)
  u.pathname = `/${database}`
  return u.toString()
}

function superuserUrl(database: string): string {
  if (process.env.DATABASE_SUPERUSER_URL) return urlFor('DATABASE_SUPERUSER_URL', database)
  const u = new URL(process.env.DATABASE_MIGRATOR_URL as string)
  u.username = 'postgres'
  u.password = 'postgres'
  u.pathname = `/${database}`
  return u.toString()
}

async function admin<T>(fn: (sql: ReturnType<typeof postgres>) => Promise<T>): Promise<T> {
  const sql = postgres(superuserUrl('postgres'), { max: 1, prepare: false, onnotice: () => {} })
  try {
    return await fn(sql)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** The seed runs in a child process pointed at the perimeter database: lib/db/client.ts
 *  caches its pools per process, so a seed in THIS process would reach the founder's DB. */
function runSeed(only?: string, scenario: 'walkthrough' | 'gate' = 'walkthrough'): string {
  return execFileSync('pnpm', ['exec', 'tsx', join('scripts', 'seed.ts'), `--scenario=${scenario}`, ...(only ? ['--only', only] : [])], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 600_000,
    env: {
      ...process.env,
      SEED_SCENARIO: scenario,
      DATABASE_URL: urlFor('DATABASE_URL', DB),
      DATABASE_MIGRATOR_URL: urlFor('DATABASE_MIGRATOR_URL', DB),
      DATABASE_AUTH_URL: urlFor('DATABASE_AUTH_URL', DB),
      DATABASE_SUPERUSER_URL: superuserUrl(DB),
    },
  })
}

async function rowCounts(): Promise<Record<string, number>> {
  const sql = postgres(superuserUrl(DB), { max: 1, prepare: false, onnotice: () => {} })
  try {
    const tables = await sql<{ q: string }[]>`
      SELECT format('%I.%I', n.nspname, c.relname) AS q FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r' AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'public') AND n.nspname NOT LIKE 'pg_%'
       ORDER BY 1`
    const out: Record<string, number> = {}
    for (const t of tables) out[t.q.replace(/"/g, '')] = Number((await sql.unsafe(`SELECT count(*)::text AS n FROM ${t.q}`))[0].n)
    return out
  } finally {
    await sql.end({ timeout: 5 })
  }
}

describeDb('the walkthrough scenario builds from nothing and re-runs without changing a row count', () => {
  let first: Record<string, number> = {}
  let second: Record<string, number> = {}
  let log = ''
  /** The second pass, one seed file at a time, so a row a file adds on re-run names the file. */
  const growth: string[] = []

  beforeAll(async () => {
    await admin(async (sql) => {
      await sql.unsafe(`DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`)
      await sql.unsafe(`CREATE DATABASE "${DB}" TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'`)
    })
    const ext = postgres(superuserUrl(DB), { max: 1, prepare: false, onnotice: () => {} })
    try {
      await ext.unsafe(`CREATE EXTENSION IF NOT EXISTS btree_gist; CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE COLLATION IF NOT EXISTS tr_tr (provider = icu, locale = 'tr-TR');`)
    } finally {
      await ext.end({ timeout: 5 })
    }
    const { migrate } = await import('../../lib/db/migrate')
    await migrate({ migrationsDir: join(ROOT, 'db', 'migrations'), rolesPath: join(ROOT, 'db', 'roles.sql'), migratorUrl: urlFor('DATABASE_MIGRATOR_URL', DB), log: () => {} })

    log = runSeed()
    first = await rowCounts()
    let before = first
    for (const name of orderSeedFiles(readdirSync(join(ROOT, 'db', 'seed')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, '')).filter((n) => !NOT_A_SEED_FILE.has(n)))) {
      log += runSeed(name)
      const after = await rowCounts()
      for (const t of Object.keys(after)) if (after[t] !== before[t]) growth.push(`db/seed/${name}.ts re-run: ${t} ${before[t]} → ${after[t]}`)
      before = after
    }
    second = before
  }, 1_500_000)

  afterAll(async () => {
    await admin((sql) => sql.unsafe(`DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`))
  }, 60_000)

  it('the walkthrough preconditions held on both runs (db/seed/walkthrough.ts)', () => {
    expect(log).not.toContain('FAIL')
    expect(log.match(/seed: walkthrough done/g)?.length ?? 0).toBe(2)
  })

  it('the scenario is the demo set: eight organisations, twenty seats, the rows the demo reads', () => {
    expect(first['core.tenant']).toBe(DEMO_ORGS.length)
    expect(first['auth.member']).toBe(DEMO_SEATS.length)
    // the twenty people and the one applicant waiting to join
    expect(first['auth.user']).toBe(DEMO_SEATS.length + 1)
    expect(first['core.department']).toBe(2)
    // the TR↔TR match and the Azure inbox item
    expect(first['market.slice']).toBe(2)
    expect(first['index.series_point']).toBeGreaterThan(0)
  })

  it('a second run leaves every table with the same row count', () => {
    const changed = Object.keys(second)
      .filter((t) => first[t] !== second[t])
      .map((t) => `${t}: ${first[t]} → ${second[t]}`)
    expect(changed).toEqual([])
  })

  it('no seed file adds a row when it runs again (the growth, named by file)', () => {
    expect(growth).toEqual([])
  })

  it('the demo set names one Trader at Northwind and a personal account at T1', async () => {
    const sql = postgres(superuserUrl(DB), { max: 1, prepare: false, onnotice: () => {} })
    try {
      const [r] = await sql<{ traders: number; personal: string | null }[]>`
        SELECT (SELECT count(*)::int FROM auth.member WHERE organization_id = ${id('tenant:northwind')} AND role = 'trader') AS traders,
               (SELECT kyb_tier::text FROM core.tenant WHERE id = ${id('tenant:personal-tr')} AND account_kind = 'personal') AS personal`
      expect(r).toEqual({ traders: 1, personal: 'T1' })
    } finally {
      await sql.end({ timeout: 5 })
    }
  })

  it('the gate scenario seeds on top and leaves one seat for every role', async () => {
    const out = runSeed(undefined, 'gate')
    expect(out).toContain('seed: walkthrough done')
    expect(out).not.toContain('FAIL')
    const sql = postgres(superuserUrl(DB), { max: 1, prepare: false, onnotice: () => {} })
    try {
      const seated = new Set((await sql<{ role: string }[]>`SELECT DISTINCT role FROM auth.member`).map((r) => r.role))
      expect(ALL_ROLES.filter((r) => !seated.has(r))).toEqual([])
      const [n] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.member WHERE user_id IN (SELECT id FROM auth."user" WHERE email LIKE 'coverage-%')`
      expect(n.n).toBe(ALL_ROLES.length - new Set(DEMO_SEATS.map((p) => p.role)).size)
    } finally {
      await sql.end({ timeout: 5 })
    }
  }, 900_000)

  it('every cross-area seed name resolves to exactly one row', async () => {
    const sql = postgres(superuserUrl(DB), { max: 1, prepare: false, onnotice: () => {} })
    try {
      const missing: string[] = []
      for (const [name, table] of Object.entries(CROSS_AREA_NAMES)) {
        const n = Number((await sql.unsafe(`SELECT count(*)::text AS n FROM ${table} WHERE id = $1::uuid`, [id(name)]))[0].n)
        if (n !== 1) missing.push(`${name} → ${table} (${n})`)
      }
      expect(missing).toEqual([])
    } finally {
      await sql.end({ timeout: 5 })
    }
  })
})
