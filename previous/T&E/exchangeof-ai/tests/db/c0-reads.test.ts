/* The reads W2 C0 adds, against a clone of the migrated template (DECISIONS-SPEC §2.5, BUILD-SPEC
   §3.0): what the Wave 2 lanes build on must read what it says it reads.

     · membershipsOf — each seat carries its organisation's kind (0048), its active members
       (a suspended person is nobody's colleague) and C0's empty grant list;
     · authorityHoldersOf — the active signers and buyers, by name, of ONE organisation;
     · sellerStanding — tier, finality, payout and suspension in the seller's own session;
     · sellableCommitments — every commitment with the wizard's refusal, its days left and
       whether an offer on it is live.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), as in tests/db/fee-visibility. */
import { beforeAll, describe, expect, it } from 'vitest'

import type { TenantContext } from '@/lib/auth/session'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'c0_reads'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  tenant: typeof import('@/lib/queries/auth/tenant')
  authority: typeof import('@/lib/queries/auth/authority')
  standing: typeof import('@/lib/queries/market-seller/standing')
  sellable: typeof import('@/lib/queries/market-seller/sellable')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    tenant: await import('@/lib/queries/auth/tenant'),
    authority: await import('@/lib/queries/auth/authority'),
    standing: await import('@/lib/queries/market-seller/standing'),
    sellable: await import('@/lib/queries/market-seller/sellable'),
  }
})

const ctxFor = (tenantId: string, userId: string, role: TenantContext['role'] = 'signing_officer'): TenantContext => ({
  tenantId, orgType: 'customer', dbRole: 'app_tenant', role, kybTier: 'T2', userId, grants: [], accountKind: 'company', activeMembers: 2,
})

describe('membershipsOf — the kind, the active members, the grants', () => {
  it('counts the members whose person is not suspended, and reads the kind', async () => {
    const t = await makeTenant(db, { name: 'Members Ltd' })
    const owner = await makeUser(db, { name: 'Ada Owner' })
    await addMember(db, t.id, owner, 'owner')
    await addMember(db, t.id, await makeUser(db, { name: 'Bo Finance' }), 'finance')
    await addMember(db, t.id, await makeUser(db, { name: 'Cy Gone', status: 'suspended' }), 'viewer')

    const [seat] = await m.tenant.membershipsOf(owner)
    expect(seat).toMatchObject({ organizationId: t.id, role: 'owner', accountKind: 'company', activeMembers: 2, grants: [] })

    await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
    const [again] = await m.tenant.membershipsOf(owner)
    expect(again.accountKind).toBe('personal')
  })

  it('a one-person company reads one active member', async () => {
    const t = await makeTenant(db, { name: 'Demir Yazılım' })
    const ayse = await makeUser(db, { name: 'Ayşe Demir' })
    await addMember(db, t.id, ayse, 'owner')
    expect((await m.tenant.membershipsOf(ayse))[0]).toMatchObject({ activeMembers: 1, accountKind: 'company' })
  })
})

describe('authorityHoldersOf — who can sell and buy for ONE organisation, by name', () => {
  it('names the active signers and buyers, and nobody from another organisation', async () => {
    const t = await makeTenant(db, { name: 'Holders Ltd' })
    const other = await makeTenant(db, { name: 'Elsewhere Ltd' })
    await addMember(db, t.id, await makeUser(db, { name: 'Owen Owner' }), 'owner')
    const signer = await makeUser(db, { name: 'Sena Signer' })
    await addMember(db, t.id, signer, 'signing_officer')
    const buyer = await makeUser(db, { name: 'Burak Buyer' })
    await addMember(db, t.id, buyer, 'buyer_officer')
    await addMember(db, t.id, await makeUser(db, { name: 'Sid Suspended', status: 'suspended' }), 'buyer_officer')
    await addMember(db, other.id, await makeUser(db, { name: 'Else Signer' }), 'signing_officer')

    expect(await m.authority.authorityHoldersOf(t.id)).toEqual({
      sign: [{ userId: signer, name: 'Sena Signer' }],
      buy: [{ userId: buyer, name: 'Burak Buyer' }],
    })
    expect(await m.authority.authorityHoldersOf((await makeTenant(db)).id)).toEqual({ sign: [], buy: [] })
  })
})

describe('sellerStanding — in the seller\'s own session', () => {
  it('reads the tier, the finality acknowledgement, the payout account and the suspension', async () => {
    const t = await makeTenant(db, { kybTier: 'T2', name: 'Standing Ltd' })
    const signer = await makeUser(db)
    await addMember(db, t.id, signer, 'signing_officer')
    const ctx = ctxFor(t.id, signer)

    expect(await m.standing.sellerStanding(ctx)).toEqual({ tier: 'T2', finalitySigned: false, payoutTrusted: false, suspended: false })

    await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${t.id}, 'finality', 'v1', ${signer})`
    expect((await m.standing.sellerStanding(ctx)).finalitySigned).toBe(true)

    await db.migrator`UPDATE core.tenant SET admin_suspended_at = now(), admin_suspended_reason = 'test' WHERE id = ${t.id}`
    expect((await m.standing.sellerStanding(ctx)).suspended).toBe(true)
  })
})

describe('sellableCommitments — the wizard\'s refusal, the days left, a live offer', () => {
  it('lists every commitment of the organisation with its refusal, and marks a live offer', async () => {
    const t = await makeTenant(db, { kybTier: 'T2', name: 'Sellable Ltd' })
    const signer = await makeUser(db)
    await addMember(db, t.id, signer, 'signing_officer')
    const rule = await makeInstrumentRule(db)
    const listed = await makeCommitment(db, t.id)
    const unverified = await makeCommitment(db, t.id, { verified: false })
    await makeListing(db, t.id, listed, rule, { state: 'listed' })
    // Another organisation's commitment never reads here.
    await makeCommitment(db, (await makeTenant(db)).id)

    const rows = await m.sellable.sellableCommitments(ctxFor(t.id, signer), '2026-09-25')
    const byId = new Map(rows.map((r) => [r.commitmentId, r]))
    expect(rows).toHaveLength(2)
    expect(byId.get(listed)).toMatchObject({ hasLiveListing: true, strandedP50: null, forecastQuality: null, daysRemaining: 462 })
    // No consent authority is on the register in this clone: the wizard's own answer.
    expect(byId.get(listed)?.refusal).toEqual({ code: 'authority_unknown' })
    // Round 3 · Stage 4 (founder, 9 Oct 2026; plan 3a): an unverified commitment is not refused for
    // being unverified any more — it meets the same next rule as the verified one.
    expect(byId.get(unverified)).toMatchObject({ hasLiveListing: false, refusal: { code: 'authority_unknown' } })
  })
})
