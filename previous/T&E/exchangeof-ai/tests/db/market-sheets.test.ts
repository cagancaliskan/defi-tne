/* The two record sheets against the real row-level security (plan v4.1 §1.1, 22 Sep 2026).

   lib/queries/market/transfer.ts `resolveTransfer` and lib/queries/market/request.ts
   `requestSheet` decide what `?sheet=transfer&id=` and `?sheet=request&id=` may show. Their
   unit tests prove the walk and the order of the guard with scripted answers; this proves the
   answers themselves come from the policies, run through the same `withSession` door the
   application uses:

     · a SELLER opening its own listing id reaches the listing;
     · a BUYER opening that same listing id — a row it cannot read — reaches only its OWN
       slice under it, canonicalised; several of its own slices → the parent; none → null;
     · a buyer never learns about another buyer's slice of the same divisible offer;
     · a STRANGER reaches nothing, by listing id or by slice id;
     · a request: its owner reads it, another buyer gets null (the tenant guard over the
       staff-shaped reads), a seller with a listed offer on the instrument reads it through its
       own session, a seller without one gets null.

   Application modules read DATABASE_URL at import, so the clone's URL is installed before they
   are imported — the pattern in tests/db/thread.test.ts. */
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { TenantContext } from '@/lib/auth/session'
import { PERMS, type Permission, type Role } from '@/lib/auth/roles'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'market_sheets'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

let transfer: typeof import('@/lib/queries/market/transfer')
let request: typeof import('@/lib/queries/market/request')
let session: typeof import('@/lib/db/withSession')

let seller: string
let buyer: string
let otherBuyer: string
let stranger: string
let user: string

/** One indivisible listed offer, matched once to `buyer`. */
let listing: string
let slice: string
/** A divisible offer: two parts to `buyer`, one to `otherBuyer`. */
let divisible: string
let partA: string
let partB: string
let partOther: string
/** A listed offer nobody has matched. */
let unmatched: string
/** A request `buyer` opened, and one `otherBuyer` opened. */
let rfqMine: string
let rfqOther: string

const UNKNOWN = '00000000-0000-4000-8000-00000000abcd'

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  session = await import('@/lib/db/withSession')
  transfer = await import('@/lib/queries/market/transfer')
  request = await import('@/lib/queries/market/request')

  seller = (await makeTenant(db, { kybTier: 'T2', name: 'Sheets Seller' })).id
  buyer = (await makeTenant(db, { kybTier: 'T2', name: 'Sheets Buyer' })).id
  otherBuyer = (await makeTenant(db, { kybTier: 'T2', name: 'Sheets Other Buyer' })).id
  stranger = (await makeTenant(db, { kybTier: 'T2', name: 'Sheets Stranger' })).id
  user = await makeUser(db)
  const rule = await makeInstrumentRule(db, { priceMode: 'rfq' })
  const commitment = await makeCommitment(db, seller)

  listing = await makeListing(db, seller, commitment, rule, { state: 'listed' })
  slice = await makeSlice(db, listing, seller, buyer, { state: 'matched' })

  divisible = await makeListing(db, seller, commitment, rule, { state: 'listed', divisible: true, units: '300.000000' })
  partA = await makeSlice(db, divisible, seller, buyer, { state: 'settled', units: '100.000000' })
  partB = await makeSlice(db, divisible, seller, buyer, { state: 'matched', units: '100.000000' })
  partOther = await makeSlice(db, divisible, seller, otherBuyer, { state: 'matched', units: '100.000000' })

  unmatched = await makeListing(db, seller, commitment, rule, { state: 'listed' })

  const [mine] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state)
    VALUES (${buyer}, ${rule}, 10, 'PTU-month', ops.now() + interval '1 day', 'open') RETURNING id`
  const [other] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state)
    VALUES (${otherBuyer}, ${rule}, 20, 'PTU-month', ops.now() + interval '1 day', 'open') RETURNING id`
  rfqMine = mine.id
  rfqOther = other.id
}, 120_000)

const reader = (tenantId: string) => ({ tenantId, userId: user, orgType: 'customer' as const, role: 'owner' })
const resolve = (tenantId: string, id: unknown) => session.withSession(reader(tenantId), (tx) => transfer.resolveTransfer(tx, id))

describe('resolveTransfer — the seller', () => {
  it('its own listing id reaches the listing', async () => {
    expect(await resolve(seller, listing)).toEqual({ kind: 'listing', id: listing, state: 'listed', stateOf: 'listing' })
    expect(await resolve(seller, unmatched)).toEqual({ kind: 'listing', id: unmatched, state: 'listed', stateOf: 'listing' })
  })

  it('a slice of its listing reaches the slice', async () => {
    expect(await resolve(seller, slice)).toEqual({ kind: 'slice', id: slice, state: 'matched', stateOf: 'slice' })
  })
})

describe('resolveTransfer — the buyer, who cannot read the listing row', () => {
  it('the seller’s listing id is canonicalised to the buyer’s OWN slice under it', async () => {
    expect(await resolve(buyer, listing)).toEqual({ kind: 'slice', id: slice, state: 'matched', stateOf: 'slice' })
  })

  it('its slice id reaches the slice', async () => {
    expect(await resolve(buyer, slice)).toEqual({ kind: 'slice', id: slice, state: 'matched', stateOf: 'slice' })
  })

  it('a divisible offer it took two parts of → the parent, over ITS parts only', async () => {
    expect(await resolve(buyer, divisible)).toEqual({ kind: 'listing', id: divisible, state: 'matched', stateOf: 'slice' })
    const parts = await session.withSession(reader(buyer), (tx) => transfer.slicesUnder(tx, divisible))
    expect(parts.map((p) => p.id).sort()).toEqual([partA, partB].sort())
    expect(parts.map((p) => p.id)).not.toContain(partOther)
  })

  it('another buyer of the same offer reaches only ITS part — never this buyer’s', async () => {
    expect(await resolve(otherBuyer, divisible)).toEqual({ kind: 'slice', id: partOther, state: 'matched', stateOf: 'slice' })
    expect(await resolve(otherBuyer, partA)).toBeNull()
    expect(await resolve(buyer, partOther)).toBeNull()
  })

  it('an offer it holds no part of → null', async () => {
    expect(await resolve(buyer, unmatched)).toBeNull()
  })
})

describe('resolveTransfer — a stranger reaches nothing', () => {
  it('by listing id, by slice id, by divisible parent, by unmatched offer', async () => {
    for (const id of [listing, slice, divisible, partA, partOther, unmatched]) expect(await resolve(stranger, id), id).toBeNull()
  })

  it('an id that exists nowhere is the same answer for everyone', async () => {
    for (const t of [seller, buyer, stranger]) expect(await resolve(t, UNKNOWN)).toBeNull()
  })

  it('a malformed id never reaches the database, even with a live session', async () => {
    for (const id of ['not-a-uuid', ['a', 'b'], '', undefined]) expect(await resolve(seller, id)).toBeNull()
  })
})

describe('requestSheet — the tenant guard over the staff-shaped reads', () => {
  const ctx = (tenantId: string, role: Role): TenantContext => ({ tenantId, orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role, kybTier: 'T2', userId: user })
  const may = (role: Role) => (p: Permission) => PERMS[role].includes(p)
  const open = (tenantId: string, role: Role, id: string) => request.requestSheet(ctx(tenantId, role), may(role), id)

  it('the buyer reads its own request, with its quotes', async () => {
    const out = await open(buyer, 'buyer_officer', rfqMine)
    expect(out?.seat).toBe('buyer')
    expect(out?.seat === 'buyer' ? out.rfq.id : null).toBe(rfqMine)
  })

  it('ANOTHER buyer’s request → null (the staff-shaped read found it; the guard refused it)', async () => {
    expect(await open(buyer, 'buyer_officer', rfqOther)).toBeNull()
    expect(await open(stranger, 'buyer_officer', rfqMine)).toBeNull()
  })

  it('a seller with a listed offer on the instrument reads it through its own session', async () => {
    const out = await open(seller, 'signing_officer', rfqMine)
    expect(out?.seat).toBe('seller')
    expect(out?.seat === 'seller' ? out.rfq.id : null).toBe(rfqMine)
    // The seller never receives the buyer's organisation — the seller shape has no tenant.
    expect(out?.seat === 'seller' && 'tenantId' in out.rfq).toBe(false)
  })

  it('a seller with nothing listed on the instrument → null (seller_rfq_r)', async () => {
    expect(await open(stranger, 'signing_officer', rfqMine)).toBeNull()
  })

  // Wave 0 T6: the seat is answered before any read — who can open requests, never "does not exist".
  it('a seat holding neither verb → { seat: none }, whoever owns the request, nothing read', async () => {
    expect(await open(buyer, 'owner', rfqMine)).toEqual({ seat: 'none' })
    expect(await open(stranger, 'owner', rfqMine)).toEqual({ seat: 'none' })
  })

  it('an unknown id → null', async () => {
    expect(await open(buyer, 'buyer_officer', UNKNOWN)).toBeNull()
    expect(await open(seller, 'signing_officer', UNKNOWN)).toBeNull()
  })
})
