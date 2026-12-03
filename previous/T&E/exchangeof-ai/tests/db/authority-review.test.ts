/* Officers are an owner's to appoint; a new signer after T1 is reviewed (0106_officer_authority_review.sql;
   SECURITY-R2 SEC2-002, SEC2-006).

   Proven against a real clone of the migrated template, through the doors the application uses —
   `db.as('app_staff', { userId })` = `asStaff(session.userId)` (a role change, a grant), Better
   Auth's own login `app_auth` (an invitation, the seat an invitation becomes), a tenant session:
     · §1 an officer invitation needs an owner as inviter; an officer seat needs an owner's
       invitation for that address and role (pending, or accepted — Better Auth flips it first); a
       role change to or from an officer seat needs an owner's session — `officer_by_owner_only`,
       42501. Every other role, and the migrator, are untouched;
     · §2 in a customer company at T1+, an owner-given grant or a new officer seat opens ONE pending
       `authority_change` check naming the person; the next change joins it. Not at T0, not for a
       personal account, not for the migrator;
     · §3 `core.authority_confirmed` is true only for authority compliance has seen: before the last
       cleared T1+ check, and not named by a review still open or declined; a T1+ organisation with
       no check on file (the seed) counts as cleared; a tenant session asks about itself only;
       `authorityHoldersOf(…, { confirmedOnly })` reads it;
     · §5 the migration's catch-up opens one review for authority granted after the last clear. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { withDatabase } from '../../lib/db/migrate'
import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'authority_review'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const MIGRATION = readFileSync(join(process.cwd(), 'db', 'migrations', '0106_officer_authority_review.sql'), 'utf8')

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

/** Better Auth's own pool: the `app_auth` login on this clone. */
let authSql: Sql
let authority: typeof import('@/lib/queries/auth/authority')

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  authSql = postgres(withDatabase(process.env.DATABASE_AUTH_URL as string, db.name), { max: 1, prepare: false, onnotice: () => {} })
  authority = await import('@/lib/queries/auth/authority')
})
afterAll(async () => {
  await authSql?.end({ timeout: 5 })
})

/** The SQLSTATE and message a statement fails with, or null when it commits. */
async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? ''} ${err.message ?? ''}`.trim()
  }
}

let n = 0
/** A customer company with an owner and an admin (and a viewer), at `tier`. */
async function company(tier: 'T0' | 'T1' | 'T2' = 'T2', opts: { personal?: boolean } = {}) {
  const t = await makeTenant(db, { kybTier: tier, name: `Authority ${++n}` })
  if (opts.personal) await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
  const owner = await makeUser(db, { name: `Owner ${n}`, email: `owner-${n}-${Date.now()}@authority.example` })
  await addMember(db, t.id, owner, 'owner')
  if (opts.personal) return { t, owner, owner2: owner, admin: owner, viewer: owner }
  const owner2 = await makeUser(db, { name: `Second Owner ${n}`, email: `owner2-${n}-${Date.now()}@authority.example` })
  const admin = await makeUser(db, { name: `Admin ${n}`, email: `admin-${n}-${Date.now()}@authority.example` })
  const viewer = await makeUser(db, { name: `Viewer ${n}`, email: `viewer-${n}-${Date.now()}@authority.example` })
  await addMember(db, t.id, owner2, 'owner')
  await addMember(db, t.id, admin, 'admin')
  await addMember(db, t.id, viewer, 'viewer')
  return { t, owner, owner2, admin, viewer }
}

const emailOf = async (userId: string) => (await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${userId}`)[0].email

/** An invitation row as Better Auth writes it (app_auth, `created_at` explicit: no USAGE on ops). */
const invite = (sql: Sql, orgId: string, email: string, role: string, inviter: string, status = 'pending') =>
  sql`INSERT INTO auth.invitation (organization_id, email, role, status, expires_at, inviter_id, created_at)
      VALUES (${orgId}, ${email}, ${role}, ${status}, now() + interval '2 days', ${inviter}, now())`

/** The seat an accepted invitation becomes, as Better Auth writes it. */
const seatAsAuth = (orgId: string, userId: string, role: string) =>
  authSql`INSERT INTO auth.member (organization_id, user_id, role, created_at) VALUES (${orgId}, ${userId}, ${role}, now())`

/** `by` changes `who`'s role, as `by`'s own session (members.ts `changeMemberRoleAction`). */
const changeRole = (orgId: string, who: string, role: string, by: string | null) =>
  db.as('app_staff', { userId: by }, (tx) => tx`UPDATE auth.member SET role = ${role} WHERE organization_id = ${orgId} AND user_id = ${who}`)

/** `by` gives `authority` to `to`, as `by`'s own session (members.ts `grantAuthorityAction`). */
const give = (tenantId: string, to: string, authority: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) =>
    tx`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${tenantId}, ${to}, ${authority}, ${by})`)

const reviews = (tenantId: string) =>
  db.migrator<{ id: string; status: string; tier_requested: string; users: string[] }[]>`
    SELECT id::text, status::text, tier_requested::text,
           coalesce((SELECT array_agg(x ORDER BY x) FROM jsonb_array_elements_text(collected -> 'authority_users') x), '{}') AS users
      FROM compliance.kyb_check WHERE tenant_id = ${tenantId} AND event_trigger = 'authority_change' ORDER BY created_at`

const confirmed = async (tenantId: string, userId: string, asTenant: string | null = null) =>
  asTenant === null
    ? (await db.as('app_staff', {}, (tx) => tx<{ ok: boolean }[]>`SELECT core.authority_confirmed(${tenantId}::uuid, ${userId}::uuid) AS ok`))[0].ok
    : (await db.as('app_tenant', { tenantId: asTenant }, (tx) => tx<{ ok: boolean }[]>`SELECT core.authority_confirmed(${tenantId}::uuid, ${userId}::uuid) AS ok`))[0].ok

/** Compliance clears (or declines) a check — the columns the KYB decision writes. */
const decide = (checkId: string, status: 'cleared' | 'failed') =>
  db.migrator`UPDATE compliance.kyb_check SET status = ${status}::compliance.kyb_status, checked_at = now(), tier_granted = CASE WHEN ${status} = 'cleared' THEN 'T1'::core.kyb_tier END WHERE id = ${checkId}`

/** A cleared T1 check some time ago — the organisation's last review. */
const clearedLongAgo = (tenantId: string) =>
  db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, tier_granted, status, checked_at, created_at)
              VALUES (${tenantId}, 'T1', 'T1', 'cleared', now() - interval '1 day', now() - interval '2 days')`

describe('§1 · an officer seat is an owner\'s to offer, make and change (SEC2-002)', () => {
  it('an officer invitation whose inviter is an admin is refused; an owner\'s is written; other roles are untouched', async () => {
    const c = await company('T0')
    for (const role of ['signing_officer', 'buyer_officer']) {
      expect(await failure(invite(authSql, c.t.id, `x-${role}@authority.example`, role, c.admin))).toMatch(/^42501 officer_by_owner_only:/)
      expect(await failure(invite(authSql, c.t.id, `y-${role}@authority.example`, role, c.owner))).toBeNull()
    }
    expect(await failure(invite(authSql, c.t.id, 'z-viewer@authority.example', 'viewer', c.admin))).toBeNull()
    // A later change of role on an admin's invitation is the same act.
    expect(await failure(authSql`UPDATE auth.invitation SET role = 'signing_officer' WHERE email = 'z-viewer@authority.example'`)).toMatch(/^42501 officer_by_owner_only:/)
  })

  it('an officer seat comes only from an owner\'s invitation for that address and role — pending or just accepted', async () => {
    const c = await company('T0')
    const nobody = await makeUser(db)
    expect(await failure(seatAsAuth(c.t.id, nobody, 'signing_officer'))).toMatch(/^42501 officer_by_owner_only:/)

    const invited = await makeUser(db, { email: `Invited-${Date.now()}@Authority.example` })
    await invite(db.migrator, c.t.id, (await emailOf(invited)).toLowerCase(), 'buyer_officer', c.admin) // an admin's, written past §1 by the migrator
    expect(await failure(seatAsAuth(c.t.id, invited, 'buyer_officer'))).toMatch(/^42501 officer_by_owner_only:/)
    await invite(db.migrator, c.t.id, await emailOf(invited), 'signing_officer', c.owner)
    expect(await failure(seatAsAuth(c.t.id, invited, 'buyer_officer')), 'the role must be the invited one').toMatch(/^42501/)
    await db.migrator`UPDATE auth.invitation SET status = 'accepted' WHERE organization_id = ${c.t.id} AND role = 'signing_officer'`
    expect(await failure(seatAsAuth(c.t.id, invited, 'signing_officer'))).toBeNull()
  })

  it('a role change to or from an officer seat needs an owner\'s session', async () => {
    const c = await company('T0')
    expect(await failure(changeRole(c.t.id, c.viewer, 'signing_officer', c.admin))).toMatch(/^42501 officer_by_owner_only:/)
    expect(await failure(changeRole(c.t.id, c.viewer, 'buyer_officer', null)), 'no session person at all').toMatch(/^42501 officer_by_owner_only:/)
    expect(await failure(changeRole(c.t.id, c.viewer, 'signing_officer', c.owner))).toBeNull()
    expect(await failure(changeRole(c.t.id, c.viewer, 'viewer', c.admin)), 'an admin does not demote an owner-made officer').toMatch(/^42501 officer_by_owner_only:/)
    expect(await failure(changeRole(c.t.id, c.viewer, 'buyer_officer', c.admin))).toMatch(/^42501 officer_by_owner_only:/)
    expect(await failure(changeRole(c.t.id, c.viewer, 'viewer', c.owner))).toBeNull()
    expect(await failure(changeRole(c.t.id, c.viewer, 'finance', c.admin)), 'every other change stays the admin\'s').toBeNull()
  })

  it('the migrator (the seed, fixtures) is exempt', async () => {
    const c = await company('T0')
    expect(await failure(addMember(db, c.t.id, await makeUser(db), 'signing_officer'))).toBeNull()
    expect(await failure(db.migrator`UPDATE auth.member SET role = 'buyer_officer' WHERE organization_id = ${c.t.id} AND user_id = ${c.viewer}`)).toBeNull()
  })
})

/* Round 3 · Stage 3 (0107 §2, §3): the trader sells and buys — the same kind of seat as the two it
   unites, so the same rule: an owner's to offer, make and change, and reviewed after T1. */
describe('§1–§2 · the trader is an owner\'s to appoint, and reviewed after T1 (0107)', () => {
  it('a trader invitation needs an owner; the seat needs an owner\'s invitation; a change to or from it needs an owner\'s session', async () => {
    const c = await company('T0')
    expect(await failure(invite(authSql, c.t.id, 'x-trader@authority.example', 'trader', c.admin))).toMatch(/^42501 officer_by_owner_only:/)
    expect(await failure(invite(authSql, c.t.id, 'y-trader@authority.example', 'trader', c.owner))).toBeNull()

    expect(await failure(seatAsAuth(c.t.id, await makeUser(db), 'trader'))).toMatch(/^42501 officer_by_owner_only:/)
    const invited = await makeUser(db)
    await invite(authSql, c.t.id, await emailOf(invited), 'trader', c.owner, 'accepted')
    expect(await failure(seatAsAuth(c.t.id, invited, 'trader'))).toBeNull()

    expect(await failure(changeRole(c.t.id, c.viewer, 'trader', c.admin))).toMatch(/^42501 officer_by_owner_only:/)
    expect(await failure(changeRole(c.t.id, c.viewer, 'trader', c.owner))).toBeNull()
    expect(await failure(changeRole(c.t.id, c.viewer, 'viewer', c.admin)), 'an admin does not demote an owner-made trader').toMatch(/^42501 officer_by_owner_only:/)
    expect(await failure(changeRole(c.t.id, c.viewer, 'signing_officer', c.owner)), 'trader → seller is an owner\'s change').toBeNull()
    expect(await failure(addMember(db, c.t.id, await makeUser(db), 'trader')), 'the migrator is exempt').toBeNull()
  })

  it('a trader seat after T1 opens the review; a seller made trader joins it', async () => {
    const c = await company('T1')
    const invited = await makeUser(db)
    await invite(authSql, c.t.id, await emailOf(invited), 'trader', c.owner)
    await seatAsAuth(c.t.id, invited, 'trader')
    await changeRole(c.t.id, c.viewer, 'signing_officer', c.owner)
    await changeRole(c.t.id, c.viewer, 'trader', c.owner)
    const r = await reviews(c.t.id)
    expect(r).toHaveLength(1)
    expect(r[0].users).toEqual([invited, c.viewer].sort())
    // The trader's authority is live on both sides, and not confirmed until the review clears.
    expect(await confirmed(c.t.id, invited)).toBe(false)
    await decide(r[0].id, 'cleared')
    expect(await confirmed(c.t.id, invited)).toBe(true)
  })
})

describe('§2 · the review opens itself (SEC2-006)', () => {
  it('a grant after T2 opens one pending authority_change check at the tier held, naming the grantee; the next change joins it', async () => {
    const c = await company('T2')
    expect(await failure(give(c.t.id, c.owner2, 'sign', c.owner))).toBeNull()
    let r = await reviews(c.t.id)
    expect(r).toEqual([{ id: r[0].id, status: 'pending', tier_requested: 'T2', users: [c.owner2] }])

    await give(c.t.id, c.owner2, 'buy', c.owner)
    await changeRole(c.t.id, c.viewer, 'signing_officer', c.owner)
    r = await reviews(c.t.id)
    expect(r).toHaveLength(1)
    expect(r[0].users).toEqual([c.owner2, c.viewer].sort())
  })

  it('an officer seat an owner\'s invitation becomes, after T1, opens it too', async () => {
    const c = await company('T1')
    const invited = await makeUser(db)
    await invite(authSql, c.t.id, await emailOf(invited), 'buyer_officer', c.owner)
    await seatAsAuth(c.t.id, invited, 'buyer_officer')
    expect((await reviews(c.t.id)).map((x) => x.users)).toEqual([[invited]])
  })

  it('nothing at T0, for a personal account, or for the migrator', async () => {
    const t0 = await company('T0')
    await give(t0.t.id, t0.owner2, 'sign', t0.owner)
    expect(await reviews(t0.t.id)).toEqual([])

    const personal = await company('T1', { personal: true })
    await give(personal.t.id, personal.owner, 'sign', personal.owner)
    expect(await reviews(personal.t.id)).toEqual([])

    const seeded = await company('T2')
    await db.migrator`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${seeded.t.id}, ${seeded.owner2}, 'sign', ${seeded.owner})`
    expect(await reviews(seeded.t.id)).toEqual([])
  })
})

describe('§3 · core.authority_confirmed — has compliance seen this person? (SEC2-006)', () => {
  it('authority from before the last clear is confirmed; a grant after it is not, until its review clears', async () => {
    const c = await company('T2')
    await db.migrator`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by, granted_at)
                      VALUES (${c.t.id}, ${c.owner}, 'sign', ${c.owner}, now() - interval '3 days')`
    await clearedLongAgo(c.t.id)
    expect(await confirmed(c.t.id, c.owner)).toBe(true)

    await give(c.t.id, c.owner2, 'sign', c.owner)
    expect(await confirmed(c.t.id, c.owner2)).toBe(false)
    expect((await authority.authorityHoldersOf(c.t.id)).sign.map((s) => s.userId).sort()).toEqual([c.owner, c.owner2].sort())
    expect((await authority.authorityHoldersOf(c.t.id, { confirmedOnly: true })).sign.map((s) => s.userId)).toEqual([c.owner])

    await decide((await reviews(c.t.id))[0].id, 'cleared')
    expect(await confirmed(c.t.id, c.owner2)).toBe(true)
    expect(await confirmed(c.t.id, c.owner), 'the earlier holder stays confirmed').toBe(true)
  })

  it('a viewer an owner makes an officer after T1 — an old seat, a new authority — is not confirmed until the review clears', async () => {
    const c = await company('T1')
    await clearedLongAgo(c.t.id)
    await changeRole(c.t.id, c.viewer, 'signing_officer', c.owner)
    expect(await confirmed(c.t.id, c.viewer)).toBe(false)
    await decide((await reviews(c.t.id))[0].id, 'cleared')
    expect(await confirmed(c.t.id, c.viewer)).toBe(true)
  })

  it('a declined review keeps its person unconfirmed', async () => {
    const c = await company('T1')
    await clearedLongAgo(c.t.id)
    await give(c.t.id, c.owner2, 'buy', c.owner)
    await decide((await reviews(c.t.id))[0].id, 'failed')
    expect(await confirmed(c.t.id, c.owner2)).toBe(false)
  })

  it('false at T0, for a person with no authority, and for another organisation\'s tenant session', async () => {
    const t0 = await company('T0')
    await db.migrator`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${t0.t.id}, ${t0.owner}, 'sign', ${t0.owner})`
    expect(await confirmed(t0.t.id, t0.owner)).toBe(false)

    const c = await company('T2')
    await addMember(db, c.t.id, await makeUser(db), 'signing_officer')
    expect(await confirmed(c.t.id, c.viewer), 'a viewer holds no authority').toBe(false)
    const officer = (await db.migrator<{ user_id: string }[]>`SELECT user_id::text FROM auth.member WHERE organization_id = ${c.t.id} AND role = 'signing_officer'`)[0].user_id
    // No check on file at T2 (the seed's shape): what it holds is not new to any review.
    expect(await confirmed(c.t.id, officer)).toBe(true)
    expect(await confirmed(c.t.id, officer, c.t.id), 'its own tenant session asks').toBe(true)
    expect(await confirmed(c.t.id, officer, t0.t.id), 'another organisation learns nothing').toBe(false)
  })
})

describe('§5 · the catch-up for authority nobody reviewed', () => {
  it('opens one review naming everyone granted after the last clear, and nothing on a second run', async () => {
    const c = await company('T2')
    await clearedLongAgo(c.t.id)
    await db.migrator`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${c.t.id}, ${c.owner2}, 'sign', ${c.owner})`
    await db.migrator`UPDATE auth.member SET role = 'buyer_officer', created_at = now() WHERE organization_id = ${c.t.id} AND user_id = ${c.admin}`
    const catchUp = MIGRATION.slice(MIGRATION.indexOf('DO $$', MIGRATION.indexOf('§5 · the reviews nobody opened')))
    await db.migrator.unsafe(catchUp)
    await db.migrator.unsafe(catchUp)
    const r = await reviews(c.t.id)
    expect(r).toHaveLength(1)
    expect(r[0].users).toEqual([c.owner2, c.admin].sort())
  })
})
