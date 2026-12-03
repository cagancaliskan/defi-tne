/* Owner authority grants in the database (0101_owner_authority_grants.sql; W2-L1, F1; ADR-0003 #9
   amended; BUILD-SPEC §3.10).

   Proven against a real clone of the migrated template, through the same door the application
   uses (`db.as('app_staff', { userId })` = `asStaff(session.userId)`):
     · a grant is given live, in a customer organisation, to an owner, by an owner whose session
       gives it — `grant_customer_only`, `grant_owner_only`, `grant_by_owner_only`, and the RLS pin
       on `granted_by`;
     · one live grant per person and authority (23505), history unlimited;
     · the only update is one revocation stamp (a second is `grant_already_revoked`); the authority
       column is not writable (42501) and nothing deletes a grant (42501);
     · a tenant reads its own organisation's grants and no other;
     · a live grant keeps its owner's seat from changing or going (`grants_live`), until taken away;
     · `core.v_member_authority` lists the officers and the owners with a live grant, and nobody else;
     · `settlement.signersFor` names one person per side by authority, deterministically, and
       refuses the same person on both sides (`self_match`);
     · the CHECK list is `AUTHORITY_GRANTS`. */
import { beforeAll, describe, expect, it } from 'vitest'

import { AUTHORITY_GRANTS } from '@/lib/auth/roles'
import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'member_grants'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  authority: typeof import('@/lib/queries/auth/authority')
  tenant: typeof import('@/lib/queries/auth/tenant')
  sql: typeof import('@/lib/queries/auth/sql')
  settlement: typeof import('@/lib/actions/transfers/core/settlement')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    authority: await import('@/lib/queries/auth/authority'),
    tenant: await import('@/lib/queries/auth/tenant'),
    sql: await import('@/lib/queries/auth/sql'),
    settlement: await import('@/lib/actions/transfers/core/settlement'),
  }
})

/** The message a statement fails with (or its SQLSTATE), or null when it commits. */
async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? ''} ${err.message ?? ''}`.trim()
  }
}

/** `by` gives `authority` to `to` in `tenantId`, as `by`'s own session. */
const give = (tenantId: string, to: string, authority: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) =>
    tx<{ id: string }[]>`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by)
                         VALUES (${tenantId}, ${to}, ${authority}, ${by}) RETURNING id::text`,
  )

/** `by` takes the grant away, as `by`'s own session. Answers the rows it stamped. */
const takeAway = (grantId: string, by: string, reason = 'revoked') =>
  db.as('app_staff', { userId: by }, (tx) =>
    tx<{ id: string }[]>`UPDATE core.member_grant SET revoked_by = ${by}, revoked_at = ops.now(), revoke_reason = ${reason}
                         WHERE id = ${grantId} RETURNING id::text`,
  )

/** A customer organisation with two owners, an admin, a finance seat and the two officers. */
async function company(name = 'Grants Ltd') {
  const t = await makeTenant(db, { name, kybTier: 'T2' })
  const owner = await makeUser(db, { name: `${name} Owner` })
  const owner2 = await makeUser(db, { name: `${name} Second Owner` })
  const admin = await makeUser(db, { name: `${name} Admin` })
  const finance = await makeUser(db, { name: `${name} Finance` })
  const signer = await makeUser(db, { name: `${name} Signer` })
  const buyer = await makeUser(db, { name: `${name} Buyer` })
  await addMember(db, t.id, owner, 'owner')
  await addMember(db, t.id, owner2, 'owner')
  await addMember(db, t.id, admin, 'admin')
  await addMember(db, t.id, finance, 'finance')
  await addMember(db, t.id, signer, 'signing_officer')
  await addMember(db, t.id, buyer, 'buyer_officer')
  return { t, owner, owner2, admin, finance, signer, buyer }
}

describe('giving a grant', () => {
  it('an owner gives sign and buy — to another owner and to themselves', async () => {
    const c = await company()
    const [a] = await give(c.t.id, c.owner2, 'sign', c.owner)
    const [b] = await give(c.t.id, c.owner, 'buy', c.owner)
    expect(a.id).toBeTruthy()
    expect(b.id).toBeTruthy()
    const [row] = await db.migrator<{ granted_by: string; revoked_at: string | null }[]>`
      SELECT granted_by::text, revoked_at FROM core.member_grant WHERE id = ${a.id}`
    expect(row).toEqual({ granted_by: c.owner, revoked_at: null })
  })

  it('refuses a grantee who is not an owner (grant_owner_only)', async () => {
    const c = await company()
    for (const who of [c.finance, c.admin, c.signer]) {
      expect(await failure(give(c.t.id, who, 'sign', c.owner))).toMatch(/grant_owner_only/)
    }
  })

  it('refuses a giver who is not an owner (grant_by_owner_only)', async () => {
    const c = await company()
    expect(await failure(give(c.t.id, c.owner, 'sign', c.admin))).toMatch(/grant_by_owner_only/)
  })

  it('refuses any organisation that is not a customer (grant_customer_only)', async () => {
    const p = await makeTenant(db, { orgType: 'provider' })
    const u = await makeUser(db)
    await addMember(db, p.id, u, 'account_owner')
    expect(await failure(give(p.id, u, 'sign', u))).toMatch(/grant_customer_only/)
  })

  it('pins granted_by to the session: nobody gives a grant in another owner\'s name', async () => {
    const c = await company()
    const forged = await failure(
      db.as('app_staff', { userId: c.owner2 }, (tx) =>
        tx`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${c.t.id}, ${c.owner2}, 'sign', ${c.owner})`,
      ),
    )
    expect(forged).toMatch(/row-level security|grant_not_the_session/)
  })

  it('refuses a grant written already revoked, and a second live grant of one authority (23505)', async () => {
    const c = await company()
    expect(await failure(db.migrator`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by, revoked_by, revoked_at, revoke_reason)
                                      VALUES (${c.t.id}, ${c.owner}, 'sign', ${c.owner}, ${c.owner}, now(), 'revoked')`)).toMatch(/grant_born_revoked/)
    await give(c.t.id, c.owner, 'sign', c.owner)
    expect(await failure(give(c.t.id, c.owner, 'sign', c.owner2))).toMatch(/^23505/)
    // …a different authority, or the same one after a revocation, is fine: history is unlimited.
    await give(c.t.id, c.owner, 'buy', c.owner)
  })

  it('refuses an authority outside AUTHORITY_GRANTS, and the CHECK lists exactly those', async () => {
    const c = await company()
    expect(await failure(give(c.t.id, c.owner, 'approve', c.owner))).toMatch(/^23514|member_grant_authority/)
    const [def] = await db.admin<{ d: string }[]>`
      SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname = 'member_grant_authority'`
    const listed = [...def.d.matchAll(/'([a-z_]+)'::text/g)].map((x) => x[1]).sort()
    expect(listed).toEqual([...AUTHORITY_GRANTS].sort())
  })
})

describe('taking a grant away', () => {
  it('stamps it once; a second stamp changes nothing through the app, and is refused below it', async () => {
    const c = await company()
    const [g] = await give(c.t.id, c.owner2, 'buy', c.owner)
    expect(await takeAway(g.id, c.owner)).toHaveLength(1)
    // staff_u only sees live rows: the second attempt stamps nothing.
    expect(await takeAway(g.id, c.owner2)).toHaveLength(0)
    expect(await failure(db.migrator`UPDATE core.member_grant SET revoked_by = ${c.owner2}, revoke_reason = 'role_changed' WHERE id = ${g.id}`))
      .toMatch(/grant_already_revoked/)
    // …and a new live grant can be given after it.
    await give(c.t.id, c.owner2, 'buy', c.owner)
  })

  it('refuses a revoker who is not an owner, and a revocation in someone else\'s name', async () => {
    const c = await company()
    const [g] = await give(c.t.id, c.owner2, 'sign', c.owner)
    expect(await failure(takeAway(g.id, c.admin))).toMatch(/grant_by_owner_only/)
    const forged = await failure(
      db.as('app_staff', { userId: c.owner2 }, (tx) =>
        tx`UPDATE core.member_grant SET revoked_by = ${c.owner}, revoked_at = ops.now(), revoke_reason = 'revoked' WHERE id = ${g.id}`,
      ),
    )
    expect(forged).toMatch(/row-level security|grant_not_the_session/)
  })

  it('writes nothing else: the authority column and DELETE are 42501', async () => {
    const c = await company()
    const [g] = await give(c.t.id, c.owner, 'sign', c.owner)
    expect(await failure(db.as('app_staff', { userId: c.owner }, (tx) => tx`UPDATE core.member_grant SET authority = 'buy' WHERE id = ${g.id}`))).toMatch(/^42501/)
    expect(await failure(db.as('app_staff', { userId: c.owner }, (tx) => tx`DELETE FROM core.member_grant WHERE id = ${g.id}`))).toMatch(/^42501/)
    expect(await failure(db.as('app_tenant', { tenantId: c.t.id, userId: c.owner }, (tx) =>
      tx`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${c.t.id}, ${c.owner}, 'buy', ${c.owner})`,
    ))).toMatch(/^42501/)
  })
})

describe('reading grants', () => {
  it('a tenant reads its own organisation\'s grants and no other', async () => {
    const a = await company('World A')
    const b = await company('World B')
    await give(a.t.id, a.owner, 'sign', a.owner)
    await give(b.t.id, b.owner, 'sign', b.owner)
    const seen = await db.as('app_tenant', { tenantId: a.t.id, userId: a.finance }, (tx) =>
      tx<{ tenant_id: string }[]>`SELECT tenant_id::text FROM core.member_grant`,
    )
    expect(seen.length).toBeGreaterThan(0)
    expect(new Set(seen.map((r) => r.tenant_id))).toEqual(new Set([a.t.id]))
    // The view is staff-shaped: a tenant session does not read it at all.
    expect(await failure(db.as('app_tenant', { tenantId: a.t.id, userId: a.finance }, (tx) => tx`SELECT 1 FROM core.v_member_authority`))).toMatch(/^42501/)
  })

  it('the view lists the officers and the owners holding a live grant — nobody else', async () => {
    const c = await company()
    const [g] = await give(c.t.id, c.owner, 'sign', c.owner)
    const [gone] = await give(c.t.id, c.owner2, 'buy', c.owner)
    await takeAway(gone.id, c.owner)
    const rows = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ user_id: string; authority: string; via: string; grant_id: string | null }[]>`
        SELECT user_id::text, authority, via, grant_id::text FROM core.v_member_authority WHERE tenant_id = ${c.t.id} ORDER BY authority, via`,
    )
    expect(rows).toEqual([
      { user_id: c.buyer, authority: 'buy', via: 'role', grant_id: null },
      { user_id: c.owner, authority: 'sign', via: 'grant', grant_id: g.id },
      { user_id: c.signer, authority: 'sign', via: 'role', grant_id: null },
    ])
    expect(await m.authority.authorityHoldersOf(c.t.id)).toEqual({
      sign: [
        { userId: c.owner, name: 'Grants Ltd Owner' },
        { userId: c.signer, name: 'Grants Ltd Signer' },
      ],
      buy: [{ userId: c.buyer, name: 'Grants Ltd Buyer' }],
    })
  })

  /* Round 3 · Stage 3 (0107 §4): the trader sells AND buys — one seat, both rows of the view, each
     `via = 'role'`; it holds no grant (grants are an owner's), and it is one person on both sides. */
  it('the view lists a trader on both sides, by role; a trader holds no grant', async () => {
    const c = await company('Trader Ltd')
    const trader = await makeUser(db, { name: 'Trader Ltd Trader' })
    await addMember(db, c.t.id, trader, 'trader')
    const rows = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ authority: string; via: string; grant_id: string | null; basis: string | null }[]>`
        SELECT authority, via, grant_id::text, basis FROM core.v_member_authority WHERE tenant_id = ${c.t.id} AND user_id = ${trader} ORDER BY authority`,
    )
    expect(rows).toEqual([
      { authority: 'buy', via: 'role', grant_id: null, basis: null },
      { authority: 'sign', via: 'role', grant_id: null, basis: null },
    ])
    const holders = await m.authority.authorityHoldersOf(c.t.id)
    expect(holders.sign.map((h) => h.userId)).toContain(trader)
    expect(holders.buy.map((h) => h.userId)).toContain(trader)
    expect(await failure(give(c.t.id, trader, 'sign', c.owner))).toMatch(/^42501 grant_owner_only/)
    // The seat reads as itself at session start: its role, and no grant.
    expect((await m.tenant.membershipsOf(trader))[0]).toMatchObject({ role: 'trader', grants: [] })
  })

  it('membershipsOf carries an owner\'s live grants, and no other seat carries any', async () => {
    const c = await company()
    await give(c.t.id, c.owner, 'buy', c.owner)
    await give(c.t.id, c.owner, 'sign', c.owner)
    expect((await m.tenant.membershipsOf(c.owner))[0].grants).toEqual(['buy', 'sign'])
    expect((await m.tenant.membershipsOf(c.signer))[0].grants).toEqual([])
    const seats = await m.tenant.seatsOf(c.t.id, { emails: 'own', viewerId: c.finance })
    const own = seats.find((s) => s.userId === c.owner)!
    expect(own.grants.map((g) => g.authority).sort()).toEqual(['buy', 'sign'])
    expect(own.grants[0].grantedBy).toBe(c.owner)
    // Addresses: the reader's own only, for a seat that does not manage members.
    expect(seats.filter((s) => s.email !== null).map((s) => s.userId)).toEqual([c.finance])
    const all = await m.tenant.seatsOf(c.t.id, { emails: 'all', viewerId: c.owner })
    expect(all.every((s) => s.email !== null)).toBe(true)
  })
})

describe('a grant never outlives the owner seat (grants_live)', () => {
  it('refuses a demotion, a move and a removal while a grant is live; allows them once it is taken away', async () => {
    const c = await company()
    const [g] = await give(c.t.id, c.owner2, 'sign', c.owner)
    const demote = () => db.as('app_staff', { userId: c.owner }, (tx) =>
      tx`UPDATE auth.member SET role = 'admin' WHERE organization_id = ${c.t.id} AND user_id = ${c.owner2}`)
    const remove = () => db.as('app_staff', { userId: c.owner }, (tx) =>
      tx`DELETE FROM auth.member WHERE organization_id = ${c.t.id} AND user_id = ${c.owner2}`)
    expect(await failure(demote())).toMatch(/grants_live/)
    expect(await failure(remove())).toMatch(/grants_live/)
    // The migrator (the seed, psql) meets it too: the trigger is the backstop for every path.
    expect(await failure(db.migrator`DELETE FROM auth.member WHERE organization_id = ${c.t.id} AND user_id = ${c.owner2}`)).toMatch(/grants_live/)
    await takeAway(g.id, c.owner, 'role_changed')
    expect(await failure(demote())).toBeNull()
  })

  it('leaves an owner seat that stays an owner alone', async () => {
    const c = await company()
    await give(c.t.id, c.owner2, 'sign', c.owner)
    expect(await failure(db.migrator`UPDATE auth.member SET role = 'owner' WHERE organization_id = ${c.t.id} AND user_id = ${c.owner2}`)).toBeNull()
  })
})

describe('who signs a settled price (signersFor, SEC-005 kept)', () => {
  it('names the officer before an owner\'s grant, one per side, and refuses one person on both sides', async () => {
    const seller = await company('Seller Co')
    const buyerCo = await company('Buyer Co')
    const pick = () => m.sql.asStaff(null, (tx) => m.settlement.signersFor(tx, { seller_tenant_id: seller.t.id, buyer_tenant_id: buyerCo.t.id }))
    // Officers on both sides: the officer, even with an owner holding the grant.
    await give(seller.t.id, seller.owner, 'sign', seller.owner)
    expect((await pick()).map((x) => [x.userId, x.role])).toEqual([[seller.signer, 'signer'], [buyerCo.buyer, 'countersigner']])

    // No officer on the buyer side: the owner holding `buy`, never an owner without it.
    const noOfficer = await makeTenant(db, { name: 'Small Buyer', kybTier: 'T2' })
    const boss = await makeUser(db, { name: 'Small Boss' })
    const other = await makeUser(db, { name: 'Other Owner' })
    await addMember(db, noOfficer.id, boss, 'owner')
    await addMember(db, noOfficer.id, other, 'owner')
    const pick2 = () => m.sql.asStaff(null, (tx) => m.settlement.signersFor(tx, { seller_tenant_id: seller.t.id, buyer_tenant_id: noOfficer.id }))
    expect((await pick2()).map((x) => x.role)).toEqual(['signer'])
    await give(noOfficer.id, boss, 'buy', boss)
    expect((await pick2()).map((x) => [x.userId, x.role])).toEqual([[seller.signer, 'signer'], [boss, 'countersigner']])

    // One person holding `sign` in the seller and `buy` in the buyer, the only choice on each side.
    const soloSeller = await makeTenant(db, { name: 'Solo Seller', kybTier: 'T2' })
    await addMember(db, soloSeller.id, boss, 'owner')
    await give(soloSeller.id, boss, 'sign', boss)
    const same = await failure(m.sql.asStaff(null, (tx) => m.settlement.signersFor(tx, { seller_tenant_id: soloSeller.id, buyer_tenant_id: noOfficer.id })))
    expect(same).toMatch(/self_match/)
  })
})
