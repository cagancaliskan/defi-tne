/* The membership perimeter (0100_membership_perimeter.sql; ADR-09; BUILD-SPEC §2.5, R18).

   A seat carries exactly one role, and that role is one of its organisation's type. Until 0100
   nothing said so below TypeScript: a customer owner could invite an `ops_admin` or an
   `index_admin` (the invite form's enum was every role), Better Auth's own endpoints accepted
   any configured role, comma-joined ones included — a customer seat carrying staff or index
   verbs, the index barrier crossed from the inside.

   Proven against a real Postgres clone:
     · `core.org_role` is exactly `ROLES_BY_ORG_TYPE` (the stray `auditor_ro` is gone);
     · a seat or an invitation whose role is not of its organisation's type fails at COMMIT —
       every foreign role, a comma-joined role, a null role — and a fitting one commits;
     · the check is DEFERRED and judges the row as it is at COMMIT: the seat may be written
       before its tenant row (createTenant's order), a misfit corrected or deleted before COMMIT
       is fine;
     · the three roles that write seats all can: app_staff (createTenant, a role change),
       app_migrator (the seed — which is run here), and app_auth (Better Auth accepting and
       creating invitations), which holds no USAGE on schema core — the reason both trigger
       functions are SECURITY DEFINER, and the reason 0002's barrier trigger had to become one;
     · the functions are SECURITY DEFINER with a pinned search_path and callable by no role;
     · the migration refuses to apply over data that already breaks the rule, and re-applies
       cleanly over data that does not. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { withDatabase } from '../../lib/db/migrate'
import { ROLES_BY_ORG_TYPE } from '../../lib/auth/roles'
import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('member_role_fit')
/** A second, untouched clone for the seed: the seed writes THE operating organisation and THE
 *  index administrator (one of each, `tenant_one_*`), which the tests above also create. */
const seedDb = testDatabase('member_role_fit_seed')
const MIGRATION = readFileSync(join(process.cwd(), 'db', 'migrations', '0100_membership_perimeter.sql'), 'utf8')
const ALL = Object.values(ROLES_BY_ORG_TYPE).flat() as string[]

/** Better Auth's own pool: the `app_auth` login on this clone. */
let authSql: Sql

beforeAll(() => {
  authSql = postgres(withDatabase(process.env.DATABASE_AUTH_URL as string, db.name), { max: 1, prepare: false, onnotice: () => {} })
})
afterAll(async () => {
  await authSql?.end({ timeout: 5 })
})

/** The message a statement fails with, or null when it commits. */
async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as Error).message
  }
}

/* `created_at` is written explicitly, as Better Auth's adapter writes it: the column default is
   `ops.now()`, and app_auth holds no USAGE on schema ops. */
async function inviteRow(sql: Sql, orgId: string, role: string | null, inviter: string): Promise<void> {
  await sql`
    INSERT INTO auth.invitation (organization_id, email, role, status, expires_at, inviter_id, created_at)
    VALUES (${orgId}, ${`inv-${Math.random().toString(36).slice(2, 10)}@northwind.example`}, ${role}, 'pending', now() + interval '2 days', ${inviter}, now())`
}
async function seatAsAuth(orgId: string, userId: string, role: string): Promise<void> {
  await authSql`INSERT INTO auth.member (organization_id, user_id, role, created_at) VALUES (${orgId}, ${userId}, ${role}, now())`
}

describe('the catalogue', () => {
  it('core.org_role is exactly ROLES_BY_ORG_TYPE — auditor_ro is gone', async () => {
    const rows = await db.migrator<{ org_type: string; role: string }[]>`SELECT org_type::text, role FROM core.org_role ORDER BY 1, 2`
    const actual: Record<string, string[]> = {}
    for (const r of rows) (actual[r.org_type] ??= []).push(r.role)
    const expected = Object.fromEntries(Object.entries(ROLES_BY_ORG_TYPE).map(([t, roles]) => [t, [...roles].sort()]))
    expect(actual).toEqual(expected)
  })
})

describe('a seat carries one role of its organisation\'s type, judged at COMMIT', () => {
  it('refuses an ops_admin seat in a customer organisation at COMMIT, not at the INSERT', async () => {
    const t = await makeTenant(db)
    const u = await makeUser(db)
    let inserted = false
    const err = await failure(
      db.migrator.begin(async (tx) => {
        await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u}, 'ops_admin')`
        inserted = true
      }),
    )
    expect(inserted, 'the INSERT itself passes — the check is deferred').toBe(true)
    expect(err).toMatch(/^role_not_in_org: ops_admin is not a role of a customer organisation/)
    expect(await db.migrator`SELECT 1 FROM auth.member WHERE user_id = ${u}`).toHaveLength(0)
  })

  it('refuses every foreign role in every organisation type, and admits every own role', async () => {
    const orgs: Record<string, string> = {
      customer: (await makeTenant(db)).id,
      provider: (await makeTenant(db, { orgType: 'provider' })).id,
      te_staff: (await singletonTenant(db, 'te_staff')).id,
      benchmark_admin: (await singletonTenant(db, 'benchmark_admin')).id,
      regulator_readonly: (await makeTenant(db, { orgType: 'regulator_readonly' })).id,
    }
    const wrong: string[] = []
    for (const [orgType, orgId] of Object.entries(orgs)) {
      const own = ROLES_BY_ORG_TYPE[orgType as keyof typeof ROLES_BY_ORG_TYPE] as readonly string[]
      for (const role of ALL) {
        const u = await makeUser(db)
        const err = await failure(addMember(db, orgId, u, role))
        const fits = own.includes(role)
        if (fits && err !== null) wrong.push(`${role}@${orgType} refused: ${err}`)
        if (!fits && !/^role_not_in_org:/.test(err ?? '')) wrong.push(`${role}@${orgType} admitted`)
      }
    }
    expect(wrong).toEqual([])
  })

  /* Round 3 · Stage 3 (0107 §1): `trader` is a row of core.org_role for customers and nothing
     else — a trader seat fits a customer organisation and is refused in every other type. */
  it('the trader: a customer role, refused in a provider, staff, index or regulator organisation', async () => {
    const [row] = await db.migrator<{ org_types: string[] }[]>`SELECT array_agg(org_type::text) AS org_types FROM core.org_role WHERE role = 'trader'`
    expect(row.org_types).toEqual(['customer'])
    const customer = await makeTenant(db)
    expect(await failure(addMember(db, customer.id, await makeUser(db), 'trader'))).toBeNull()
    const elsewhere = [
      (await makeTenant(db, { orgType: 'provider' })).id,
      (await singletonTenant(db, 'te_staff')).id,
      (await singletonTenant(db, 'benchmark_admin')).id,
      (await makeTenant(db, { orgType: 'regulator_readonly' })).id,
    ]
    for (const orgId of elsewhere) {
      expect(await failure(addMember(db, orgId, await makeUser(db), 'trader'))).toMatch(/^role_not_in_org: trader/)
    }
    for (const role of ['trader,owner', 'Trader']) {
      expect(await failure(addMember(db, customer.id, await makeUser(db), role)), role).toMatch(/^role_not_in_org:/)
    }
  })

  it('refuses a comma-joined Better Auth role, an unknown slug and a case variant', async () => {
    const t = await makeTenant(db)
    for (const role of ['owner,signing_officer', 'auditor_ro', 'Owner', '']) {
      expect(await failure(addMember(db, t.id, await makeUser(db), role)), role).toMatch(/^role_not_in_org:/)
    }
  })

  it('refuses a role UPDATE to a foreign role, and admits one to an own role', async () => {
    const t = await makeTenant(db)
    const u = await makeUser(db)
    await addMember(db, t.id, u, 'viewer')
    expect(await failure(db.migrator`UPDATE auth.member SET role = 'index_admin' WHERE user_id = ${u}`)).toMatch(/^role_not_in_org: index_admin/)
    expect(await failure(db.migrator`UPDATE auth.member SET role = 'finance' WHERE user_id = ${u}`)).toBeNull()
    expect((await db.migrator<{ role: string }[]>`SELECT role FROM auth.member WHERE user_id = ${u}`)[0].role).toBe('finance')
  })

  it('judges the row as it is at COMMIT: the seat before its tenant row, a misfit corrected, a misfit deleted', async () => {
    const u1 = await makeUser(db)
    const slug = `late-tenant-${Date.now()}`
    // createTenant's own order is organisation → tenant → member; the deferral also admits the seat first.
    expect(
      await failure(
        db.migrator.begin(async (tx) => {
          const [org] = await tx<{ id: string }[]>`INSERT INTO auth.organization (name, slug) VALUES ('Late', ${slug}) RETURNING id`
          await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${org.id}, ${u1}, 'owner')`
          await tx`INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address)
                   VALUES (${org.id}, ${slug}, 'Late', 'customer', 'T0', 'US', 'US', '{"country":"US"}'::jsonb)`
        }),
      ),
    ).toBeNull()

    const t = await makeTenant(db)
    const u2 = await makeUser(db)
    expect(
      await failure(
        db.migrator.begin(async (tx) => {
          await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u2}, 'ops_admin')`
          await tx`UPDATE auth.member SET role = 'viewer' WHERE user_id = ${u2}`
        }),
      ),
      'a misfit corrected before COMMIT',
    ).toBeNull()

    const u3 = await makeUser(db)
    expect(
      await failure(
        db.migrator.begin(async (tx) => {
          await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u3}, 'ops_admin')`
          await tx`DELETE FROM auth.member WHERE user_id = ${u3}`
        }),
      ),
      'a misfit deleted before COMMIT',
    ).toBeNull()

    const u4 = await makeUser(db)
    expect(
      await failure(
        db.migrator.begin(async (tx) => {
          await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u4}, 'viewer')`
          await tx`UPDATE auth.member SET role = 'desk' WHERE user_id = ${u4}`
        }),
      ),
      'a fitting seat spoiled before COMMIT',
    ).toMatch(/^role_not_in_org: desk/)
  })
})

describe('an invitation offers one role of its organisation\'s type', () => {
  it('refuses an invitation to a foreign, comma-joined or null role; admits an own role', async () => {
    const t = await makeTenant(db)
    const inviter = await makeUser(db)
    await addMember(db, t.id, inviter, 'owner')
    expect(await failure(inviteRow(db.migrator, t.id, 'ops_admin', inviter))).toMatch(/^role_not_in_org: ops_admin/)
    expect(await failure(inviteRow(db.migrator, t.id, 'index_admin', inviter))).toMatch(/^role_not_in_org: index_admin/)
    expect(await failure(inviteRow(db.migrator, t.id, 'owner,admin', inviter))).toMatch(/^role_not_in_org:/)
    expect(await failure(inviteRow(db.migrator, t.id, null, inviter))).toMatch(/^role_not_in_org: null/)
    expect(await failure(inviteRow(db.migrator, t.id, 'viewer', inviter))).toBeNull()
    expect(await failure(db.migrator`UPDATE auth.invitation SET role = 'reader' WHERE organization_id = ${t.id}`)).toMatch(/^role_not_in_org: reader/)
    // Accepting (a status change) is not a role change and does not re-judge the row.
    expect(await failure(db.migrator`UPDATE auth.invitation SET status = 'accepted' WHERE organization_id = ${t.id}`)).toBeNull()
  })
})

describe('the three roles that write seats', () => {
  it('app_auth — Better Auth accepting an invitation — has no USAGE on schema core and still writes a fitting seat', async () => {
    const [grant] = await db.migrator<{ usage: boolean }[]>`SELECT has_schema_privilege('app_auth', 'core', 'USAGE') AS usage`
    expect(grant.usage, 'ADR-10: app_auth is the auth schema only').toBe(false)
    const t = await makeTenant(db)
    expect(await failure(seatAsAuth(t.id, await makeUser(db), 'finance'))).toBeNull()
    expect(await failure(seatAsAuth(t.id, await makeUser(db), 'ops_admin'))).toMatch(/^role_not_in_org:/)
    // An officer seat is an owner's to give (0106, SEC2-002): app_auth writes one only from an
    // owner's invitation for that person and that role — Better Auth flips the invitation to
    // `accepted` before it writes the seat — and is refused it without one. 0106's trigger is a
    // definer too, so app_auth's missing USAGE on core stops neither answer.
    const owner = await makeUser(db)
    await addMember(db, t.id, owner, 'owner')
    const officer = await makeUser(db)
    expect(await failure(seatAsAuth(t.id, officer, 'buyer_officer'))).toMatch(/^officer_by_owner_only:/)
    const [who] = await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${officer}`
    await db.migrator`
      INSERT INTO auth.invitation (organization_id, email, role, status, expires_at, inviter_id, created_at)
      VALUES (${t.id}, ${who.email}, 'buyer_officer', 'accepted', now() + interval '2 days', ${owner}, now())`
    expect(await failure(seatAsAuth(t.id, officer, 'buyer_officer'))).toBeNull()
  })

  it('before 0100 app_auth could not seat anyone at all — invitation acceptance was broken: the INVOKER barrier trigger reads core', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const customer = await makeTenant(db)
    await db.migrator`ALTER FUNCTION auth.assert_barrier_membership() SECURITY INVOKER`
    try {
      expect(await failure(seatAsAuth(customer.id, await makeUser(db), 'viewer'))).toMatch(/permission denied for schema core/)
      expect(await failure(seatAsAuth(staff.id, await makeUser(db), 'desk'))).toMatch(/permission denied for schema core/)
    } finally {
      await db.migrator`ALTER FUNCTION auth.assert_barrier_membership() SECURITY DEFINER`
    }
  })

  it('app_auth writes a seat in the operating organisation too — the barrier trigger reads core as its owner', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const bench = await singletonTenant(db, 'benchmark_admin')
    const u = await makeUser(db)
    expect(await failure(seatAsAuth(staff.id, u, 'desk'))).toBeNull()
    // …and the barrier itself still holds for that same role.
    expect(await failure(seatAsAuth(bench.id, u, 'index_analyst'))).toMatch(/barrier_membership/)
  })

  it('app_auth — Better Auth creating an invitation — writes a fitting one and is refused a foreign one', async () => {
    const t = await makeTenant(db)
    const inviter = await makeUser(db)
    await addMember(db, t.id, inviter, 'owner')
    expect(await failure(inviteRow(authSql, t.id, 'finance', inviter))).toBeNull()
    expect(await failure(inviteRow(authSql, t.id, 'index_admin', inviter))).toMatch(/^role_not_in_org:/)
  })

  it('app_staff — createTenant — writes the organisation, its tenant row and its first seat in one transaction', async () => {
    const owner = await makeUser(db)
    const slug = `staff-made-${Date.now()}`
    const err = await failure(
      db.as('app_staff', { userId: null, env: 'test' }, async (tx) => {
        const [org] = await tx<{ id: string }[]>`INSERT INTO auth.organization (name, slug) VALUES ('Staff Made', ${slug}) RETURNING id`
        await tx`INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address)
                 VALUES (${org.id}, ${slug}, 'Staff Made', 'customer', 'T0', 'US', 'US', '{"country":"US"}'::jsonb)`
        await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${org.id}, ${owner}, 'owner')`
      }),
    )
    expect(err).toBeNull()
    expect(
      await failure(db.as('app_staff', { userId: null, env: 'test' }, (tx) => tx`UPDATE auth.member SET role = 'ops_admin' WHERE user_id = ${owner}`)),
    ).toMatch(/^role_not_in_org:/)
  })

  /* Round 3 · Stage 3 (the demo set, db/seed/demo-set.ts): the seed seats exactly the twenty
     people of the demo — Northwind's Trader among them, written directly by the migrator — and,
     under SEED_SCENARIO=gate, one more seat for every role the demo lacks, so every role of
     ALL_ROLES has a seat for the smoke sweep. Not one seat misfits its organisation's type. */
  it('app_migrator — the seed — seats the demo set\'s twenty people, a Trader among them, and under `gate` every role, without a single misfit', async () => {
    const was = process.env.DATABASE_MIGRATOR_URL
    const scenarioWas = process.env.SEED_SCENARIO
    process.env.DATABASE_MIGRATOR_URL = withDatabase(was as string, seedDb.name)
    const { runSeed } = await import('../../db/seed/index')
    const misfits = () => seedDb.migrator`
      SELECT m.role, t.org_type FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id
       WHERE NOT EXISTS (SELECT 1 FROM core.org_role r WHERE r.org_type = t.org_type AND r.role = m.role)`
    try {
      process.env.SEED_SCENARIO = 'walkthrough'
      await runSeed({ only: ['reference', 'tenants', 'auth'], log: () => {} })
      const [seats] = await seedDb.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.member`
      expect(seats.n).toBe(20)
      const [trader] = await seedDb.migrator<{ n: number }[]>`
        SELECT count(*)::int AS n FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id
         WHERE m.role = 'trader' AND t.slug = 'northwind'`
      expect(trader.n, 'a trader seat exists (Northwind)').toBe(1)
      expect(await misfits()).toEqual([])

      process.env.SEED_SCENARIO = 'gate'
      await runSeed({ only: ['reference', 'tenants', 'auth'], log: () => {} })
      const roles = (await seedDb.migrator<{ role: string }[]>`SELECT DISTINCT role FROM auth.member ORDER BY 1`).map((r) => r.role)
      expect(roles).toEqual([...ALL].sort())
      const [coverage] = await seedDb.migrator<{ n: number }[]>`
        SELECT count(*)::int AS n FROM auth.member m JOIN auth."user" u ON u.id = m.user_id WHERE u.email LIKE 'coverage-%'`
      expect(coverage.n, 'one coverage seat per role the demo lacks').toBe(ALL.length - 17)
      expect(await misfits()).toEqual([])
    } finally {
      process.env.DATABASE_MIGRATOR_URL = was
      if (scenarioWas === undefined) delete process.env.SEED_SCENARIO
      else process.env.SEED_SCENARIO = scenarioWas
    }
  }, 180_000)
})

describe('the functions and the triggers', () => {
  it('are SECURITY DEFINER, search_path pinned, and callable by no role and not by PUBLIC', async () => {
    const rows = await db.migrator<{ fn: string; definer: boolean; config: string[] | null; public_exec: boolean; auth: boolean; staff: boolean; tenant: boolean }[]>`
      SELECT p.proname AS fn, p.prosecdef AS definer, p.proconfig AS config,
             EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') AS public_exec,
             has_function_privilege('app_auth', p.oid, 'EXECUTE') AS auth,
             has_function_privilege('app_staff', p.oid, 'EXECUTE') AS staff,
             has_function_privilege('app_tenant', p.oid, 'EXECUTE') AS tenant
        FROM pg_proc p WHERE p.pronamespace = 'auth'::regnamespace
         AND p.proname IN ('assert_role_fits_org', 'assert_barrier_membership')
       ORDER BY 1`
    expect(rows).toEqual([
      { fn: 'assert_barrier_membership', definer: true, config: ['search_path=pg_catalog, pg_temp'], public_exec: false, auth: false, staff: false, tenant: false },
      { fn: 'assert_role_fits_org', definer: true, config: ['search_path=pg_catalog, pg_temp'], public_exec: false, auth: false, staff: false, tenant: false },
    ])
  })

  it('are constraint triggers, DEFERRABLE INITIALLY DEFERRED, on the member and the invitation', async () => {
    const rows = await db.migrator<{ tg: string; tbl: string; deferrable: boolean; initdeferred: boolean }[]>`
      SELECT tg.tgname AS tg, tg.tgrelid::regclass::text AS tbl, tg.tgdeferrable AS deferrable, tg.tginitdeferred AS initdeferred
        FROM pg_trigger tg WHERE tg.tgname IN ('member_role_fits_org', 'invitation_role_fits_org') ORDER BY 1`
    expect(rows).toEqual([
      { tg: 'invitation_role_fits_org', tbl: 'auth.invitation', deferrable: true, initdeferred: true },
      { tg: 'member_role_fits_org', tbl: 'auth.member', deferrable: true, initdeferred: true },
    ])
  })
})

describe('the migration refuses to apply over data that already breaks the rule', () => {
  /** Writes a row the triggers would refuse, as the superuser with triggers off — the state a
   *  database could be in before 0100. */
  async function smuggle(q: (tx: Sql) => Promise<unknown>): Promise<void> {
    await db.admin.begin(async (tx) => {
      await tx`SET LOCAL session_replication_role = replica`
      await q(tx as unknown as Sql)
    })
  }
  const apply = () => db.migrator.begin((tx) => tx.unsafe(MIGRATION))

  it('re-applies cleanly (idempotent) over data that fits', async () => {
    expect(await failure(apply())).toBeNull()
    expect(await failure(apply())).toBeNull()
  })

  it('refuses over a misfit seat, naming it', async () => {
    const t = await makeTenant(db)
    const u = await makeUser(db)
    await smuggle((tx) => tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u}, 'index_admin')`)
    expect(await failure(apply())).toMatch(/^0100: seats whose role is not a role of their organisation's type .*index_admin in a customer organisation/)
    await db.migrator`DELETE FROM auth.member WHERE user_id = ${u}`
    expect(await failure(apply())).toBeNull()
  })

  it('refuses over an auditor_ro seat before deleting the catalogue row it names', async () => {
    const t = await makeTenant(db)
    const u = await makeUser(db)
    await smuggle((tx) => tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${t.id}, ${u}, 'auditor_ro')`)
    expect(await failure(apply())).toMatch(/^0100: a seat or a pending invitation holds auditor_ro/)
    await db.migrator`DELETE FROM auth.member WHERE user_id = ${u}`
  })

  it('refuses over a pending misfit invitation, and ignores a spent one', async () => {
    const t = await makeTenant(db)
    const inviter = await makeUser(db)
    await addMember(db, t.id, inviter, 'owner')
    await smuggle((tx) => inviteRow(tx, t.id, 'desk_lead', inviter))
    expect(await failure(apply())).toMatch(/^0100: pending invitations whose role is not a role of their organisation's type .*desk_lead/)
    await db.migrator`UPDATE auth.invitation SET status = 'canceled' WHERE organization_id = ${t.id} AND role = 'desk_lead'`
    expect(await failure(apply())).toBeNull()
  })
})
