/* The two inputs of the membership perimeter are not runtime data (0102_org_role_perimeter.sql;
   Wave 0 round 4, verdict3-0 #5; ADR-09 / ADR-10 / ADR-11).

   0100 judges every seat against `core.org_role` joined to the organisation's
   `core.tenant.org_type`. Until 0102 the runtime could rewrite both: 0012 granted app_staff —
   and so app_login, the application's one connection — INSERT and UPDATE on core.org_role and
   UPDATE on every column of core.tenant. One INSERT made `ops_admin` a customer role, and 0100
   then seated an ops_admin in a customer organisation; one UPDATE re-typed an organisation and
   no trigger re-judged its seats.

   Proven against a real Postgres clone:
     · no runtime role holds a write privilege on core.org_role, and the readers keep SELECT;
     · the verdict's statements are refused as app_staff and as app_login directly, the
       catalogue does not move, and an ops_admin seat in a customer organisation is still
       refused — and, with 0012's grant put back, the same statements DO seat one (the control);
     · no runtime role changes an organisation's `org_type` or `id`; a same-value write passes;
       the staff writes the product makes (the profile, the admin suspension, the KYB tier,
       createTenant's INSERT) all still pass; the migrator alone may re-type — and, with the
       trigger disabled, app_staff turns a customer holding an `owner` seat into a regulator
       (the control: that seat is never re-judged);
     · the trigger is BEFORE UPDATE OF org_type, id, INVOKER, search_path pinned, EXECUTE not
       granted to PUBLIC; the file re-applies cleanly. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('org_role_perimeter')
const MIGRATION = readFileSync(join(process.cwd(), 'db', 'migrations', '0102_org_role_perimeter.sql'), 'utf8')

const RUNTIME = ['app_staff', 'app_login', 'app_tenant', 'app_index', 'app_regulator', 'app_auth'] as const
const WRITES = ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] as const

let k = 0
const tag = () => `orp-${(++k).toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** `null` when the statement commits; otherwise its SQLSTATE and message. */
async function outcome(p: Promise<unknown>): Promise<{ code: string; message: string } | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { code?: string; message?: string }
    return { code: err.code ?? 'no-sqlstate', message: err.message ?? '' }
  }
}

const asStaff = (fn: (tx: Sql) => Promise<unknown>) => db.as('app_staff', { userId: null, env: 'test' }, fn)

async function catalogue(): Promise<string[]> {
  return (await db.migrator<{ r: string }[]>`SELECT org_type::text || ':' || role AS r FROM core.org_role ORDER BY 1`).map((x) => x.r)
}
async function orgTypeOf(id: string): Promise<string> {
  return (await db.migrator<{ t: string }[]>`SELECT org_type::text AS t FROM core.tenant WHERE id = ${id}`)[0]!.t
}

describe('core.org_role is read-only at runtime (0102 §1)', () => {
  it('no runtime role holds a write privilege on it; the readers keep SELECT', async () => {
    const held: string[] = []
    for (const role of RUNTIME) {
      for (const priv of WRITES) {
        const [row] = await db.migrator<{ ok: boolean }[]>`SELECT has_table_privilege(${role}, 'core.org_role', ${priv}) AS ok`
        if (row!.ok) held.push(`${role} ${priv}`)
      }
    }
    expect(held).toEqual([])
    for (const role of ['app_staff', 'app_tenant', 'app_regulator'] as const) {
      const [row] = await db.migrator<{ ok: boolean }[]>`SELECT has_table_privilege(${role}, 'core.org_role', 'SELECT') AS ok`
      expect(row!.ok, `${role} still reads the catalogue`).toBe(true)
    }
    // SECURITY-R1 SEC-055: app_login becomes a runtime role (SET LOCAL ROLE) and no longer
    // inherits one, so it reads the catalogue only as the role it has become.
    const [bare] = await db.migrator<{ ok: boolean }[]>`SELECT has_table_privilege('app_login', 'core.org_role', 'SELECT') AS ok`
    expect(bare!.ok, 'a bare app_login connection reads nothing of its own here').toBe(false)
  })

  it("refuses the verdict's statements as app_staff and as app_login, and the ops_admin seat in a customer organisation stays refused", async () => {
    const before = await catalogue()
    const t = await makeTenant(db)
    // Thunks, run one at a time: a refused statement created eagerly would reject before it is awaited.
    const tries: [string, () => Promise<unknown>][] = [
      ['staff insert', () => asStaff((tx) => tx`INSERT INTO core.org_role (org_type, role, description) VALUES ('customer', 'ops_admin', 'smuggled')`)],
      ['staff update', () => asStaff((tx) => tx`UPDATE core.org_role SET role = 'ops_admin' WHERE org_type = 'customer' AND role = 'viewer'`)],
      ['staff delete', () => asStaff((tx) => tx`DELETE FROM core.org_role WHERE org_type = 'customer' AND role = 'viewer'`)],
      ['login insert', () => db.login`INSERT INTO core.org_role (org_type, role, description) VALUES ('customer', 'index_admin', 'smuggled')`],
      ['login update', () => db.login`UPDATE core.org_role SET org_type = 'customer' WHERE role = 'ops_admin'`],
    ]
    for (const [what, run] of tries) expect((await outcome(run()))?.code, what).toBe('42501')
    expect(await catalogue(), 'the catalogue did not move').toEqual(before)

    const u = await makeUser(db)
    const seat = await outcome(asStaff((tx) => tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u}, 'ops_admin')`))
    expect(seat?.message).toMatch(/^role_not_in_org: ops_admin is not a role of a customer organisation/)
  })

  it("the control: with 0012's grant put back, the same two statements seat an ops_admin in a customer organisation", async () => {
    const t = await makeTenant(db)
    const u = await makeUser(db)
    await db.migrator`GRANT INSERT, UPDATE ON core.org_role TO app_staff`
    try {
      const hole = await outcome(
        asStaff(async (tx) => {
          await tx`INSERT INTO core.org_role (org_type, role, description) VALUES ('customer', 'ops_admin', 'smuggled')`
          await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u}, 'ops_admin')`
        }),
      )
      expect(hole, 'without 0102 the perimeter is only as good as a table staff could write').toBeNull()
      expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${u} AND role = 'ops_admin'`).toHaveLength(1)
    } finally {
      await db.migrator`DELETE FROM auth.member WHERE user_id = ${u}`
      await db.migrator`DELETE FROM core.org_role WHERE org_type = 'customer' AND role = 'ops_admin'`
      await db.migrator`REVOKE INSERT, UPDATE ON core.org_role FROM app_staff`
    }
  })
})

describe("an organisation's type and id are fixed at creation (0102 §2)", () => {
  it('app_staff cannot re-type an organisation, and neither can app_login directly', async () => {
    const t = await makeTenant(db)
    await addMember(db, t.id, await makeUser(db), 'owner')
    for (const to of ['provider', 'regulator_readonly'] as const) {
      const staff = await outcome(asStaff((tx) => tx`UPDATE core.tenant SET org_type = ${to}::core.org_type WHERE id = ${t.id}`))
      expect(staff?.code, `staff → ${to}`).toBe('42501')
      expect(staff?.message, `staff → ${to}`).toMatch(/^tenant_type_fixed: organisation .* is a customer organisation and stays one/)
      const login = await outcome(db.login`UPDATE core.tenant SET org_type = ${to}::core.org_type WHERE id = ${t.id}`)
      expect(login?.code, `login → ${to}`).toBe('42501')
    }
    expect(await orgTypeOf(t.id)).toBe('customer')
  })

  it('app_staff cannot move an organisation to another id', async () => {
    const t = await makeTenant(db)
    const moved = await outcome(asStaff((tx) => tx`UPDATE core.tenant SET id = gen_random_uuid() WHERE id = ${t.id}`))
    expect(moved?.code).toBe('42501')
    expect(moved?.message).toMatch(/^tenant_id_fixed:/)
    expect(await db.migrator`SELECT 1 FROM core.tenant WHERE id = ${t.id}`).toHaveLength(1)
  })

  it('the staff writes the product makes still pass: the profile, the admin suspension, the KYB tier, a same-value type, createTenant', async () => {
    const t = await makeTenant(db)
    // lib/actions/auth/organization.ts and lib/actions/onboarding/profile.ts
    expect(
      await outcome(
        asStaff((tx) => tx`
          UPDATE core.tenant
             SET display_name = 'Renamed Ltd', registration_number = 'R-1', jurisdiction = 'TR', tax_residency = 'TR',
                 registered_address = '{"line1":"Bir Sokak","city":"Istanbul"}'::jsonb, corporate_domain = 'renamed.example',
                 primary_timezone = 'Europe/Istanbul'
           WHERE id = ${t.id}`),
      ),
    ).toBeNull()
    // lib/actions/admin/orgs.ts — suspend, then restore
    expect(await outcome(asStaff((tx) => tx`UPDATE core.tenant SET admin_suspended_at = now(), admin_suspended_reason = 'perimeter test' WHERE id = ${t.id}`))).toBeNull()
    expect(await outcome(asStaff((tx) => tx`UPDATE core.tenant SET admin_suspended_at = NULL, admin_suspended_by = NULL, admin_suspended_reason = NULL WHERE id = ${t.id}`))).toBeNull()
    // compliance.apply_kyb_tier() raises a customer's tier
    expect(await outcome(asStaff((tx) => tx`UPDATE core.tenant SET kyb_tier = 'T1' WHERE id = ${t.id}`))).toBeNull()
    // naming the column and keeping its value is not a change
    expect(await outcome(asStaff((tx) => tx`UPDATE core.tenant SET org_type = org_type, id = id WHERE id = ${t.id}`))).toBeNull()
    expect(await outcome(asStaff((tx) => tx`UPDATE core.tenant SET org_type = 'customer' WHERE id = ${t.id}`))).toBeNull()
    // createTenant(): the INSERT is how a tenant gets its type, and it is untouched
    const slug = tag()
    const owner = await makeUser(db)
    expect(
      await outcome(
        asStaff(async (tx) => {
          const [org] = await tx<{ id: string }[]>`INSERT INTO auth.organization (name, slug) VALUES ('Staff Made Provider', ${slug}) RETURNING id`
          await tx`INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address)
                   VALUES (${org!.id}, ${slug}, 'Staff Made Provider', 'provider', 'T0', 'US', 'US', '{"country":"US"}'::jsonb)`
          await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${org!.id}, ${owner}, 'account_owner')`
        }),
      ),
    ).toBeNull()
    const [row] = await db.migrator<{ name: string; tier: string; type: string }[]>`
      SELECT display_name AS name, kyb_tier::text AS tier, org_type::text AS type FROM core.tenant WHERE id = ${t.id}`
    expect(row).toEqual({ name: 'Renamed Ltd', tier: 'T1', type: 'customer' })
  })

  it('the migrator — DDL and the seed — may still re-type', async () => {
    const t = await makeTenant(db)
    expect(await outcome(db.migrator`UPDATE core.tenant SET org_type = 'provider' WHERE id = ${t.id}`)).toBeNull()
    expect(await orgTypeOf(t.id)).toBe('provider')
  })

  it('the control: with the trigger disabled, app_staff turns a customer holding an owner seat into a regulator, and the seat is never re-judged', async () => {
    const t = await makeTenant(db)
    await addMember(db, t.id, await makeUser(db), 'owner')
    await db.migrator`ALTER TABLE core.tenant DISABLE TRIGGER tenant_identity_fixed`
    try {
      expect(await outcome(asStaff((tx) => tx`UPDATE core.tenant SET org_type = 'regulator_readonly' WHERE id = ${t.id}`))).toBeNull()
      expect(await orgTypeOf(t.id)).toBe('regulator_readonly')
      const misfits = await db.migrator<{ role: string }[]>`
        SELECT m.role FROM auth.member m JOIN core.tenant tt ON tt.id = m.organization_id
         WHERE m.organization_id = ${t.id}
           AND NOT EXISTS (SELECT 1 FROM core.org_role r WHERE r.org_type = tt.org_type AND r.role = m.role)`
      expect(misfits.map((m) => m.role), 'the owner seat now sits in a regulator organisation').toEqual(['owner'])
    } finally {
      await db.migrator`UPDATE core.tenant SET org_type = 'customer' WHERE id = ${t.id}`
      await db.migrator`ALTER TABLE core.tenant ENABLE TRIGGER tenant_identity_fixed`
    }
  })

  it('is a BEFORE UPDATE OF org_type, id trigger; its function is INVOKER, search_path pinned, not executable by PUBLIC', async () => {
    const [tg] = await db.migrator<{ def: string; enabled: string; fn: boolean }[]>`
      SELECT pg_get_triggerdef(t.oid) AS def, t.tgenabled AS enabled, t.tgfoid = 'core.tenant_identity_is_fixed()'::regprocedure AS fn
        FROM pg_trigger t WHERE t.tgrelid = 'core.tenant'::regclass AND t.tgname = 'tenant_identity_fixed'`
    // pg_get_triggerdef drops the function's schema when it is on the reader's search_path.
    expect(tg!.def).toMatch(/^CREATE TRIGGER tenant_identity_fixed BEFORE UPDATE OF org_type, id ON core\.tenant FOR EACH ROW EXECUTE FUNCTION (?:core\.)?tenant_identity_is_fixed\(\)$/)
    expect(tg!.fn, 'fires core.tenant_identity_is_fixed()').toBe(true)
    expect(tg!.enabled, 'enabled (origin)').toBe('O')
    const [fn] = await db.migrator<{ definer: boolean; config: string[] | null; public_exec: boolean }[]>`
      SELECT p.prosecdef AS definer, p.proconfig AS config,
             EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') AS public_exec
        FROM pg_proc p WHERE p.oid = 'core.tenant_identity_is_fixed()'::regprocedure`
    expect(fn).toEqual({ definer: false, config: ['search_path=pg_catalog, pg_temp'], public_exec: false })
  })
})

describe('the migration', () => {
  it('re-applies cleanly and still refuses afterwards', async () => {
    expect(await outcome(db.migrator.begin((tx) => tx.unsafe(MIGRATION)))).toBeNull()
    expect(await outcome(db.migrator.begin((tx) => tx.unsafe(MIGRATION)))).toBeNull()
    const t = await makeTenant(db)
    expect((await outcome(asStaff((tx) => tx`UPDATE core.tenant SET org_type = 'provider' WHERE id = ${t.id}`)))?.code).toBe('42501')
    expect((await outcome(asStaff((tx) => tx`INSERT INTO core.org_role (org_type, role, description) VALUES ('customer', 'desk', 'x')`)))?.code).toBe('42501')
  })
})
