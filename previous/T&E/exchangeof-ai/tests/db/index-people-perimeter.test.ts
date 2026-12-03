/* T7 · index people minimisation (0708; founder answer 5, 25 Sep 2026; DECISIONS-SPEC D5, A-LP4;
   decisions/least-privilege.md §5 LP-4).

   Through the door the application uses — app_login, SET LOCAL ROLE app_index, app.role and
   app.user_id set as lib/db/withSession.ts sets them:

     · an index_analyst session reads only its own conflict declarations and its own
       trading-prohibition records; without a user id it reads none (fail closed);
     · index_admin, oversight_member and a NULL-role session (the index jobs, an action's write)
       read every row; the regulator reads every row;
     · `index.v_person` names people and carries no email;
     · the conflict register's write path (addCoiAction's INSERT … RETURNING, a review UPDATE) is
       unchanged for the seats that hold `index.coi.write`;
     · the catalog carries the named policies, so a later migration cannot quietly drop them. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('index-people-perimeter')

let bench: string
let admin: string
let analyst: string
let colleague: string

beforeAll(async () => {
  bench = (await singletonTenant(db, 'benchmark_admin')).id
  admin = await makeUser(db, { name: 'Index Admin' })
  analyst = await makeUser(db, { name: 'Index Analyst' })
  colleague = await makeUser(db, { name: 'Oversight Member' })
  await addMember(db, bench, admin, 'index_admin')
  await addMember(db, bench, analyst, 'index_analyst')
  await addMember(db, bench, colleague, 'oversight_member')
  // The migrator writes the fixtures: 0708's migrator_all is what lets it, under FORCE.
  for (const u of [analyst, colleague]) {
    await db.migrator`INSERT INTO index.coi_register (user_id, nature, mitigation) VALUES (${u}, 'Declared interest (fixture)', 'Recused')`
    await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${u}, ${bench}, now())`
  }
})

const ours = () => new Set([analyst, colleague])

/** The fixture people whose rows this session reads, sorted — other rows in the clone are ignored. */
async function readers(table: 'index.coi_register' | 'core.trading_prohibition_record', role: 'app_index' | 'app_regulator', roleSlug: string | null, userId: string | null): Promise<string[]> {
  const got = await db.as(role, { userId, roleSlug }, (tx: Sql) =>
    table === 'index.coi_register'
      ? tx<{ u: string }[]>`SELECT user_id::text AS u FROM index.coi_register`
      : tx<{ u: string }[]>`SELECT user_id::text AS u FROM core.trading_prohibition_record`,
  )
  return got.map((r) => r.u).filter((u) => ours().has(u)).sort()
}

const both = () => [analyst, colleague].sort()

describe('the conflict register (index.coi_register)', () => {
  it('shows an analyst only their own declarations', async () => {
    expect(await readers('index.coi_register', 'app_index', 'index_analyst', analyst)).toEqual([analyst])
  })

  it('shows an analyst session with no user id nothing', async () => {
    expect(await readers('index.coi_register', 'app_index', 'index_analyst', null)).toEqual([])
  })

  it('shows index_admin, oversight and a NULL-role session every declaration', async () => {
    expect(await readers('index.coi_register', 'app_index', 'index_admin', admin)).toEqual(both())
    expect(await readers('index.coi_register', 'app_index', 'oversight_member', colleague)).toEqual(both())
    expect(await readers('index.coi_register', 'app_index', null, null)).toEqual(both())
  })

  it('shows the regulator every declaration', async () => {
    expect(await readers('index.coi_register', 'app_regulator', 'reader', null)).toEqual(both())
  })

  it('keeps the write path for a seat holding index.coi.write (INSERT … RETURNING, then a review)', async () => {
    const written = await db.as('app_index', { userId: admin, roleSlug: 'index_admin' }, async (tx: Sql) => {
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO index.coi_register (user_id, nature, mitigation) VALUES (${colleague}, 'Second declaration (fixture)', NULL) RETURNING id::text AS id`
      const reviewed = await tx`UPDATE index.coi_register SET reviewed_by = ${admin}, reviewed_at = now() WHERE id = ${row.id}::uuid`
      return { id: row.id, reviewed: reviewed.count }
    })
    expect(written.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(written.reviewed).toBe(1)
  })
})

describe('the trading-prohibition records (core.trading_prohibition_record)', () => {
  it('shows an analyst only their own records', async () => {
    expect(await readers('core.trading_prohibition_record', 'app_index', 'index_analyst', analyst)).toEqual([analyst])
  })

  it('shows an analyst session with no user id nothing', async () => {
    expect(await readers('core.trading_prohibition_record', 'app_index', 'index_analyst', null)).toEqual([])
  })

  it('shows index_admin, oversight and a NULL-role session every benchmark_admin record', async () => {
    expect(await readers('core.trading_prohibition_record', 'app_index', 'index_admin', admin)).toEqual(both())
    expect(await readers('core.trading_prohibition_record', 'app_index', 'oversight_member', colleague)).toEqual(both())
    expect(await readers('core.trading_prohibition_record', 'app_index', null, null)).toEqual(both())
  })

  it('shows the regulator every record', async () => {
    expect(await readers('core.trading_prohibition_record', 'app_regulator', 'reader', null)).toEqual(both())
  })
})

describe('the index side names people and reads no email (index.v_person)', () => {
  it('has the columns id and name, and nothing else', async () => {
    const cols = await db.migrator<{ c: string }[]>`
      SELECT column_name AS c FROM information_schema.columns WHERE table_schema = 'index' AND table_name = 'v_person' ORDER BY ordinal_position`
    expect(cols.map((r) => r.c)).toEqual(['id', 'name'])
  })

  it('refuses a read of email as a missing column', async () => {
    await expect(
      db.as('app_index', { userId: admin, roleSlug: 'index_admin' }, (tx: Sql) => tx`SELECT email FROM index.v_person`),
    ).rejects.toMatchObject({ code: '42703' })
  })

  it("still names every one of the administrator's people, to an analyst too", async () => {
    const names = await db.as('app_index', { userId: analyst, roleSlug: 'index_analyst' }, (tx: Sql) =>
      tx<{ id: string; name: string }[]>`SELECT id::text AS id, name FROM index.v_person`,
    )
    const byId = new Map(names.map((n) => [n.id, n.name]))
    expect(byId.get(admin)).toBe('Index Admin')
    expect(byId.get(colleague)).toBe('Oversight Member')
    expect(byId.get(analyst)).toBe('Index Analyst')
  })
})

describe('the catalog carries 0708 by name', () => {
  it('forces row-level security on the conflict register, with its five policies', async () => {
    const [t] = await db.migrator<{ rls: boolean; forced: boolean; policies: string[] }[]>`
      SELECT c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
             coalesce((SELECT array_agg(p.polname::text ORDER BY p.polname) FROM pg_policy p WHERE p.polrelid = c.oid), '{}') AS policies
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'index' AND c.relname = 'coi_register'`
    expect(t).toMatchObject({ rls: true, forced: true })
    expect(t.policies).toEqual(['index_i', 'index_r', 'index_u', 'migrator_all', 'reg_r'])
  })

  it('narrows the prohibition records with a RESTRICTIVE select policy for app_index only', async () => {
    const [p] = await db.migrator<{ permissive: string; cmd: string; roles: string[] }[]>`
      SELECT permissive, cmd, roles::text[] AS roles FROM pg_policies
       WHERE schemaname = 'core' AND tablename = 'trading_prohibition_record' AND policyname = 'index_analyst_own'`
    expect(p).toMatchObject({ permissive: 'RESTRICTIVE', cmd: 'SELECT', roles: ['app_index'] })
  })
})
