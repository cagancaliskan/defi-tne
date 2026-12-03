/* "Capacities I want" in the database (0915_market_want.sql; Round 3 · Stage 6, lane C). Proven
   against a real clone of the migrated template, as the application's roles:

     OWN ROW   a person adds, reads, marks seen and removes their own follow in their own
               organisation, and nobody else's — not a colleague's, not another organisation's; they
               never write the notice columns;
     STAFF     app_staff reads every follow and stamps the notice (notified_at, notified_ref), and
               nothing else; the regulator reads them all and writes none;
     SHAPE     one follow per person, organisation, instrument and side; the side is buy or sell;
     MATCHER   lib/market/wants.ts `tellFollowers` end to end on the clone: an offer tells the buy
               follows of its instrument in other organisations — never the seller's own colleague,
               never a suspended organisation, never a person who left — with one mail each, keyed
               `want:<id>:<ref>`; a second offer inside a day tells nobody; a request tells the sell
               follows. The application modules read DATABASE_URL at import, so the clone's URLs are
               installed before they are imported (tests/db/seller-floor.test.ts does the same). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'want_rls'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? '?'} ${(err.message ?? '').split(':')[0]}`
  }
}

type Mod = {
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  wants: typeof import('@/lib/market/wants')
}
let m: Mod

let buyer: TenantRow
let seller: TenantRow
let suspended: TenantRow
let ada: string // buyer org
let bora: string // buyer org, and a member of the seller org too
let cem: string // seller org: the one who sells
let deniz: string // seller org: a colleague who follows the same instrument
let ece: string // the suspended org
let fikret: string // in the buyer org, but the account is suspended

beforeAll(async () => {
  buyer = await makeTenant(db, { kybTier: 'T2', name: 'Northwind Buying' })
  seller = await makeTenant(db, { kybTier: 'T2', name: 'Southwind Selling' })
  suspended = await makeTenant(db, { kybTier: 'T2', name: 'Paused Co' })
  ada = await makeUser(db, { name: 'Ada' })
  bora = await makeUser(db, { name: 'Bora' })
  cem = await makeUser(db, { name: 'Cem' })
  deniz = await makeUser(db, { name: 'Deniz' })
  ece = await makeUser(db, { name: 'Ece' })
  fikret = await makeUser(db, { name: 'Fikret' })
  await addMember(db, buyer.id, ada, 'buyer_officer')
  await addMember(db, buyer.id, bora, 'buyer_officer')
  await addMember(db, seller.id, bora, 'viewer')
  await addMember(db, seller.id, cem, 'signing_officer')
  await addMember(db, seller.id, deniz, 'trader')
  await addMember(db, suspended.id, ece, 'buyer_officer')
  await addMember(db, buyer.id, fikret, 'buyer_officer')
  await db.migrator`UPDATE auth."user" SET status = 'suspended' WHERE id = ${fikret}`
  await db.migrator`UPDATE core.tenant SET admin_suspended_at = now(), admin_suspended_reason = 'test' WHERE id = ${suspended.id}`

  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    wants: await import('@/lib/market/wants'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
  await m.adapters.adapters()
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

const as = <T>(userId: string, tenantId: string, fn: (tx: Sql) => Promise<T>) => db.as('app_tenant', { tenantId, userId }, fn)
const follow = (userId: string, tenantId: string, instrument: string, side: 'buy' | 'sell', forUser = userId, forTenant = tenantId) =>
  as(userId, tenantId, (tx) => tx`
    INSERT INTO market.want (tenant_id, user_id, instrument, side)
    VALUES (${forTenant}, ${forUser}, ${instrument}::market.instrument_kind, ${side})
    ON CONFLICT (tenant_id, user_id, instrument, side) DO NOTHING`)
const wantsOf = (userId: string) => db.migrator<{ id: string; tenant_id: string; instrument: string; side: string; notified_at: Date | null; notified_ref: string | null; seen_at: Date | null }[]>`
  SELECT id::text, tenant_id::text, instrument::text, side, notified_at, notified_ref, seen_at FROM market.want WHERE user_id = ${userId} ORDER BY instrument, side`

describe('OWN ROW — a person’s own follow, in their own organisation', () => {
  it('adds, reads, marks seen and removes their own follow', async () => {
    expect(await failure(follow(ada, buyer.id, 'vertex_gsu', 'buy'))).toBeNull()
    expect(await failure(follow(ada, buyer.id, 'vertex_gsu', 'buy'))).toBeNull() // a second "on" is a no-op
    const mine = await as(ada, buyer.id, (tx) => tx<{ instrument: string; side: string }[]>`SELECT instrument::text, side FROM market.want`)
    expect(mine).toEqual([{ instrument: 'vertex_gsu', side: 'buy' }])
    const seen = await as(ada, buyer.id, (tx) => tx`UPDATE market.want SET seen_at = ops.now() WHERE instrument = 'vertex_gsu'`)
    expect(seen.count).toBe(1)
    const gone = await as(ada, buyer.id, (tx) => tx`DELETE FROM market.want WHERE instrument = 'vertex_gsu'`)
    expect(gone.count).toBe(1)
    expect(await wantsOf(ada)).toEqual([])
  })

  it('a colleague’s follow is invisible, unwritable and undeletable', async () => {
    await follow(bora, buyer.id, 'openai_gc', 'buy')
    const seen = await as(ada, buyer.id, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.want`)
    expect(seen[0].n).toBe(0)
    expect(await failure(follow(ada, buyer.id, 'openai_gc', 'buy', bora))).toMatch(/^42501 /)
    expect((await as(ada, buyer.id, (tx) => tx`UPDATE market.want SET seen_at = ops.now() WHERE user_id = ${bora}`)).count).toBe(0)
    expect((await as(ada, buyer.id, (tx) => tx`DELETE FROM market.want WHERE user_id = ${bora}`)).count).toBe(0)
    expect(await wantsOf(bora)).toHaveLength(1)
  })

  it('another organisation’s follow is not written from this one', async () => {
    expect(await failure(follow(bora, buyer.id, 'openai_gc', 'sell', bora, seller.id))).toMatch(/^42501 /)
  })

  it('a person never writes the notice columns', async () => {
    expect(await failure(as(bora, buyer.id, (tx) => tx`UPDATE market.want SET notified_at = ops.now()`))).toMatch(/^42501 permission denied/)
    expect(await failure(as(bora, buyer.id, (tx) => tx`UPDATE market.want SET notified_ref = 'x'`))).toMatch(/^42501 permission denied/)
  })
})

describe('STAFF and the regulator', () => {
  it('app_staff reads every follow and stamps the notice, and nothing else', async () => {
    const all = (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.want`)[0].n
    const staff = await db.as('app_staff', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.want`)
    expect(staff[0].n).toBe(all)
    expect(await failure(db.as('app_staff', {}, (tx) => tx`UPDATE market.want SET notified_at = notified_at, notified_ref = notified_ref`))).toBeNull()
    expect(await failure(db.as('app_staff', {}, (tx) => tx`UPDATE market.want SET seen_at = ops.now()`))).toMatch(/^42501 permission denied/)
    expect(await failure(db.as('app_staff', {}, (tx) => tx`DELETE FROM market.want`))).toMatch(/^42501 permission denied/)
    expect(await failure(db.as('app_staff', {}, (tx) => tx`INSERT INTO market.want (tenant_id, user_id, instrument, side) VALUES (${buyer.id}, ${ada}, 'azure_ptu', 'buy')`))).toMatch(/^42501 permission denied/)
  })

  it('the regulator reads every follow and writes none', async () => {
    const all = (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.want`)[0].n
    const reg = await db.as('app_regulator', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.want`)
    expect(reg[0].n).toBe(all)
    expect(await failure(db.as('app_regulator', {}, (tx) => tx`UPDATE market.want SET seen_at = ops.now()`))).toMatch(/^42501 /)
  })
})

describe('SHAPE', () => {
  it('one follow per person, organisation, instrument and side; the side is buy or sell', async () => {
    expect(await failure(db.migrator`INSERT INTO market.want (tenant_id, user_id, instrument, side) VALUES (${buyer.id}, ${bora}, 'openai_gc', 'buy')`)).toMatch(/^23505 /)
    expect(await failure(db.migrator`INSERT INTO market.want (tenant_id, user_id, instrument, side) VALUES (${buyer.id}, ${bora}, 'openai_gc', 'both')`)).toMatch(/^23514 /)
  })
})

describe('MATCHER — tellFollowers on the clone', () => {
  const mails = async (template: string, userId: string) =>
    (await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.outbox_message o JOIN auth."user" u ON u.email = o.to_address
       WHERE o.template = ${template} AND u.id = ${userId}`)[0].n

  it('an offer tells the buy follows of its instrument in other organisations, one mail each, once a day', async () => {
    const rule = await makeInstrumentRule(db, { instrument: 'azure_ptu', priceMode: 'posted' })
    const commitment = await makeCommitment(db, seller.id)
    const listing = await makeListing(db, seller.id, commitment, rule, { state: 'listed', priceMode: 'posted' })

    await follow(ada, buyer.id, 'azure_ptu', 'buy') // told
    await follow(bora, buyer.id, 'azure_ptu', 'buy') // told: Bora is also in the seller org, but did not sell
    await follow(deniz, seller.id, 'azure_ptu', 'buy') // the seller's colleague: never told
    await follow(ece, suspended.id, 'azure_ptu', 'buy') // a suspended organisation: never told
    await follow(fikret, buyer.id, 'azure_ptu', 'buy') // an account no longer active: never told
    await follow(cem, seller.id, 'azure_ptu', 'sell') // the other side: not about an offer

    expect(await m.wants.tellFollowers({ kind: 'offered', listingId: listing, actorUserId: cem })).toBe(2)
    for (const who of [ada, bora]) {
      expect(await mails('want.offered', who)).toBe(1)
      const [w] = (await wantsOf(who)).filter((r) => r.instrument === 'azure_ptu' && r.side === 'buy')
      expect(w.notified_ref).toBe(`offered:${listing}`)
      expect(w.notified_at).not.toBeNull()
    }
    for (const who of [deniz, ece, fikret, cem]) {
      expect(await mails('want.offered', who)).toBe(0)
      expect((await wantsOf(who)).every((r) => r.notified_at === null)).toBe(true)
    }

    // A second offer inside the day tells nobody; the database's claim agrees with the pure rule.
    const again = await makeListing(db, seller.id, commitment, rule, { state: 'listed', priceMode: 'posted', units: '1.000000' })
    expect(await m.wants.tellFollowers({ kind: 'offered', listingId: again, actorUserId: cem })).toBe(0)
    expect(await mails('want.offered', ada)).toBe(1)

    // The acting person is never told, even when they follow from another organisation.
    await addMember(db, buyer.id, cem, 'buyer_officer')
    await follow(cem, buyer.id, 'azure_ptu', 'buy')
    const third = await makeListing(db, seller.id, commitment, rule, { state: 'listed', priceMode: 'posted', units: '2.000000' })
    expect(await m.wants.tellFollowers({ kind: 'offered', listingId: third, actorUserId: cem })).toBe(0)
  })

  it('the bell row shows while notified_at > seen_at, and "Got it" clears it', async () => {
    const unseen = () =>
      as(ada, buyer.id, (tx) => tx<{ n: number }[]>`
        SELECT count(*)::int AS n FROM market.want w
         WHERE w.tenant_id = core.current_tenant() AND w.user_id = core.current_user()
           AND w.notified_at IS NOT NULL AND w.notified_at > coalesce(w.seen_at, '-infinity'::timestamptz)`)
    expect((await unseen())[0].n).toBe(1)
    await as(ada, buyer.id, (tx) => tx`UPDATE market.want SET seen_at = ops.now() + interval '1 second' WHERE notified_at IS NOT NULL`)
    expect((await unseen())[0].n).toBe(0)
  })

  it('a request tells the sell follows of its instrument, never the asking organisation', async () => {
    const rule = await makeInstrumentRule(db, { instrument: 'openai_gc', priceMode: 'rfq' })
    await follow(cem, seller.id, 'openai_gc', 'sell') // told
    await follow(ada, buyer.id, 'openai_gc', 'sell') // the asking organisation: never told
    const [rfq] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state)
      VALUES (${buyer.id}, ${rule}, 10, 'USD', now() + interval '2 days', 'open') RETURNING id::text`
    expect(await m.wants.tellFollowers({ kind: 'asked', rfqId: rfq.id, actorUserId: bora })).toBe(1)
    expect(await mails('want.asked', cem)).toBe(1)
    expect(await mails('want.asked', ada)).toBe(0)
  })

  it('an event whose record is gone or not live tells nobody and never throws', async () => {
    expect(await m.wants.tellFollowers({ kind: 'offered', listingId: '00000000-0000-0000-0000-000000000000' })).toBe(0)
    expect(await m.wants.tellFollowers({ kind: 'asked', rfqId: 'not-a-uuid' })).toBe(0)
  })
})
