/* lib/queries/thread.ts — one transfer's life, read from whichever station you stand at.

   Four things are worth a database to prove, because none of them can be proved in a unit
   test: that the chain resolves in every direction the FKs allow, that a divisible listing
   comes back as SEVERAL transfers rather than the first one and a lie, that a lane the
   reader is not party to reads as WITHHELD rather than empty, and that the index's chain
   really does stop at the slice.

   Application modules read DATABASE_URL at import, so the clone's URL is installed before
   they are imported — the pattern in tests/db/fee-visibility.test.ts. */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'thread'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

let thread: typeof import('@/lib/queries/thread')
let seller: string
let buyer: string
let user: string

let commitment: string
let listing: string
let slice: string
/** A second listing on the same commitment, divisible, carrying two slices. */
let divisible: string
let sliceA: string
let sliceB: string

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  thread = await import('@/lib/queries/thread')

  seller = (await makeTenant(db, { kybTier: 'T2', name: 'Thread Seller' })).id
  buyer = (await makeTenant(db, { kybTier: 'T2', name: 'Thread Buyer' })).id
  user = await makeUser(db)
  const rule = await makeInstrumentRule(db)
  commitment = await makeCommitment(db, seller)

  listing = await makeListing(db, seller, commitment, rule, { state: 'listed' })
  slice = await makeSlice(db, listing, seller, buyer, { state: 'settled' })

  divisible = await makeListing(db, seller, commitment, rule, { state: 'listed', divisible: true, units: '200.000000' })
  sliceA = await makeSlice(db, divisible, seller, buyer, { state: 'matched', units: '50.000000' })
  sliceB = await makeSlice(db, divisible, seller, buyer, { state: 'matched', units: '50.000000' })

  /* The ladders. Direct inserts do not fire the transition triggers, so the history is
     written here — which is also what lets the ordering assertion below mean something. */
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    await tx`INSERT INTO market.listing_state_event (listing_id, from_state, to_state, at)
             VALUES (${listing}, 'intake', 'attested', now() - interval '3 days'),
                    (${listing}, 'attested', 'listed', now() - interval '2 days')`
    await tx`INSERT INTO market.slice_state_event (slice_id, from_state, to_state, at)
             VALUES (${slice}, 'matched', 'consented', now() - interval '1 day'),
                    (${slice}, 'consented', 'settled', now())`
    const [st] = await tx<{ id: string }[]>`
      INSERT INTO market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency, payer_tenant_id, payee_tenant_id, funds_collected_at)
      VALUES (${seller}, ${buyer}, ${listing}, ${slice}, 6000.125000, 'USD', ${buyer}, ${seller}, now()) RETURNING id`
    await tx`INSERT INTO market.payment_event (settlement_id, kind, amount, currency, idempotency_key, at)
             VALUES (${st.id}, 'collect', 6000.125000, 'USD', ${`thread-${slice}`}, now())`
  })
}, 120_000)

const as = (tenantId: string) => ({ tenantId, userId: user, orgType: 'customer' as const, role: 'owner' })
/* A function, not a constant: `user` is assigned in beforeAll, and a module-level constant
   would capture it while it is still undefined. */
const staff = () => ({ tenantId: null, userId: user, orgType: 'te_staff' as const, role: 'desk' })

describe('chainOf — the chain resolves in every direction the foreign keys allow', () => {
  it('from a SLICE, finds the listing above it and the commitment above that', async () => {
    const c = await thread.chainOf({ kind: 'slice', id: slice }, staff())
    expect(c?.commitmentId).toBe(commitment)
    expect(c?.listingId).toBe(listing)
    expect(c?.sliceIds).toEqual([slice])
  })

  it('from a COMMITMENT, finds the listing carved out of it', async () => {
    const c = await thread.chainOf({ kind: 'commitment', id: commitment }, staff())
    expect(c?.commitmentId).toBe(commitment)
    expect(c?.listingId).toBeTruthy()
  })

  /* THE DIVISIBLE CASE, which is why the founder's one noun needed a parent/child answer.
     `slice_listing_idx` is not unique; the trigger at 0007_market.sql:1021 refuses a second
     slice only when the listing is INDIVISIBLE. */
  it('from a DIVISIBLE listing, returns every slice carved from it — not the first one', async () => {
    const c = await thread.chainOf({ kind: 'listing', id: divisible }, staff())
    expect(c?.sliceIds.sort()).toEqual([sliceA, sliceB].sort())
  })

  it('returns null for an id that resolves to nothing', async () => {
    expect(await thread.chainOf({ kind: 'slice', id: '00000000-0000-4000-8000-000000000000' }, staff())).toBeNull()
  })
})

describe('the lanes', () => {
  it('reads every lane, oldest first, and money leaves as a decimal STRING', async () => {
    const c = await thread.chainOf({ kind: 'slice', id: slice }, staff())
    const lanes = new Set(c?.events.map((e) => e.lane))
    expect(lanes.has('listing')).toBe(true)
    expect(lanes.has('slice')).toBe(true)
    expect(lanes.has('payment')).toBe(true)

    const at = (c?.events ?? []).map((e) => e.at)
    expect(at, 'events arrive oldest first').toEqual([...at].sort())

    const pay = c?.events.find((e) => e.lane === 'payment')
    // CLAUDE.md rule 3: money is a decimal string, never a JS number — and a Decimal cannot
    // cross into the sheet, where it would arrive as {} with no type error.
    expect(typeof pay?.amount).toBe('string')
    expect(pay?.amount).toContain('6000.125')
    // <Money> cannot render a figure without a currency, so the lane carries one.
    expect(pay?.currency).toBe('USD')
  })

  /* WHAT RLS CANNOT SAY. market.listing_state_event is party-scoped to the seller
     (0020_tenant_read_perimeter.sql:212-214), so a BUYER opening the same transfer gets a
     silently empty listing lane. Empty and withheld are different sentences. */
  it('tells a buyer its listing lane is WITHHELD, not that nothing happened', async () => {
    const asBuyer = await thread.chainOf({ kind: 'slice', id: slice }, as(buyer))
    expect(asBuyer, 'the buyer can see the slice at all').not.toBeNull()
    expect(asBuyer?.events.some((e) => e.lane === 'slice')).toBe(true)
    expect(asBuyer?.visibility.listing).toBe('withheld')

    const asSeller = await thread.chainOf({ kind: 'slice', id: slice }, as(seller))
    expect(asSeller?.visibility.listing).toBe('shown')
  })

  /* The desk's pipeline history is revoked from app_tenant outright (0020:78), so it is not
     a matter of having no rows — a customer session that merely NAMES the table gets 42501.
     The lane is therefore decided by the SEAT, before the query runs. */
  it('keeps the desk pipeline lane for staff and withholds it from a customer', async () => {
    expect((await thread.chainOf({ kind: 'slice', id: slice }, staff()))?.visibility.deal).toBe('shown')
    expect((await thread.chainOf({ kind: 'slice', id: slice }, as(seller)))?.visibility.deal).toBe('withheld')
  })

  /* The regression that made the previous rule wrong in BOTH directions: a lane with no rows
     is not a hidden lane. Staff can read every listing; this one simply has a history. */
  it('does not call a quiet lane withheld — staff read every lane they hold', async () => {
    const c = await thread.chainOf({ kind: 'listing', id: divisible }, staff())
    expect(c?.visibility.listing).toBe('shown')
    expect(c?.events.some((e) => e.lane === 'listing')).toBe(false)
  })
})
