/* The staff email barrier (debt register #60; 0110; SECURITY-R2 SEC2-047).

   app_staff used to read auth."user" whole, and the mask on /admin/users was a property of two
   queries. Now:

     · app_staff holds SELECT on every column of auth."user" but `email` (column grants), and so
       does app_compliance, which inherits it; a statement naming the address fails 42501, while
       the roster reads (names, status, two-step) and the status update keep working;
     · `auth.v_user_masked` is the operating side's list: the address cut in the database to its
       first character and its domain, and no column holds more;
     · `auth.email_for_mail(id)` answers a mail sender the whole address of one person;
     · `auth.email_reveal(id)` answers only after the caller's own `admin.users.reveal_email` audit
       row for that person, with a reason, in the last five minutes of business time;
     · `auth.user_id_by_email(text)` answers whose account a known address is (an id, never an
       address); `auth.seat_email(org, id)` a colleague's address for one organisation's list;
     · each is a SECURITY DEFINER with a pinned search_path owned by the migrator, EXECUTE app_staff
       only — never PUBLIC, app_tenant, app_index or app_regulator;
     · the regulator and Better Auth's own role keep the whole table. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('staff_email_barrier')

type Mods = {
  audit: typeof import('@/lib/queries/auth/audit')
  client: typeof import('@/lib/db/client')
}
let m: Mods

let staffOrg: string
let customer: string
let opsAdmin: string
let otherAdmin: string
let dana: string
let loner: string

const DANA = 'Dana.Kaya@northwind.example'

beforeAll(async () => {
  // The application modules read DATABASE_URL when first imported: point it at this file's clone.
  const u = new URL(process.env.DATABASE_URL as string)
  u.pathname = `/${db.name}`
  process.env.DATABASE_URL = u.toString()
  m = {
    audit: await import('@/lib/queries/auth/audit'),
    client: await import('@/lib/db/client'),
  }
  staffOrg = (await singletonTenant(db, 'te_staff')).id
  customer = (await makeTenant(db, { name: 'Northwind Ltd' })).id
  opsAdmin = await makeUser(db, { name: 'Ops Admin' })
  await addMember(db, staffOrg, opsAdmin, 'ops_admin')
  otherAdmin = await makeUser(db, { name: 'Other Admin' })
  await addMember(db, staffOrg, otherAdmin, 'ops_admin')
  dana = await makeUser(db, { name: 'Dana Kaya', email: DANA })
  await addMember(db, customer, dana, 'owner')
  loner = await makeUser(db, { name: 'No Seat', email: 'loner@elsewhere.example' })
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

const DEFINERS = ['auth.email_for_mail(uuid)', 'auth.email_reveal(uuid)', 'auth.user_id_by_email(text)', 'auth.seat_email(uuid,uuid)'] as const

function denied(e: unknown): string | undefined {
  return typeof e === 'object' && e !== null ? (e as { code?: string }).code : undefined
}

async function failsWith(p: Promise<unknown>): Promise<{ code?: string; message: string }> {
  try {
    await p
  } catch (e) {
    return { code: denied(e), message: e instanceof Error ? e.message : String(e) }
  }
  throw new Error('expected the statement to be refused')
}

describe('the column grants (0110 §1)', () => {
  it('gives app_staff SELECT on every column of auth."user" but email — and no table-level SELECT', async () => {
    const cols = await db.admin<{ column: string; staff: boolean; compliance: boolean; regulator: boolean; auth: boolean }[]>`
      SELECT a.attname AS column,
             has_column_privilege('app_staff', 'auth."user"'::regclass, a.attname, 'SELECT') AS staff,
             has_column_privilege('app_compliance', 'auth."user"'::regclass, a.attname, 'SELECT') AS compliance,
             has_column_privilege('app_regulator', 'auth."user"'::regclass, a.attname, 'SELECT') AS regulator,
             has_column_privilege('app_auth', 'auth."user"'::regclass, a.attname, 'SELECT') AS auth
        FROM pg_attribute a
       WHERE a.attrelid = 'auth."user"'::regclass AND a.attnum > 0 AND NOT a.attisdropped
       ORDER BY a.attnum`
    expect(cols.length).toBeGreaterThan(10)
    for (const c of cols) {
      const expected = c.column !== 'email'
      expect(c.staff, `app_staff SELECT ${c.column}`).toBe(expected)
      expect(c.compliance, `app_compliance SELECT ${c.column}`).toBe(expected)
      expect(c.regulator, `app_regulator SELECT ${c.column}`).toBe(true)
      expect(c.auth, `app_auth SELECT ${c.column}`).toBe(true)
    }
    const [t] = await db.admin<{ staff: boolean; compliance: boolean; regulator: boolean; tenant: boolean; idx: boolean }[]>`
      SELECT has_table_privilege('app_staff', 'auth."user"', 'SELECT') AS staff,
             has_table_privilege('app_compliance', 'auth."user"', 'SELECT') AS compliance,
             has_table_privilege('app_regulator', 'auth."user"', 'SELECT') AS regulator,
             has_table_privilege('app_tenant', 'auth."user"', 'SELECT') AS tenant,
             has_table_privilege('app_index', 'auth."user"', 'SELECT') AS idx`
    expect(t).toEqual({ staff: false, compliance: false, regulator: true, tenant: false, idx: false })
  })

  it('refuses a staff — and a compliance — statement that names the address, whole or in a predicate', async () => {
    for (const role of ['app_staff', 'app_compliance'] as const) {
      const whole = await failsWith(db.as(role, { userId: opsAdmin }, (tx) => tx`SELECT email FROM auth."user" WHERE id = ${dana}::uuid`))
      expect(whole.code, role).toBe('42501')
      const probe = await failsWith(db.as(role, { userId: opsAdmin }, (tx) => tx`SELECT id FROM auth."user" WHERE lower(email) = lower(${DANA})`))
      expect(probe.code, role).toBe('42501')
      const star = await failsWith(db.as(role, { userId: opsAdmin }, (tx) => tx`SELECT * FROM auth."user" WHERE id = ${dana}::uuid`))
      expect(star.code, role).toBe('42501')
    }
  })

  it('keeps the roster reads and the status update working for staff', async () => {
    const [r] = await db.as('app_staff', { userId: opsAdmin }, (tx) =>
      tx<{ name: string; status: string; two_factor_enabled: boolean }[]>`
        SELECT u.name, u.status, u.two_factor_enabled FROM auth.member m JOIN auth."user" u ON u.id = m.user_id
         WHERE m.organization_id = ${customer}::uuid`,
    )
    expect(r).toMatchObject({ name: 'Dana Kaya', status: 'active', two_factor_enabled: false })
    const woke = await db.as('app_staff', { userId: opsAdmin }, (tx) =>
      tx<{ id: string }[]>`UPDATE auth."user" SET status = 'active' WHERE id = ${dana}::uuid RETURNING id::text`,
    )
    expect(woke).toEqual([{ id: dana }])
  })

  it('leaves the regulator reading the whole table', async () => {
    const [r] = await db.as('app_regulator', { userId: opsAdmin }, (tx) => tx<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${dana}::uuid`)
    expect(r.email).toBe(DANA)
  })
})

describe('auth.v_user_masked (0110 §2)', () => {
  it('cuts the address to its first character and its domain, and holds no whole address', async () => {
    const [r] = await db.as('app_staff', { userId: opsAdmin }, (tx) =>
      tx<{ name: string; email_masked: string }[]>`SELECT name, email_masked FROM auth.v_user_masked WHERE id = ${dana}::uuid`,
    )
    expect(r).toEqual({ name: 'Dana Kaya', email_masked: 'D•••@northwind.example' })
    const cols = await db.admin<{ column: string }[]>`
      SELECT a.attname AS column FROM pg_attribute a
       WHERE a.attrelid = 'auth.v_user_masked'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`
    expect(cols.map((c) => c.column)).not.toContain('email')
    const all = await db.as('app_compliance', { userId: opsAdmin }, (tx) => tx<{ email_masked: string }[]>`SELECT email_masked FROM auth.v_user_masked`)
    for (const row of all) expect(row.email_masked).toMatch(/^.?•••@/)
  })

  it('is a security_barrier view that app_staff reads and no tenant, index seat or PUBLIC does', async () => {
    const [v] = await db.admin<{ barrier: boolean; staff: boolean; tenant: boolean; idx: boolean; pub: boolean; owner: string }[]>`
      SELECT coalesce('security_barrier=true' = ANY (c.reloptions), false) AS barrier,
             pg_get_userbyid(c.relowner) AS owner,
             has_table_privilege('app_staff', c.oid, 'SELECT') AS staff,
             has_table_privilege('app_tenant', c.oid, 'SELECT') AS tenant,
             has_table_privilege('app_index', c.oid, 'SELECT') AS idx,
             EXISTS (SELECT 1 FROM aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) x WHERE x.grantee = 0) AS pub
        FROM pg_class c WHERE c.oid = 'auth.v_user_masked'::regclass`
    expect(v).toEqual({ barrier: true, owner: 'app_migrator', staff: true, tenant: false, idx: false, pub: false })
  })
})

describe('the definer doors (0110 §3–§6)', () => {
  it.each(DEFINERS)('%s is a pinned SECURITY DEFINER owned by the migrator, EXECUTE app_staff only', async (fn) => {
    const [p] = await db.admin<{ definer: boolean; config: string[] | null; owner: string; public_exec: boolean; staff: boolean; compliance: boolean; tenant: boolean; idx: boolean; reg: boolean; login: boolean }[]>`
      SELECT p.prosecdef AS definer, p.proconfig AS config, pg_get_userbyid(p.proowner) AS owner,
             EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') AS public_exec,
             has_function_privilege('app_staff', p.oid, 'EXECUTE') AS staff,
             has_function_privilege('app_compliance', p.oid, 'EXECUTE') AS compliance,
             has_function_privilege('app_tenant', p.oid, 'EXECUTE') AS tenant,
             has_function_privilege('app_index', p.oid, 'EXECUTE') AS idx,
             has_function_privilege('app_regulator', p.oid, 'EXECUTE') AS reg,
             has_function_privilege('app_login', p.oid, 'EXECUTE') AS login
        FROM pg_proc p WHERE p.oid = ${fn}::regprocedure`
    expect(p).toMatchObject({ definer: true, owner: 'app_migrator', public_exec: false, staff: true, compliance: true, tenant: false, idx: false, reg: false, login: false })
    expect(p.config).toContain('search_path=pg_catalog, pg_temp')
  })

  it('email_for_mail answers one person\'s whole address, and null for nobody', async () => {
    const [r] = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ dana: string | null; nobody: string | null }[]>`SELECT auth.email_for_mail(${dana}::uuid) AS dana, auth.email_for_mail(gen_random_uuid()) AS nobody`,
    )
    expect(r).toEqual({ dana: DANA, nobody: null })
  })

  it('user_id_by_email answers an id for a known address, whatever its case — never an address', async () => {
    const [r] = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ exact: string | null; lower: string | null; unknown: string | null; nil: string | null }[]>`
        SELECT auth.user_id_by_email(${DANA})::text AS exact, auth.user_id_by_email(${DANA.toLowerCase()})::text AS lower,
               auth.user_id_by_email('nobody@northwind.example')::text AS unknown, auth.user_id_by_email(NULL)::text AS nil`,
    )
    expect(r).toEqual({ exact: dana, lower: dana, unknown: null, nil: null })
  })

  it('seat_email answers a colleague\'s address for their own organisation only', async () => {
    const [r] = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ seat: string | null; other_org: string | null; no_seat: string | null }[]>`
        SELECT auth.seat_email(${customer}::uuid, ${dana}::uuid) AS seat,
               auth.seat_email(${staffOrg}::uuid, ${dana}::uuid) AS other_org,
               auth.seat_email(${customer}::uuid, ${loner}::uuid) AS no_seat`,
    )
    expect(r).toEqual({ seat: DANA, other_org: null, no_seat: null })
  })
})

describe('auth.email_reveal — behind the reveal\'s own audit row (0110 §4)', () => {
  /** The reveal's row, written the way revealEmailAction writes it; its `at`, for the clock. */
  async function revealRow(actor: string, person: string, reason: string | null): Promise<string> {
    const id = await m.audit.writeAudit({
      tenantId: staffOrg,
      actorUserId: actor,
      action: 'admin.users.reveal_email',
      resource: `user:${person}`,
      meta: reason === null ? {} : { reason },
      required: true,
    })
    const [row] = await db.migrator<{ at: string }[]>`SELECT to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at FROM ops.audit_event WHERE id = ${id!}::bigint`
    return row.at
  }

  /** The reveal as `actor`, with business time `minutesAfter` the row's `at`. */
  function reveal(actor: string, person: string, at: string, minutesAfter: number) {
    return db.as('app_staff', { userId: actor }, async (tx) => {
      await tx`SELECT set_config('app.now', (${at}::timestamptz + make_interval(mins => ${minutesAfter}))::text, true)`
      const [r] = await tx<{ email: string | null }[]>`SELECT auth.email_reveal(${person}::uuid) AS email`
      return r.email
    })
  }

  it('refuses with no audit row at all', async () => {
    const e = await failsWith(db.as('app_staff', { userId: opsAdmin }, (tx) => tx`SELECT auth.email_reveal(${loner}::uuid)`))
    expect(e.code).toBe('42501')
    expect(e.message).toContain('reveal_needs_audit_row')
  })

  it('answers the address after the caller\'s own row for that person, with a reason', async () => {
    const at = await revealRow(opsAdmin, dana, 'support ticket 4411')
    expect(await reveal(opsAdmin, dana, at, 0)).toBe(DANA)
    expect(await reveal(opsAdmin, dana, at, 4)).toBe(DANA)
  })

  it('refuses another operator, another person, a row with no reason, and a row older than five minutes', async () => {
    const at = await revealRow(opsAdmin, loner, 'support ticket 4412')
    expect((await failsWith(reveal(otherAdmin, loner, at, 0))).code, 'another operator').toBe('42501')
    expect((await failsWith(reveal(opsAdmin, customer, at, 0))).code, 'another person').toBe('42501')
    expect((await failsWith(reveal(opsAdmin, loner, at, 6))).code, 'stale').toBe('42501')
    const bare = await revealRow(otherAdmin, loner, null)
    expect((await failsWith(reveal(otherAdmin, loner, bare, 0))).code, 'no reason').toBe('42501')
    const short = await revealRow(otherAdmin, loner, ' x ')
    expect((await failsWith(reveal(otherAdmin, loner, short, 0))).code, 'a reason under three characters').toBe('42501')
  })

  it('refuses a session with no person (a job) whatever rows exist', async () => {
    const e = await failsWith(db.as('app_staff', { userId: null }, (tx) => tx`SELECT auth.email_reveal(${dana}::uuid)`))
    expect(e.code).toBe('42501')
  })
})
