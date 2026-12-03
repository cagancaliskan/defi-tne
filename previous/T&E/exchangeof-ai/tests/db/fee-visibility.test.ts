/* Each party sees only its own fee (20 §6: "the fee is invoiced separately to the party it
   is charged to").

   Two reads showed both parties' fees to either party, because both run staff-shaped where
   market.fee_invoice's party_r policy (0020) does not apply:
     · lib/queries/market-buyer/matches.ts getMatch — `/market/matches/[id]` (asMarketReader)
       returned the seller's AND the buyer's fee invoices;
     · lib/queries/transfers/slice.ts settlementView — the settlement widget and the evidence
       pack JSON download carried seller_fee and buyer_fee (and the seller's launch waiver) to
       either party; the component hid a line, the payload did not.
   A seller's fee shown to the buyer gives away the seller's net recovery; a buyer's fee shown
   to the seller gives away the buyer's all-in cost.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), as in tests/db/transfers.test.ts. */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'fee_visibility'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  matches: typeof import('@/lib/queries/market-buyer/matches')
  buyerSql: typeof import('@/lib/queries/market-buyer/sql')
  slices: typeof import('@/lib/queries/transfers/slice')
}
let m: Mod

let seller: string
let buyer: string
let stranger: string
let provider: string
let user: string
let slice: string

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    matches: await import('@/lib/queries/market-buyer/matches'),
    buyerSql: await import('@/lib/queries/market-buyer/sql'),
    slices: await import('@/lib/queries/transfers/slice'),
  }

  seller = (await makeTenant(db, { kybTier: 'T2', name: 'Fee Seller' })).id
  buyer = (await makeTenant(db, { kybTier: 'T2', name: 'Fee Buyer' })).id
  stranger = (await makeTenant(db, { kybTier: 'T2', name: 'Fee Stranger' })).id
  provider = (await makeTenant(db, { orgType: 'provider', name: 'Fee Provider' })).id
  user = await makeUser(db)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller, await makeCommitment(db, seller), rule, { state: 'listed' })
  slice = await makeSlice(db, listing, seller, buyer, { state: 'settled' })

  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    const [sched] = await tx<{ id: string }[]>`INSERT INTO market.fee_schedule (code, effective_from) VALUES ('fee-visibility', now()) RETURNING id`
    await tx`INSERT INTO market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency, price_mode, ubo_overlap, corridor_snapshot)
             VALUES (${seller}, ${buyer}, ${listing}, ${slice}, 60, 'USD', 'desk', false, '{}')`
    await tx`INSERT INTO market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency, payer_tenant_id, payee_tenant_id, funds_collected_at, payout_at, payout_amount)
             VALUES (${seller}, ${buyer}, ${listing}, ${slice}, 6000, 'USD', ${buyer}, ${seller}, now(), now(), 6000)`
    const [fa] = await tx<{ id: string }[]>`
      INSERT INTO market.fee_assessment (tenant_id, buyer_tenant_id, listing_id, slice_id, schedule_id, base_face_value, base_currency, seller_fee, buyer_fee, provider_share, invoice_currency, waived)
      VALUES (${seller}, ${buyer}, ${listing}, ${slice}, ${sched.id}, 6000, 'USD', 0, 120, 0, 'USD', true) RETURNING id`
    await tx`INSERT INTO market.fee_waiver (fee_assessment_id, reason, would_have_been, currency, approved_by) VALUES (${fa.id}, 'launch_first_three', 600, 'USD', ${user})`
    await tx`INSERT INTO market.fee_invoice (fee_assessment_id, party_tenant_id, side, amount, currency, issued_at) VALUES (${fa.id}, ${seller}, 'seller', 0, 'USD', now())`
    await tx`INSERT INTO market.fee_invoice (fee_assessment_id, party_tenant_id, side, amount, currency, issued_at) VALUES (${fa.id}, ${buyer}, 'buyer', 120, 'USD', now())`
  })
}, 120_000)

const reader = (tenantId: string, orgType: 'customer' | 'provider' = 'customer') => ({ tenantId, userId: user, orgType, role: orgType === 'provider' ? 'account_owner' : 'owner' })

describe('/market/matches/[id] (getMatch): each party reads its own fee invoice only', () => {
  it('the buyer sees the buyer invoice and not the seller’s', async () => {
    const detail = await m.buyerSql.asMarketReader((tx) => m.matches.getMatch(tx, slice, buyer))
    expect(detail?.side).toBe('buyer')
    expect(detail?.feeInvoices.map((f) => f.side)).toEqual(['buyer'])
    expect(detail?.feeInvoices[0].amount).toBe('120.000000')
  })

  it('the seller sees the seller invoice and not the buyer’s', async () => {
    const detail = await m.buyerSql.asMarketReader((tx) => m.matches.getMatch(tx, slice, seller))
    expect(detail?.side).toBe('seller')
    expect(detail?.feeInvoices.map((f) => f.side)).toEqual(['seller'])
  })

  it('an organisation that is neither party gets no match at all', async () => {
    expect(await m.buyerSql.asMarketReader((tx) => m.matches.getMatch(tx, slice, stranger))).toBeNull()
  })
})

describe('settlementView: the fee lines and the waiver are the reader’s own side', () => {
  it('the buyer: its own fee, no seller fee, no seller waiver, its own invoice', async () => {
    const v = await m.slices.settlementView(reader(buyer), slice)
    expect(v?.readerSide).toBe('buyer')
    expect(v?.fee).toMatchObject({ buyerFee: '120.000000', sellerFee: null, waived: false, wouldHaveBeen: null })
    expect(v?.invoices.map((i) => i.side)).toEqual(['buyer'])
    // The evidence-pack JSON download serialises this view: nothing of the seller's fee in it.
    expect(JSON.stringify(v)).not.toContain('600.000000')
  })

  it('the seller: its own fee and its waiver, no buyer fee, its own invoice', async () => {
    const v = await m.slices.settlementView(reader(seller), slice)
    expect(v?.readerSide).toBe('seller')
    expect(v?.fee).toMatchObject({ sellerFee: '0.000000', buyerFee: null, waived: true, wouldHaveBeen: '600.000000' })
    expect(v?.invoices.map((i) => i.side)).toEqual(['seller'])
    expect(JSON.stringify(v?.fee)).not.toContain('120.000000')
  })

  it('staff see both sides; a provider and a stranger see no money', async () => {
    const staff = await m.slices.settlementView({ tenantId: null, userId: user, orgType: 'te_staff', role: 'desk' }, slice)
    expect(staff?.readerSide).toBeNull()
    expect(staff?.fee).toMatchObject({ sellerFee: '0.000000', buyerFee: '120.000000', waived: true, wouldHaveBeen: '600.000000' })
    expect(staff?.invoices.map((i) => i.side).sort()).toEqual(['buyer', 'seller'])
    expect(await m.slices.settlementView(reader(provider, 'provider'), slice)).toBeNull()
    expect(await m.slices.settlementView(reader(stranger), slice)).toBeNull()
  })
})

describe('feeForReader', () => {
  const fee = { sellerFee: '10.000000', buyerFee: '12.000000', currency: 'USD', waived: true, wouldHaveBeen: '10.000000', status: 'finalised' }
  it('strips the counterparty’s side and keeps staff whole', () => {
    expect(m.slices.feeForReader('seller', fee)).toEqual({ ...fee, buyerFee: null })
    expect(m.slices.feeForReader('buyer', fee)).toEqual({ ...fee, sellerFee: null, waived: false, wouldHaveBeen: null })
    expect(m.slices.feeForReader(null, fee)).toEqual(fee)
  })
})
