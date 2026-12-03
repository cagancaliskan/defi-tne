/* Every table in the nine schemas carries its runtime grants and, with a tenant_id, its RLS.

   0012 grants `ON ALL TABLES IN SCHEMA` and 0013 loops over the tables that exist when it
   runs — both once. Wave 2 created nine tables afterwards; compliance.appeal had no grant
   and no RLS until P5-H hit `permission denied` live (0901), and four others were invisible
   to the regulator. 0017 closed them and set default privileges for the future. This file
   is the net that catches the next one, over the migrated template (every migration, in
   order — the fresh-database state, not the live one):

     auth      every table is app_auth's (SELECT/INSERT/UPDATE/DELETE) and neither
               app_tenant nor app_index holds any privilege on it; app_staff reads every column
               of auth."user" but `email` (0110, debt #60 — through auth.v_user_masked instead).
     the eight app schemas (core register desk market compliance ledger ops index)
               app_regulator SELECT and no write, on every table (ADR-10 "read everything,
               write nothing") — except the REGULATOR_BLIND tables below, each a sign-in
               secret the regulator has no business reading; app_staff SELECT on every table outside `index` — except the
               compliance CASE TABLES, which app_compliance reads whole and app_staff only by
               the columns 0907 keeps (LP-6); no
               app_tenant/app_staff privilege on `index` tables (the barrier is a GRANT);
               no app_index privilege on `desk`.
     tenant_id ENABLE + FORCE ROW LEVEL SECURITY; policies migrator_all and reg_r; outside
               `index`, staff_r and tenant_rw|party_rw; inside `index`, index_all.

   The last test creates a late table with a tenant_id the way an area migration would, and
   proves the check names it — a coverage test that cannot fail is not one. */
import { describe, expect, it } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'

const db = testDatabase('grants_rls_coverage')

const APP_SCHEMAS = ['core', 'register', 'desk', 'market', 'compliance', 'ledger', 'ops', 'index'] as const
/** Base tables outside the rules, each with its reason. */
const EXEMPT: Record<string, string> = {
  'ops.schema_migration': "the migrator's own ledger, created by scripts/migrate.ts before 0001",
  // 1302 (Round 4 · Part 3, ADR-0017 §3 decision 9): a vault, not a record — NO runtime role holds any privilege on it,
  // the regulator and staff included; its four definer doors are the only access (tests/db/secret-envelope.test.ts).
  'ops.secret_envelope': 'the secret store\'s ciphertext: no runtime role reads it; ops.secret_read/write/exists/revoke are the doors (1302)',
}

/* A sign-in secret the regulator does not read (the one named departure from ADR-10's "read
   everything"). 0112 §3 keeps core.two_step_recovery — a lost-phone recovery: the cancel link's
   hash, the liveness session, the 72-hour hold — as app_staff's alone, the way 0111 keeps
   auth.passkey from app_regulator (auth is outside this rule); tests/db/two-step-recovery.test.ts
   'a tenant, index or regulator session reads nothing' asserts it. Named here so the net stays
   honest: every OTHER check on the table (no write, staff SELECT, no index privilege) still runs,
   and a second table can join this map only with its migration and its reason. The founder may
   yet say the regulator reads it too (Round 4 · Part 2 · W2a L-EMAIL, pending the founder's
   line); then the row goes and a 01xx migration grants SELECT. */
const REGULATOR_BLIND: Record<string, string> = {
  'core.two_step_recovery': '0112 §3 — a recovery secret, read and written as app_staff only',
}

/** The compliance case tables (0907, LP-6): app_compliance holds SELECT on the table, app_staff
 *  only on the columns the staff-shaped paths use (tests/db/staff-case-perimeter.test.ts). */
const CASE_TABLES = new Set([
  'compliance.sanctions_screen', 'compliance.tm_alert', 'compliance.tm_tuning_log', 'compliance.appeal', 'compliance.kyb_ubo',
  'compliance.kyb_check', 'compliance.screen_review', 'compliance.sanction_event', 'compliance.provenance_declaration',
])

/* W2-L7 (0049; DECISIONS-SPEC J25): a person's identity is read by the tenant itself, the
   regulator and app_compliance ONLY — no other staff seat reads it (answer 5). Like a case table,
   app_staff holds no SELECT; its policies are named for who they serve: `compliance_r` for the
   staff side, `tenant_r` (read-only) for the tenant. Appended (J28). */
const PERSON_TABLES: Record<string, { staff: string; tenant: string }> = {
  'core.personal_identity': { staff: 'compliance_r', tenant: 'tenant_r' },
}

/** The deliberate windows through the index barrier (ADR-10), each with its migration. */
const BARRIER_WINDOWS: Record<string, { tenant?: string; staff?: string }> = {
  'index.methodology': { staff: '0012 — the published methodology is readable by staff' },
  'index.licence': { tenant: '0702 — a licensee reads its own licence (RLS tenant_rw)' },
}

type TableFacts = {
  qualified: string
  schema: string
  has_tenant: boolean
  rls: boolean
  forced: boolean
  policies: string[]
  reg_s: boolean
  reg_w: boolean
  staff_s: boolean
  compliance_s: boolean
  staff_any: boolean
  tenant_any: boolean
  index_any: boolean
  auth_all: boolean
}

async function facts(sql: Sql): Promise<TableFacts[]> {
  return sql<TableFacts[]>`
    SELECT n.nspname || '.' || c.relname AS qualified,
           n.nspname AS schema,
           EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped) AS has_tenant,
           c.relrowsecurity AS rls,
           c.relforcerowsecurity AS forced,
           coalesce((SELECT array_agg(p.polname::text ORDER BY p.polname) FROM pg_policy p WHERE p.polrelid = c.oid), '{}') AS policies,
           has_table_privilege('app_regulator', c.oid, 'SELECT') AS reg_s,
           (has_table_privilege('app_regulator', c.oid, 'INSERT') OR has_table_privilege('app_regulator', c.oid, 'UPDATE')
             OR has_table_privilege('app_regulator', c.oid, 'DELETE')) AS reg_w,
           has_table_privilege('app_staff', c.oid, 'SELECT') AS staff_s,
           has_table_privilege('app_compliance', c.oid, 'SELECT') AS compliance_s,
           has_table_privilege('app_staff', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS staff_any,
           has_table_privilege('app_tenant', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS tenant_any,
           has_table_privilege('app_index', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS index_any,
           (has_table_privilege('app_auth', c.oid, 'SELECT') AND has_table_privilege('app_auth', c.oid, 'INSERT')
             AND has_table_privilege('app_auth', c.oid, 'UPDATE') AND has_table_privilege('app_auth', c.oid, 'DELETE')) AS auth_all
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('r', 'p')
       AND n.nspname IN ('auth', 'core', 'register', 'desk', 'market', 'compliance', 'ledger', 'ops', 'index')
     ORDER BY 1
  `
}

function problemsIn(tables: TableFacts[]): string[] {
  const out: string[] = []
  for (const t of tables) {
    if (t.qualified in EXEMPT) continue
    const p = new Set(t.policies)
    if (t.schema === 'auth') {
      if (!t.auth_all) out.push(`${t.qualified}: app_auth lacks SELECT/INSERT/UPDATE/DELETE`)
      if (t.tenant_any) out.push(`${t.qualified}: app_tenant holds a privilege on an auth table`)
      if (t.index_any) out.push(`${t.qualified}: app_index holds a privilege on an auth table`)
      continue
    }
    if (!t.reg_s && !(t.qualified in REGULATOR_BLIND)) out.push(`${t.qualified}: app_regulator cannot SELECT (ADR-10: read everything)`)
    if (t.reg_s && t.qualified in REGULATOR_BLIND) out.push(`${t.qualified}: app_regulator can SELECT a REGULATOR_BLIND table (${REGULATOR_BLIND[t.qualified]})`)
    if (t.reg_w) out.push(`${t.qualified}: app_regulator holds a write privilege (ADR-10: write nothing)`)
    if (t.schema === 'index') {
      const window = BARRIER_WINDOWS[t.qualified] ?? {}
      if (t.tenant_any && !window.tenant) out.push(`${t.qualified}: app_tenant holds a privilege behind the index barrier`)
      if (t.staff_any && !window.staff) out.push(`${t.qualified}: app_staff holds a privilege behind the index barrier`)
    } else if (CASE_TABLES.has(t.qualified) || t.qualified in PERSON_TABLES) {
      if (!t.compliance_s) out.push(`${t.qualified}: app_compliance cannot SELECT a case table`)
      if (t.staff_s) out.push(`${t.qualified}: app_staff holds SELECT on a whole case table (0907 keeps columns only)`)
    } else {
      if (!t.staff_s) out.push(`${t.qualified}: app_staff cannot SELECT`)
    }
    if (t.schema === 'desk' && t.index_any) out.push(`${t.qualified}: app_index holds a privilege on desk (ADR-10)`)

    if (!t.has_tenant) continue
    if (!t.rls) out.push(`${t.qualified}: has tenant_id but RLS is not enabled`)
    if (!t.forced) out.push(`${t.qualified}: has tenant_id but RLS is not FORCEd`)
    for (const need of ['migrator_all', 'reg_r']) if (!p.has(need)) out.push(`${t.qualified}: missing policy ${need}`)
    if (t.schema === 'index') {
      if (!p.has('index_all')) out.push(`${t.qualified}: missing policy index_all`)
    } else if (t.qualified in PERSON_TABLES) {
      const names = PERSON_TABLES[t.qualified]
      if (!p.has(names.staff)) out.push(`${t.qualified}: missing policy ${names.staff}`)
      if (!p.has(names.tenant)) out.push(`${t.qualified}: missing policy ${names.tenant}`)
    } else {
      if (!p.has('staff_r')) out.push(`${t.qualified}: missing policy staff_r`)
      if (!p.has('tenant_rw') && !p.has('party_rw')) out.push(`${t.qualified}: missing policy tenant_rw/party_rw`)
    }
  }
  return out
}

describe('grants and RLS cover every table in the nine schemas', () => {
  it('sees a realistic number of tables in every schema', async () => {
    const tables = await facts(db.migrator)
    const bySchema = new Map<string, number>()
    for (const t of tables) bySchema.set(t.schema, (bySchema.get(t.schema) ?? 0) + 1)
    for (const s of ['auth', ...APP_SCHEMAS]) expect(bySchema.get(s) ?? 0, s).toBeGreaterThan(0)
    expect(tables.length).toBeGreaterThan(100)
  })

  it('has no table missing its grants or its RLS', async () => {
    expect(problemsIn(await facts(db.migrator))).toEqual([])
  })

  it('covers the tables wave 2 created after 0012/0013 by name', async () => {
    const tables = new Map((await facts(db.migrator)).map((t) => [t.qualified, t]))
    for (const q of [
      'register.commitment_reference', 'desk.provider_record', 'desk.offer_ladder_entry', 'desk.manual_metric',
      'market.buyer_nda_acceptance', 'market.carve_out_proposal', 'index.intake_decision', 'compliance.appeal', 'ops.feature_flag',
    ]) {
      const t = tables.get(q)
      expect(t, q).toBeDefined()
      expect(t!.reg_s, `${q} regulator SELECT`).toBe(true)
    }
    expect(tables.get('compliance.appeal')!.forced).toBe(true)
  })

  it('keeps the whole address out of app_staff\'s reach on auth."user" (0110, debt #60)', async () => {
    // A column grant on every other column; the table-level SELECT is gone, for app_compliance too.
    const cols = await db.migrator<{ column: string; staff: boolean; compliance: boolean }[]>`
      SELECT a.attname AS column,
             has_column_privilege('app_staff', a.attrelid, a.attname, 'SELECT') AS staff,
             has_column_privilege('app_compliance', a.attrelid, a.attname, 'SELECT') AS compliance
        FROM pg_attribute a
       WHERE a.attrelid = 'auth."user"'::regclass AND a.attnum > 0 AND NOT a.attisdropped`
    expect(cols.filter((c) => c.staff || c.compliance).map((c) => c.column)).not.toContain('email')
    expect(cols.filter((c) => !c.staff).map((c) => c.column)).toEqual(['email'])
    const [t] = await db.migrator<{ staff: boolean; view: boolean }[]>`
      SELECT has_table_privilege('app_staff', 'auth."user"', 'SELECT') AS staff,
             has_table_privilege('app_staff', 'auth.v_user_masked', 'SELECT') AS view`
    expect(t).toEqual({ staff: false, view: true })
  })

  it('attaches the read grants to a table created later, by default privilege (0017)', async () => {
    const acl = await db.migrator<{ schema: string; acl: string }[]>`
      SELECT n.nspname AS schema, d.defaclacl::text AS acl
        FROM pg_default_acl d
        JOIN pg_namespace n ON n.oid = d.defaclnamespace
        JOIN pg_roles r ON r.oid = d.defaclrole
       WHERE r.rolname = 'app_migrator' AND d.defaclobjtype = 'r'
    `
    const bySchema = new Map(acl.map((a) => [a.schema, a.acl]))
    for (const s of APP_SCHEMAS) expect(bySchema.get(s) ?? '', s).toContain('app_regulator=r/')
    for (const s of APP_SCHEMAS.filter((x) => x !== 'index')) expect(bySchema.get(s) ?? '', s).toContain('app_staff=r/')
  })

  it('names a late table that forgot its RLS — the net is not vacuous', async () => {
    await db.migrator`CREATE TABLE compliance.zz_late_probe (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL)`
    try {
      const problems = problemsIn(await facts(db.migrator)).filter((p) => p.startsWith('compliance.zz_late_probe'))
      expect(problems).toContain('compliance.zz_late_probe: has tenant_id but RLS is not enabled')
      expect(problems).toContain('compliance.zz_late_probe: missing policy tenant_rw/party_rw')
      // …while the default privileges already gave it its read grants.
      expect(problems.some((p) => p.includes('cannot SELECT'))).toBe(false)
    } finally {
      await db.migrator`DROP TABLE compliance.zz_late_probe`
    }
  })
})
