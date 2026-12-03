/* ADR-11's one door, opened as the application opens it.

   `createTenant()` (lib/actions/auth/create-tenant.ts) is the only way an organisation comes
   into existence — waitlist approval, an invitation, or the seed — and it writes
   `auth.organization`, `core.tenant` and `auth.member` in ONE transaction as `app_staff`,
   because the first two share an id and half of that pair is worse than neither.

   Until 0022, `app_staff` held SELECT and nothing else on every auth table (0012 line 40).
   So the first statement of the only door raised 42501, `guarded()` turned it into
   `action_failed`, and `/compliance/waitlist`'s Approve button set nothing at all: the
   walkthrough's compliance step dead-ended with `core.waitlist_entry.approved_at` still
   null while the page rendered a 200 with the applicant's card on it. Nothing type-checked
   or unit-tested could see it — the privilege is missing in the database, not in the code —
   so the test is here, against a migrated database, through the same `SET LOCAL ROLE` the
   application uses.

   The second half matters as much as the first: the grant is narrow on purpose, and this
   file asserts the walls that are still standing. A staff seat may activate or suspend an
   account; it may not create or delete one, may not rewrite the address it signs in with,
   and holds nothing whatever on `auth.account`, `auth.session`, `auth.two_factor` or
   `auth.verification` — credentials and sessions stay `app_auth`'s alone (ADR-10; the session
   half since 0103, SECURITY-R1 SEC-065). */
import { describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeUser } from '../helpers/factories'

const db = testDatabase('staff_auth_writes')

const STAFF = { userId: null as string | null, env: 'test' }

/** The postgres error code, when the driver raised one. */
async function codeOf(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn()
    return null
  } catch (e) {
    return typeof e === 'object' && e !== null && 'code' in e ? ((e as { code?: string }).code ?? null) : null
  }
}

describe('app_staff can perform the auth.* writes ADR-11 gives it, and no others', () => {
  it('creates an organisation, its tenant row and its first seat in one transaction (createTenant)', async () => {
    const owner = await makeUser(db, { status: 'waitlisted' })
    const slug = `cartwright-${Date.now().toString(36)}`

    const orgId = await db.as('app_staff', STAFF, async (tx) => {
      const [org] = await tx<{ id: string }[]>`
        INSERT INTO auth.organization (name, slug) VALUES ('Cartwright Analytics Ltd', ${slug}) RETURNING id
      `
      await tx`
        INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency,
                                 registered_address, corporate_domain, primary_timezone)
        VALUES (${org.id}, ${slug}, 'Cartwright Analytics Ltd', 'customer'::core.org_type, 'T0'::core.kyb_tier,
                'GB', 'GB', '{"country":"GB"}'::jsonb, 'cartwright.example', 'UTC')
      `
      await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${org.id}, ${owner}, 'owner')`
      return org.id
    })

    const [tenant] = await db.migrator<{ org_type: string; jurisdiction: string }[]>`
      SELECT org_type::text, jurisdiction FROM core.tenant WHERE id = ${orgId}
    `
    expect(tenant.org_type).toBe('customer')
    expect(tenant.jurisdiction).toBe('GB')
    const [seat] = await db.migrator<{ role: string }[]>`SELECT role FROM auth.member WHERE organization_id = ${orgId}`
    expect(seat.role).toBe('owner')
  })

  it('activates the applicant the approval admits (auth."user".status)', async () => {
    const applicant = await makeUser(db, { status: 'waitlisted' })
    await db.as('app_staff', STAFF, (tx) => tx`UPDATE auth."user" SET status = 'active' WHERE id = ${applicant}`)
    const [row] = await db.migrator<{ status: string }[]>`SELECT status FROM auth."user" WHERE id = ${applicant}`
    expect(row.status).toBe('active')
  })

  it('renames an organisation, changes a seat and removes one (organization.ts, members.ts)', async () => {
    const owner = await makeUser(db)
    const colleague = await makeUser(db)
    const slug = `renamed-${Date.now().toString(36)}`
    const orgId = await db.as('app_staff', STAFF, async (tx) => {
      const [org] = await tx<{ id: string }[]>`INSERT INTO auth.organization (name, slug) VALUES ('Before', ${slug}) RETURNING id`
      // The same trigger ADR-11 leans on: a seat needs the tenant row the door writes.
      await tx`
        INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address)
        VALUES (${org.id}, ${slug}, 'Before', 'customer'::core.org_type, 'T0'::core.kyb_tier, 'US', 'US', '{"country":"US"}'::jsonb)
      `
      await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${org.id}, ${owner}, 'owner')`
      await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${org.id}, ${colleague}, 'viewer')`
      return org.id
    })
    const roleOf = async (userId: string) =>
      (await db.migrator<{ role: string }[]>`SELECT role FROM auth.member WHERE organization_id = ${orgId} AND user_id = ${userId}`)[0]?.role

    await db.as('app_staff', STAFF, async (tx) => {
      await tx`UPDATE auth.organization SET name = 'After' WHERE id = ${orgId}`
      await tx`UPDATE auth.member SET role = 'finance' WHERE organization_id = ${orgId} AND user_id = ${colleague}`
    })
    const [org] = await db.migrator<{ name: string }[]>`SELECT name FROM auth.organization WHERE id = ${orgId}`
    expect(org.name).toBe('After')
    expect(await roleOf(colleague)).toBe('finance')

    /* An officer seat is an owner's to give (0106, SEC2-002; ADR-0003 #9): the same UPDATE to
       `signing_officer` is refused a session with no person behind it, and one whose person is
       not an owner of the organisation. members.ts runs it as the owner's own session
       (`asStaff(session.userId, …)`), and then it is a write app_staff may make. */
    const toOfficer = (userId: string | null) =>
      db.as('app_staff', { ...STAFF, userId }, (tx) => tx`UPDATE auth.member SET role = 'signing_officer' WHERE organization_id = ${orgId} AND user_id = ${colleague}`)
    expect(await codeOf(() => toOfficer(null))).toBe('42501')
    expect(await codeOf(() => toOfficer(colleague))).toBe('42501')
    expect(await roleOf(colleague)).toBe('finance')
    await toOfficer(owner)
    expect(await roleOf(colleague)).toBe('signing_officer')

    await db.as('app_staff', STAFF, (tx) => tx`DELETE FROM auth.member WHERE organization_id = ${orgId} AND user_id = ${colleague}`)
    const left = await db.migrator<{ user_id: string }[]>`SELECT user_id::text FROM auth.member WHERE organization_id = ${orgId}`
    expect(left.map((r) => r.user_id)).toEqual([owner])
  })

  it('still may not create or delete an account, nor rewrite the address it signs in with', async () => {
    const someone = await makeUser(db)
    expect(
      await codeOf(() =>
        db.as('app_staff', STAFF, (tx) => tx`INSERT INTO auth."user" (name, email) VALUES ('Invented', 'invented@example.com')`),
      ),
    ).toBe('42501')
    expect(await codeOf(() => db.as('app_staff', STAFF, (tx) => tx`DELETE FROM auth."user" WHERE id = ${someone}`))).toBe('42501')
    expect(
      await codeOf(() => db.as('app_staff', STAFF, (tx) => tx`UPDATE auth."user" SET email = 'moved@example.com' WHERE id = ${someone}`)),
    ).toBe('42501')
  })

  it('holds nothing at all on the credential and session tables (ADR-10: app_auth alone)', async () => {
    // `session` joined the list with 0103 (SECURITY-R1 SEC-065): 0015 had granted app_staff
    // SELECT on it — every live session token — for a reader that never used it.
    // `two_factor` is 0103's own table: the ciphertext of a person's second factor.
    const rows = await db.migrator<{ relname: string; any_privilege: boolean }[]>`
      SELECT c.relname,
             has_table_privilege('app_staff', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS any_privilege
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'auth' AND c.relkind = 'r' AND c.relname IN ('account', 'verification', 'session', 'two_factor')
    `
    expect(rows).toHaveLength(4)
    for (const r of rows) expect(r.any_privilege, `auth.${r.relname}`).toBe(false)
  })

  it('keeps auth.* out of app_tenant and app_index entirely (the barrier is a GRANT)', async () => {
    const rows = await db.migrator<{ relname: string; tenant_any: boolean; index_any: boolean }[]>`
      SELECT c.relname,
             has_table_privilege('app_tenant', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS tenant_any,
             has_table_privilege('app_index',  c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS index_any
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'auth' AND c.relkind = 'r'
    `
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) {
      expect(r.tenant_any, `app_tenant on auth.${r.relname}`).toBe(false)
      expect(r.index_any, `app_index on auth.${r.relname}`).toBe(false)
    }
  })
})
