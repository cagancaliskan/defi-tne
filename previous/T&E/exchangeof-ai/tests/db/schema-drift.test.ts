/* The Drizzle mirror is a mirror, not a second source.

   Scope: the nine barrier schemas plus P4a's `mock` schema — every schema a migration in
   db/migrations creates. Three directions, all against information_schema:
     1. every table and column declared in lib/db/schema/*.ts exists, with a compatible type;
     2. every column of a mirrored table is declared (no silent omission);
     3. every BASE TABLE is mirrored (wave 2 added nine tables in 02xx–10xx that nobody
        mirrored — this direction is what would have caught them). Views are read through
        raw SQL and are not required; `ops.schema_migration` is the migrator's own ledger.
   Anything the mirror has invented, or the SQL has since changed, fails here rather than at
   runtime. */
import { getTableColumns, getTableName } from 'drizzle-orm'
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import * as schema from '../../lib/db/schema'
import { testDatabase } from '../helpers/db'

const db = testDatabase('schema-drift')

/** Every schema the migrations create (0001 the nine, 1201 `mock`). */
const OWNED = ['auth', 'core', 'register', 'desk', 'market', 'index', 'compliance', 'ledger', 'ops', 'mock'] as const

/** Base tables deliberately not mirrored, each with its reason. */
const UNMIRRORED: Record<string, string> = {
  'ops.schema_migration': "the migrator's own ledger (scripts/migrate.ts), never read by the app",
}

function mirrorTables(): { schema: string; table: string; columns: { name: string; sqlType: string }[] }[] {
  const out: { schema: string; table: string; columns: { name: string; sqlType: string }[] }[] = []
  for (const value of Object.values(schema as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    let config: ReturnType<typeof getTableConfig>
    try {
      config = getTableConfig(value as PgTable)
    } catch {
      continue
    }
    if (!config.schema || !(OWNED as readonly string[]).includes(config.schema)) continue
    const columns = Object.values(getTableColumns(value as PgTable)).map((c) => ({
      name: c.name,
      sqlType: c.getSQLType().toLowerCase(),
    }))
    out.push({ schema: config.schema, table: getTableName(value as PgTable), columns })
  }
  return out
}

/** information_schema's spelling vs Drizzle's. Only the family has to match. */
function family(t: string): string {
  const s = t.toLowerCase()
  if (s.startsWith('numeric')) return 'numeric'
  if (s.startsWith('character varying') || s.startsWith('varchar')) return 'varchar'
  if (s.startsWith('character') || s.startsWith('char')) return 'char'
  if (s.startsWith('timestamp')) return 'timestamp'
  if (s === 'bool' || s === 'boolean') return 'boolean'
  if (s === 'int4' || s === 'integer') return 'integer'
  if (s === 'int8' || s === 'bigint') return 'bigint'
  if (s.endsWith('[]') || s === 'array') return 'array'
  if (s === 'uuid' || s === 'jsonb' || s === 'date' || s === 'inet') return s
  // A schema-qualified enum is USER-DEFINED to information_schema and `core.org_type` to
  // Drizzle; both read back as a string, so they are the same family as text.
  return 'text'
}

describe('lib/db/schema mirrors the migrations', () => {
  it('declares at least one table for every schema in the barrier', async () => {
    const schemas = new Set(mirrorTables().map((t) => t.schema))
    for (const s of OWNED) {
      expect(schemas.has(s), `no Drizzle table for schema ${s}`).toBe(true)
    }
  })

  it('finds every mirrored table and column in information_schema, with a compatible type', async () => {
    const actual = await db.migrator<{ table_schema: string; table_name: string; column_name: string; data_type: string; udt_name: string }[]>`
      SELECT table_schema, table_name, column_name, data_type, udt_name
        FROM information_schema.columns
       WHERE table_schema = ANY(${[...OWNED]})
    `
    const byTable = new Map<string, Map<string, string>>()
    for (const c of actual) {
      const k = `${c.table_schema}.${c.table_name}`
      if (!byTable.has(k)) byTable.set(k, new Map())
      byTable.get(k)!.set(c.column_name, c.data_type === 'ARRAY' ? 'array' : c.data_type)
    }

    const problems: string[] = []
    for (const t of mirrorTables()) {
      const k = `${t.schema}.${t.table}`
      const cols = byTable.get(k)
      if (!cols) {
        problems.push(`table ${k} is in the Drizzle mirror but not in the database`)
        continue
      }
      for (const c of t.columns) {
        const dbType = cols.get(c.name)
        if (!dbType) {
          problems.push(`${k}.${c.name} is in the Drizzle mirror but not in the database`)
          continue
        }
        if (family(dbType) !== family(c.sqlType)) {
          problems.push(`${k}.${c.name}: database is ${dbType}, mirror says ${c.sqlType}`)
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('mirrors every base table in every schema (views excepted)', async () => {
    const tables = await db.migrator<{ qualified: string }[]>`
      SELECT table_schema || '.' || table_name AS qualified
        FROM information_schema.tables
       WHERE table_schema = ANY(${[...OWNED]}) AND table_type = 'BASE TABLE'
    `
    const mirrored = new Set(mirrorTables().map((t) => `${t.schema}.${t.table}`))
    const missing = tables.map((t) => t.qualified).filter((q) => !mirrored.has(q) && !(q in UNMIRRORED)).sort()
    expect(tables.length).toBeGreaterThan(100)
    expect(missing).toEqual([])
  })

  it('mirrors every column of the tables it mirrors — no silent omissions', async () => {
    const actual = await db.migrator<{ table_schema: string; table_name: string; column_name: string }[]>`
      SELECT table_schema, table_name, column_name FROM information_schema.columns
       WHERE table_schema = ANY(${[...OWNED]})
    `
    const mirrored = new Map(mirrorTables().map((t) => [`${t.schema}.${t.table}`, new Set(t.columns.map((c) => c.name))]))
    const problems: string[] = []
    for (const c of actual) {
      const k = `${c.table_schema}.${c.table_name}`
      const cols = mirrored.get(k)
      if (!cols) continue // unmirrored tables are the previous test's business
      if (!cols.has(c.column_name)) problems.push(`${k}.${c.column_name} exists in the database but not in the mirror`)
    }
    expect(problems).toEqual([])
  })
})
