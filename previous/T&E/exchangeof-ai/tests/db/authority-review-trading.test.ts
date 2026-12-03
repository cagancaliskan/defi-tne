/* Trading waits for the authority review (0113_authority_review_holds_trading.sql; Round 4 · Part 2,
   lane L-AUTHORITY; debt register #48; founder Q2, 11 Oct 2026; SECURITY-R2 SEC2-006).

   Proven against a real clone of the migrated template, through the doors the application uses —
   the seller's tenant session (`asSeller`: app_tenant with the person), the staff-shaped session
   the match and the desk write in (`withSession(systemCtx(actor))`: app_staff with the person),
   and the migrator (the seed, the factories):
     · §1 `core.authority_review_pending` is true for a person with live authority in a customer
       company at T1+ whom compliance has not seen — named by a pending `authority_change` review,
       or given authority after the last clear with no review on file — and false once the review
       clears, at T0, for a personal account, for a person with no live authority, for a null
       person, and for another organisation asked from a tenant session. SECURITY DEFINER with a
       pinned search_path; EXECUTE app_staff and app_tenant only;
     · §2 `listing → listed` is refused `authority_review_pending` (23514, `reason=…`) when the
       offer's maker or the person moving it is under review — in the seller's own session and in
       a staff session (the desk's attest, the listing_advance job); a cleared person meets the
       other guards only; another move is untouched; the migrator is exempt;
     · §3 a slice is not inserted by a buying person under review; a cleared buyer and a desk
       person (Mode 1) pass this check; the migrator is exempt. */
import { describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('authority_review_trading')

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

const REFUSED = /^23514 authority_review_pending — /

let n = 0
/** A customer company at `tier` with an owner, a second owner, an admin and a viewer. */
async function company(tier: 'T0' | 'T1' | 'T2' = 'T2', opts: { personal?: boolean } = {}) {
  const t = await makeTenant(db, { kybTier: tier, name: `Trading Review ${++n}` })
  if (opts.personal) await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
  const owner = await makeUser(db, { name: `Owner ${n}` })
  await addMember(db, t.id, owner, 'owner')
  if (opts.personal) return { t, owner, owner2: owner, admin: owner, viewer: owner }
  const owner2 = await makeUser(db, { name: `Second Owner ${n}` })
  const admin = await makeUser(db, { name: `Admin ${n}` })
  const viewer = await makeUser(db, { name: `Viewer ${n}` })
  await addMember(db, t.id, owner2, 'owner')
  await addMember(db, t.id, admin, 'admin')
  await addMember(db, t.id, viewer, 'viewer')
  return { t, owner, owner2, admin, viewer }
}

/** `by` gives `authority` to `to`, as `by`'s own session (members.ts `grantAuthorityAction`) — after T1 this opens the review (0106 §2). */
const give = (tenantId: string, to: string, authority: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) =>
    tx`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${tenantId}, ${to}, ${authority}, ${by})`)

/** `by` changes `who`'s seat, as `by`'s own session (members.ts `changeMemberRoleAction`). */
const changeRole = (orgId: string, who: string, role: string, by: string) =>
  db.as('app_staff', { userId: by }, (tx) => tx`UPDATE auth.member SET role = ${role} WHERE organization_id = ${orgId} AND user_id = ${who}`)

/** Compliance clears the review naming the person (the columns the KYB decision writes). */
async function clearReview(tenantId: string) {
  await db.migrator`UPDATE compliance.kyb_check SET status = 'cleared', checked_at = now(), tier_granted = 'T1'
                     WHERE tenant_id = ${tenantId} AND event_trigger = 'authority_change' AND status = 'pending'`
}

const pending = async (tenantId: string, userId: string | null, asTenant: string | null = null): Promise<boolean> =>
  asTenant === null
    ? (await db.as('app_staff', {}, (tx) => tx<{ p: boolean }[]>`SELECT core.authority_review_pending(${tenantId}::uuid, ${userId}::uuid) AS p`))[0].p
    : (await db.as('app_tenant', { tenantId: asTenant }, (tx) => tx<{ p: boolean }[]>`SELECT core.authority_review_pending(${tenantId}::uuid, ${userId}::uuid) AS p`))[0].p

/** An offer on its way to the market (`consent_precheck`), made by `maker`. */
async function offer(tenantId: string, maker: string | null, state = 'consent_precheck') {
  const commitment = await makeCommitment(db, tenantId)
  const rule = await makeInstrumentRule(db)
  const id = await makeListing(db, tenantId, commitment, rule, { state })
  await db.migrator`UPDATE market.listing SET created_by = ${maker} WHERE id = ${id}`
  return id
}

/** The move into `listed`, in the seller's own session as `userId`. */
const listAsSeller = (tenantId: string, userId: string, listingId: string) =>
  db.as('app_tenant', { tenantId, userId }, (tx) => tx`UPDATE market.listing SET state = 'listed' WHERE id = ${listingId}`)

/** The same move in a staff session (the desk's attest, the listing_advance job). */
const listAsStaff = (userId: string | null, listingId: string) =>
  db.as('app_staff', { userId }, (tx) => tx`UPDATE market.listing SET state = 'listed' WHERE id = ${listingId}`)

/** The match's slice insert, staff-shaped with the buying person (lib/actions/transfers/core/match.ts). */
const sliceAs = (userId: string | null, seller: string, buyer: string, listingId: string) =>
  db.as('app_staff', { userId }, (tx) =>
    tx`INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units)
       VALUES (${seller}, ${buyer}, ${listingId}, 'matched', '100.000000')`)

describe('§1 · core.authority_review_pending — is this person still waiting for compliance?', () => {
  it('true for a grantee named by a pending review after T1; false once it clears', async () => {
    const c = await company('T2')
    expect(await pending(c.t.id, c.owner2)).toBe(false)
    await give(c.t.id, c.owner2, 'sign', c.owner)
    expect(await pending(c.t.id, c.owner2)).toBe(true)
    expect(await pending(c.t.id, c.owner2, c.t.id), 'the organisation\'s own session asks the same').toBe(true)
    await clearReview(c.t.id)
    expect(await pending(c.t.id, c.owner2)).toBe(false)
  })

  it('true for a trader seat given after T1 (0107), whose review is still open', async () => {
    const c = await company('T1')
    await changeRole(c.t.id, c.viewer, 'trader', c.owner)
    expect(await pending(c.t.id, c.viewer)).toBe(true)
  })

  it('true for authority given after the last clear with no review on file (since > the clear)', async () => {
    const c = await company('T2')
    await db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, tier_granted, status, checked_at, created_at)
                      VALUES (${c.t.id}, 'T1', 'T1', 'cleared', now() - interval '1 day', now() - interval '2 days')`
    const seller = await makeUser(db)
    await addMember(db, c.t.id, seller, 'signing_officer') // the migrator: no review opens
    expect(await pending(c.t.id, seller)).toBe(true)
  })

  it('false at T0, for a personal account, for a person with no live authority, for a null person', async () => {
    const t0 = await company('T0')
    await give(t0.t.id, t0.owner2, 'sign', t0.owner)
    expect(await pending(t0.t.id, t0.owner2), 'T0: tier_required answers').toBe(false)

    const personal = await company('T1', { personal: true })
    expect(await pending(personal.t.id, personal.owner)).toBe(false)

    const c = await company('T2')
    await give(c.t.id, c.owner2, 'buy', c.owner)
    expect(await pending(c.t.id, c.admin), 'no live authority: the permission matrix answers').toBe(false)
    expect(await pending(c.t.id, null)).toBe(false)
  })

  it('a tenant session asks about its own organisation only', async () => {
    const c = await company('T2')
    const other = await company('T2')
    await give(c.t.id, c.owner2, 'sign', c.owner)
    expect(await pending(c.t.id, c.owner2, other.t.id)).toBe(false)
  })

  it('SECURITY DEFINER, search_path pinned, owned by the migrator; EXECUTE app_staff and app_tenant only — never PUBLIC', async () => {
    const [p] = await db.admin<{ definer: boolean; config: string[] | null; owner: string; public_exec: boolean; tenant: boolean; staff: boolean; index: boolean; regulator: boolean }[]>`
      SELECT p.prosecdef AS definer, p.proconfig AS config, pg_get_userbyid(p.proowner) AS owner,
             has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
             has_function_privilege('app_tenant', p.oid, 'EXECUTE') AS tenant,
             has_function_privilege('app_staff', p.oid, 'EXECUTE') AS staff,
             has_function_privilege('app_index', p.oid, 'EXECUTE') AS index,
             has_function_privilege('app_regulator', p.oid, 'EXECUTE') AS regulator
        FROM pg_proc p WHERE p.oid = 'core.authority_review_pending(uuid,uuid)'::regprocedure`
    expect(p).toMatchObject({ definer: true, owner: 'app_migrator', public_exec: false, tenant: true, staff: true, index: false, regulator: false })
    expect(p.config).toContain('search_path=pg_catalog, pg_temp')
    for (const fn of ['market.assert_authority_reviewed_listing()', 'market.assert_authority_reviewed_slice()']) {
      const [t] = await db.admin<{ definer: boolean; public_exec: boolean }[]>`
        SELECT p.prosecdef AS definer, has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec
          FROM pg_proc p WHERE p.oid = ${fn}::regprocedure`
      expect(t, fn).toEqual({ definer: false, public_exec: false })
    }
  })
})

describe('§2 · an offer under review is not listed', () => {
  it('the maker under review, in the seller\'s own session: refused authority_review_pending; the offer stays where it is', async () => {
    const c = await company('T2')
    await give(c.t.id, c.owner2, 'sign', c.owner)
    const id = await offer(c.t.id, c.owner2)
    expect(await failure(listAsSeller(c.t.id, c.owner2, id))).toMatch(REFUSED)
    expect((await db.migrator<{ state: string }[]>`SELECT state::text FROM market.listing WHERE id = ${id}`)[0].state).toBe('consent_precheck')
  })

  it('the maker under review, moved by a staff session (the desk\'s attest, the job): refused too', async () => {
    const c = await company('T2')
    await give(c.t.id, c.owner2, 'sign', c.owner)
    const id = await offer(c.t.id, c.owner2)
    const staff = await singletonTenant(db, 'te_staff')
    const desk = await makeUser(db)
    await addMember(db, staff.id, desk, 'desk')
    expect(await failure(listAsStaff(desk, id))).toMatch(REFUSED)
    expect(await failure(listAsStaff(null, id)), 'a job: no person, the maker answers').toMatch(REFUSED)
  })

  it('a cleared maker, or one compliance has always seen, meets the other guards only', async () => {
    const c = await company('T2')
    await give(c.t.id, c.owner2, 'sign', c.owner)
    await clearReview(c.t.id)
    const id = await offer(c.t.id, c.owner2)
    expect(await failure(listAsSeller(c.t.id, c.owner2, id)) ?? '').not.toMatch(/authority_review_pending/)

    const seeded = await company('T2')
    const seller = await makeUser(db)
    await addMember(db, seeded.t.id, seller, 'signing_officer') // the seed: no check on file counts as cleared
    const id2 = await offer(seeded.t.id, seller)
    expect(await failure(listAsSeller(seeded.t.id, seller, id2)) ?? '').not.toMatch(/authority_review_pending/)
  })

  it('the person pressing is under review though the maker is not: refused', async () => {
    const c = await company('T2')
    const seller = await makeUser(db)
    await addMember(db, c.t.id, seller, 'signing_officer')
    const id = await offer(c.t.id, seller)
    await changeRole(c.t.id, c.viewer, 'signing_officer', c.owner)
    expect(await failure(listAsSeller(c.t.id, c.viewer, id))).toMatch(REFUSED)
  })

  it('another move is untouched, and the migrator is exempt', async () => {
    const c = await company('T2')
    await give(c.t.id, c.owner2, 'sign', c.owner)
    const id = await offer(c.t.id, c.owner2, 'intake')
    expect(await failure(db.as('app_tenant', { tenantId: c.t.id, userId: c.owner2 }, (tx) =>
      tx`UPDATE market.listing SET state = 'withdrawn' WHERE id = ${id}`)) ?? '').not.toMatch(/authority_review_pending/)
    const id2 = await offer(c.t.id, c.owner2)
    expect(await failure(db.migrator`UPDATE market.listing SET state = 'listed' WHERE id = ${id2}`) ?? '').not.toMatch(/authority_review_pending/)
  })
})

describe('§3 · a buyer under review buys nothing', () => {
  async function market() {
    const seller = await company('T2')
    const sellerPerson = await makeUser(db)
    await addMember(db, seller.t.id, sellerPerson, 'signing_officer')
    const listing = await offer(seller.t.id, sellerPerson, 'listed')
    const buyer = await company('T2')
    return { seller, listing, buyer }
  }

  it('the buying person under review: the slice insert is refused authority_review_pending; nothing is written', async () => {
    const m = await market()
    await give(m.buyer.t.id, m.buyer.owner2, 'buy', m.buyer.owner)
    expect(await failure(sliceAs(m.buyer.owner2, m.seller.t.id, m.buyer.t.id, m.listing))).toMatch(REFUSED)
    expect(await db.migrator`SELECT 1 FROM market.slice WHERE listing_id = ${m.listing}`).toHaveLength(0)
  })

  it('a cleared buyer, and a desk person (Mode 1), pass this check', async () => {
    const m = await market()
    await give(m.buyer.t.id, m.buyer.owner2, 'buy', m.buyer.owner)
    await clearReview(m.buyer.t.id)
    expect(await failure(sliceAs(m.buyer.owner2, m.seller.t.id, m.buyer.t.id, m.listing)) ?? '').not.toMatch(/authority_review_pending/)

    const m2 = await market()
    await give(m2.buyer.t.id, m2.buyer.owner2, 'buy', m2.buyer.owner)
    const staff = await singletonTenant(db, 'te_staff')
    const desk = await makeUser(db)
    await addMember(db, staff.id, desk, 'desk')
    expect(await failure(sliceAs(desk, m2.seller.t.id, m2.buyer.t.id, m2.listing)) ?? '').not.toMatch(/authority_review_pending/)
  })

  it('the migrator (the seed, the factories) is exempt', async () => {
    const m = await market()
    await give(m.buyer.t.id, m.buyer.owner2, 'buy', m.buyer.owner)
    expect(await failure(db.migrator`INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units)
                                       VALUES (${m.seller.t.id}, ${m.buyer.t.id}, ${m.listing}, 'matched', '100.000000')`) ?? '').not.toMatch(/authority_review_pending/)
  })
})
