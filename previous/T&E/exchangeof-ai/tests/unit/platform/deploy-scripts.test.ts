/* The deploy's pure parts (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13): expand-then-contract
   (scripts/migration-lint.ts), the smoke's reading of /api/health (scripts/smoke.ts), the bootstrap's arguments
   (scripts/db-bootstrap.ts), the health status word (lib/db/health.ts), and the production reference seed's file list
   and refusal (db/seed/index.ts). No database, no network. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), authSql: () => ({}), migratorSql: () => ({}), closeDb: async () => {} }))

const { contractStatements, lintBatch } = await import('../../../scripts/migration-lint')
const { judgeHealth, smokeHeaders, smokeOrigin } = await import('../../../scripts/smoke')
const { parseBootstrapArgs } = await import('../../../scripts/db-bootstrap')
const { healthStatus } = await import('@/lib/db/health')
const { assertSeedAllowed, filesForScenario, SeedRefusedInProductionError } = await import('@/db/seed/index')
const { ADAPTER_NAMES } = await import('@/adapters/select')

describe('expand, then contract (scripts/migration-lint.ts)', () => {
  it('lets an expand through', () => {
    const sql = `CREATE TABLE ops.x (id uuid PRIMARY KEY);
      ALTER TABLE ops.y ADD COLUMN note text;
      ALTER TABLE ops.y ADD COLUMN state text NOT NULL DEFAULT 'open';
      ALTER TABLE ops.y ADD COLUMN made_at timestamptz DEFAULT ops.now() NOT NULL;
      DROP VIEW IF EXISTS market.v_a; CREATE VIEW market.v_a AS SELECT 1;
      CREATE OR REPLACE FUNCTION ops.f() RETURNS int AS $$ SELECT 1 $$ LANGUAGE sql;
      -- DROP TABLE ops.y  (prose in a comment is not a statement)
      DROP TABLE IF EXISTS mock.esign_signature;
      CREATE TABLE ops.z (id int); ALTER TABLE ops.z ADD CONSTRAINT z_pos CHECK (id > 0); REVOKE ALL ON ops.z FROM app_tenant;
      ALTER TABLE ops.y ADD CONSTRAINT y_ref FOREIGN KEY (z) REFERENCES ops.z(id) NOT VALID;
      REVOKE ALL ON FUNCTION ops.f() FROM PUBLIC;
      DROP POLICY IF EXISTS y_rw ON ops.y; CREATE POLICY y_rw ON ops.y USING (true);
      DROP TRIGGER IF EXISTS y_t ON ops.y; CREATE TRIGGER y_t BEFORE INSERT ON ops.y FOR EACH ROW EXECUTE FUNCTION ops.f();`
    expect(contractStatements('1500_x.sql', sql)).toEqual([])
  })

  it('finds every contract shape', () => {
    const sql = `DROP TABLE ops.old; ALTER TABLE ops.y DROP COLUMN legacy; ALTER TABLE ops.y RENAME COLUMN a TO b;
      ALTER TABLE ops.y ALTER COLUMN c TYPE bigint; ALTER TABLE ops.y ALTER COLUMN d SET NOT NULL;
      ALTER TABLE ops.y ADD COLUMN e text NOT NULL; DROP FUNCTION ops.gone(uuid); DROP VIEW market.v_gone;
      ALTER TYPE ops.k RENAME VALUE 'a' TO 'b'; DROP TYPE ops.t;`
    expect(contractStatements('1500_x.sql', sql).map((f) => f.rule).sort()).toEqual(
      ['alter_type', 'drop_column', 'drop_function', 'drop_table', 'drop_type', 'drop_view', 'not_null_without_default', 'rename', 'rename_enum_value', 'set_not_null'].sort(),
    )
  })

  it('finds every tighten: a new CHECK, UNIQUE or FOREIGN KEY, a REVOKE from a runtime role, a dropped policy or trigger', () => {
    const one = (sql: string) => contractStatements('1500_x.sql', sql).map((f) => `${f.rule} ${f.object}`)
    expect(one('ALTER TABLE market.fee_invoice ADD CONSTRAINT amount_pos CHECK (amount > 0);')).toEqual(['add_constraint market.fee_invoice'])
    expect(one('ALTER TABLE market.fee_invoice ADD CONSTRAINT one_per_side UNIQUE (fee_assessment_id, side);')).toEqual(['add_constraint market.fee_invoice'])
    expect(one('ALTER TABLE market.fee_invoice ADD CONSTRAINT party_fk FOREIGN KEY (party_tenant_id) REFERENCES core.tenant(id);')).toEqual(['add_constraint market.fee_invoice'])
    expect(one('REVOKE INSERT ON market.fee_invoice FROM app_staff;')).toEqual(['revoke_runtime market.fee_invoice'])
    expect(one('REVOKE SELECT ON core.tenant FROM app_index, app_regulator;')).toEqual(['revoke_runtime core.tenant'])
    expect(one('DROP POLICY tenant_rw ON market.listing;')).toEqual(['drop_policy tenant_rw on market.listing'])
    expect(one('DROP TRIGGER IF EXISTS listing_guard ON market.listing;')).toEqual(['drop_trigger listing_guard on market.listing'])
    // Re-created under another name, or on another table, is still a drop.
    expect(one('DROP POLICY a ON market.listing; CREATE POLICY b ON market.listing USING (true);')).toEqual(['drop_policy a on market.listing'])
    expect(lintBatch([{ file: '1501_tighten.sql', sql: 'ALTER TABLE ops.y ADD CONSTRAINT y_pos CHECK (n > 0);' }], null).problems).toHaveLength(1)
  })

  it('a contract needs a contract-after marker naming an expand that shipped earlier', () => {
    const contract = 'ALTER TABLE ops.y DROP COLUMN legacy;'
    expect(lintBatch([{ file: '1501_drop.sql', sql: contract }], null).problems).toHaveLength(1)
    const marked = `-- contract-after: 1500 the code stopped reading legacy in 1500's release\n${contract}`
    expect(lintBatch([{ file: '1501_drop.sql', sql: marked }], null).problems).toEqual([])
    expect(lintBatch([{ file: '1500_expand.sql', sql: 'SELECT 1;' }, { file: '1501_drop.sql', sql: marked }], null).problems[0]).toMatch(/same deploy/)
    expect(lintBatch([{ file: '1501_drop.sql', sql: marked }], new Set(['1499_a.sql'])).problems[0]).toMatch(/not applied/)
    expect(lintBatch([{ file: '1501_drop.sql', sql: marked }], new Set(['1500_expand.sql'])).problems).toEqual([])
  })

  it('a fresh database (nothing applied) runs no code yet: its first run passes', () => {
    expect(lintBatch([{ file: '1501_drop.sql', sql: 'DROP TABLE ops.y;' }], new Set()).problems).toEqual([])
  })

  it('the runtime-without-migrator migration (1019) is an expand', () => {
    const sql = readFileSync(join(process.cwd(), 'db', 'migrations', '1019_runtime_without_migrator.sql'), 'utf8')
    expect(contractStatements('1019_runtime_without_migrator.sql', sql)).toEqual([])
  })
})

describe('the smoke (scripts/smoke.ts)', () => {
  const adapters = Object.fromEntries(ADAPTER_NAMES.map((n) => [n, 'mock']))
  const expect0 = { tier: 'staging' as const, head: '1303_upload_sessions.sql', applied: 160 }
  const good = { status: 'ok', tier: 'staging', database: 'ok', migrations: { head: '1303_upload_sessions.sql', applied: 160 }, adapters }

  it('passes a healthy reading and names every difference', () => {
    expect(judgeHealth(200, good, expect0)).toEqual([])
    const bad = judgeHealth(503, { ...good, status: 'down', tier: 'production', database: 'unreachable', migrations: { head: '1206_x.sql', applied: 150 }, adapters: { ...adapters, PAYMENTS: 'refused' } }, expect0)
    expect(bad).toHaveLength(7)
    expect(bad.join('\n')).toMatch(/PAYMENTS/)
  })

  it('checks an https origin, or http on loopback only', () => {
    expect(smokeOrigin('https://app.example.com/en/login')).toBe('https://app.example.com')
    expect(smokeOrigin('http://127.0.0.1:3100')).toBe('http://127.0.0.1:3100')
    expect(() => smokeOrigin('http://app.example.com')).toThrow(/https/)
    expect(() => smokeOrigin('')).toThrow(/BETTER_AUTH_URL/)
  })

  it('sends Vercel\'s protection-bypass header only when its secret is set (a staged deployment is protected)', () => {
    expect(smokeHeaders({})).toEqual({ 'user-agent': 'te-smoke' })
    expect(smokeHeaders({ VERCEL_AUTOMATION_BYPASS_SECRET: '   ' })).toEqual({ 'user-agent': 'te-smoke' })
    expect(smokeHeaders({ VERCEL_AUTOMATION_BYPASS_SECRET: ' s3cret ' })).toEqual({ 'user-agent': 'te-smoke', 'x-vercel-protection-bypass': 's3cret' })
  })
})

describe('the bootstrap\'s arguments (scripts/db-bootstrap.ts)', () => {
  it('needs a hosted tier said out loud, and the same one as APP_ENV when that is set', () => {
    expect(parseBootstrapArgs(['--tier', 'production'], {})).toEqual({ tier: 'production', dryRun: false })
    expect(parseBootstrapArgs(['--tier=staging', '--dry-run'], { APP_ENV: 'staging' })).toEqual({ tier: 'staging', dryRun: true })
    expect(() => parseBootstrapArgs([], {})).toThrow(/usage/)
    expect(() => parseBootstrapArgs(['--tier', 'dev'], {})).toThrow(/usage/)
    expect(() => parseBootstrapArgs(['--tier', 'production'], { APP_ENV: 'staging' })).toThrow(/disagrees/)
  })
})

describe('the health status word (lib/db/health.ts)', () => {
  const adapters = Object.fromEntries(ADAPTER_NAMES.map((n) => [n, 'mock'])) as Parameters<typeof healthStatus>[1]
  it('down without the database, degraded with a refused adapter, ok otherwise', () => {
    expect(healthStatus('ok', adapters)).toBe('ok')
    expect(healthStatus('ok', { ...adapters, KYB: 'refused' })).toBe('degraded')
    expect(healthStatus('unreachable', adapters)).toBe('down')
  })
})

describe('the production reference seed (db/seed/index.ts)', () => {
  const ordered = ['reference', 'tenants', 'auth', 'register', 'walkthrough']
  it('runs the reference file alone, and refuses any other', () => {
    expect(filesForScenario('production', ordered)).toEqual(['reference'])
    expect(() => filesForScenario('production', ordered, ['tenants'])).toThrow(/tenants/)
    expect(filesForScenario('default', ordered)).toEqual(ordered)
  })

  it('needs CONFIRM_SEED_PRODUCTION=1 in every tier; the demo scenarios keep their old rule', () => {
    expect(() => assertSeedAllowed({ SEED_SCENARIO: 'production' })).toThrow(SeedRefusedInProductionError)
    expect(() => assertSeedAllowed({ SEED_SCENARIO: 'production', CONFIRM_SEED_PRODUCTION: '1' })).not.toThrow()
    expect(() => assertSeedAllowed({ SEED_SCENARIO: 'default' })).not.toThrow()
    expect(() => assertSeedAllowed({ APP_ENV: 'production', SEED_SCENARIO: 'production' })).toThrow(SeedRefusedInProductionError)
  })
})
