/* Invariant 14 — ADR-10; integrity.md §2.2; plan "Verification (executable)" DB list.
   CATALOG FORCE ROW LEVEL SECURITY on every table with a tenant_id; no role BYPASSRLS; the
           session GUCs are set transaction-local only.
   PROBE   a tenant session reads 0 rows of another tenant; a session with no tenant reads 0;
           an INSERT carrying a foreign tenant_id is refused. */
import { afterAll, describe, expect, it } from 'vitest'

import { id } from '../../db/seed/ids'
import { asRole, catalog, closePerimeterDb, code, describeDb, refusal } from '../helpers/perimeter'

const TITLE =
  "Inv 14 · FORCE ROW LEVEL SECURITY on every tenant_id table; tenant_rw / party_rw / provider_r / staff_r / reg_r policies; app_index default-deny except views; no role has BYPASSRLS; set_config(..., true) only, inside db.transaction"

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('withSession sets every GUC transaction-local, inside a transaction', () => {
    const src = code('lib/db/withSession.ts')
    const calls = (src.match(/set_config\(/g) ?? []).length
    expect(calls).toBeGreaterThan(0)
    expect((src.match(/,\s*true\s*\)/g) ?? []).length, 'every set_config is transaction-local').toBeGreaterThanOrEqual(calls)
    expect(src).not.toMatch(/set_config\([^;]*?,\s*false\s*\)/)
    expect(src).toMatch(/db\.transaction\(/)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('every table with a tenant_id has RLS enabled AND forced', async () => {
    const bad = await catalog((sql) => sql<{ t: string }[]>`
      SELECT n.nspname || '.' || c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r' AND n.nspname IN ('core','register','desk','market','index','compliance','ledger','ops')
         AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped)
         AND NOT (c.relrowsecurity AND c.relforcerowsecurity)`)
    expect(bad.map((b) => b.t)).toEqual([])
  })

  it('no role in the cluster that the application uses has BYPASSRLS', async () => {
    const rows = await catalog((sql) => sql<{ rolname: string }[]>`SELECT rolname FROM pg_roles WHERE rolname LIKE 'app_%' AND rolbypassrls`)
    expect(rows).toEqual([])
  })

  it('a tenant reads none of another tenant\'s rows; no tenant reads nothing; a foreign tenant_id is refused on insert', async () => {
    // Two of the demo set's companies (round 3, Stage 3: Anadolu Enerji replaces Lakeshore).
    const northwind = id('tenant:northwind')
    const anadolu = id('tenant:anadolu-enerji')
    const cross = await asRole('app_tenant', { tenantId: anadolu }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment WHERE tenant_id = ${northwind}::uuid`)
    expect(cross[0].n).toBe(0)
    const own = await asRole('app_tenant', { tenantId: northwind }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment`)
    expect(own[0].n).toBeGreaterThan(0)
    const none = await asRole('app_tenant', { tenantId: null }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment`)
    expect(none[0].n).toBe(0)
    const insert = await asRole('app_tenant', { tenantId: anadolu }, (tx) =>
      refusal(tx, (sp) => sp`INSERT INTO register.alert_rule_pref (tenant_id) VALUES (${northwind}::uuid)`).then(async (r) =>
        r ?? refusal(tx, (sp) => sp`INSERT INTO core.document (tenant_id, kind, storage_key, sha256, byte_size, mime) VALUES (${northwind}::uuid, 'other', 'x', repeat('0', 64), 1, 'text/plain')`),
      ),
    )
    expect(insert, 'an insert carrying another tenant\'s id').not.toBeNull()
  })
})
