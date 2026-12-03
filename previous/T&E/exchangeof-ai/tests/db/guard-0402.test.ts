/* 0402 · SELLING WITHOUT THE SECOND PERSON (Round 3 · Stage 4; founder, 9 Oct 2026: "every
   paperwork step goes"; plan 3a/3b).

   Against a clone of the migrated template:
     · `g_attested` asks for a fresh provider poll and nothing else — an unverified commitment with
       no Order Form on file moves intake → attested; without the poll it is `attestation_stale`;
     · `g_listed` holds an offer whose source declaration went to compliance until the review's
       outcome is `cleared` (`provenance_review_pending`) — a declaration needing no review does
       not hold, a `rejected` decision does — and the TypeScript mirror
       (lib/actions/lifecycle/guards.ts `preflight`) answers the same code;
     · `market.listing.commitment_check` is derived at INSERT ('verified' | 'auto' from the
       commitment's data_quality), frozen after (`commitment_check_frozen`), and never writable
       from a seller's session;
     · the index protection that stays: `register.observe_commitment` makes a rate reference only
       from a VERIFIED commitment (`observed_bilateral_unverified` otherwise). */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'guard_0402'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  guards: typeof import('@/lib/actions/lifecycle/guards')
  session: typeof import('@/lib/db/withSession')
}
let m: Mod

async function setClock(iso: string) {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${iso}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    guards: await import('@/lib/actions/lifecycle/guards'),
    session: await import('@/lib/db/withSession'),
  }
  await setClock(EPOCH)
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

beforeEach(async () => {
  await setClock(EPOCH)
})

type World = { seller: string; user: string; rule: string; unverified: string; verified: string }

async function world(): Promise<World> {
  const seller = (await makeTenant(db, { kybTier: 'T2' })).id
  const user = await makeUser(db)
  await addMember(db, seller, user, 'owner')
  return {
    seller,
    user,
    rule: await makeInstrumentRule(db),
    // No Order Form, nobody verified it: what a customer now sells.
    unverified: await makeCommitment(db, seller, { verified: false }),
    verified: await makeCommitment(db, seller),
  }
}

/** The database's first refusal of a statement, as `<code>` (market.refuse's DETAIL), or 'ok'. */
async function attempt(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
    return 'ok'
  } catch (e) {
    const err = e as { code?: string; detail?: string; message?: string }
    const reason = /reason=([a-z0-9_]+)/.exec(err.detail ?? '')?.[1]
    return reason ?? `${err.code ?? '?'} ${(err.message ?? '').split(/[:—]/)[0].trim()}`
  }
}

const move = (listing: string, to: string) => () => db.migrator`UPDATE market.listing SET state = ${to}::market.listing_state WHERE id = ${listing}`
const poll = (listing: string) => db.migrator`INSERT INTO market.attestation_poll (listing_id, polled_at, strength, remaining_units, result)
                                               VALUES (${listing}, ops.now(), 'strong', '1000.000000', 'ok')`
const stateOf = async (listing: string) => (await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.listing WHERE id = ${listing}`)[0].state

async function declare(w: World, listing: string, over: { thirdParty?: boolean; decision?: 'cleared' | 'rejected' } = {}): Promise<string> {
  const [d] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, channel, third_party_acquired, retain_until)
    VALUES (${w.seller}, ${listing}, ${w.user}, 'direct_provider', ${over.thirdParty ?? false}, '2034-09-14') RETURNING id`
  if (over.decision) await decide(d.id, over.decision)
  return d.id
}

async function decide(declaration: string, decision: 'cleared' | 'rejected') {
  await db.migrator`UPDATE compliance.provenance_declaration SET decision = ${decision}, reviewed_at = ops.now() WHERE id = ${declaration}`
}

/** The TypeScript mirror's first failure for `listing → to`, read as the seller. */
async function mirror(w: World, listing: string, to: 'attested' | 'listed'): Promise<string | null> {
  const results = await m.session.withSession({ tenantId: w.seller, userId: w.user, orgType: 'customer', role: 'owner' }, (tx) =>
    m.guards.preflight(tx, 'listing', listing, to, null),
  )
  return m.guards.firstFailure(results)?.code ?? null
}

describe('0402 (a) · g_attested: the fresh poll, and nothing else', () => {
  it('an unverified commitment with no Order Form moves intake → attested once the provider answered', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'intake' })
    expect(await attempt(move(listing, 'attested'))).toBe('attestation_stale')
    expect(await mirror(w, listing, 'attested')).toBe('attestation_stale')
    await poll(listing)
    expect(await mirror(w, listing, 'attested')).toBeNull()
    expect(await attempt(move(listing, 'attested'))).toBe('ok')
    expect(await stateOf(listing)).toBe('attested')
  })

  it('the old clauses are gone from the function itself', async () => {
    const [f] = await db.migrator<{ src: string }[]>`SELECT prosrc AS src FROM pg_proc WHERE oid = 'market.guard_listing(text, market.listing)'::regprocedure`
    expect(f.src).not.toMatch(/commitment_unevidenced|commitment_unverified/)
    expect(f.src).toMatch(/provenance_review_pending/)
  })
})

describe('0402 (b) · g_listed: a declaration under review holds the offer until it is cleared', () => {
  it('routed to review: held, by the database and the mirror alike; cleared: listed', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'consent_precheck' })
    await poll(listing)
    const d = await declare(w, listing, { thirdParty: true })
    expect(await attempt(move(listing, 'listed'))).toBe('provenance_review_pending')
    expect(await mirror(w, listing, 'listed')).toBe('provenance_review_pending')
    await decide(d, 'cleared')
    expect(await mirror(w, listing, 'listed')).toBeNull()
    expect(await attempt(move(listing, 'listed'))).toBe('ok')
    expect(await stateOf(listing)).toBe('listed')
  })

  it('a declaration that needs no review does not hold', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'consent_precheck' })
    await poll(listing)
    await declare(w, listing)
    expect(await mirror(w, listing, 'listed')).toBeNull()
    expect(await attempt(move(listing, 'listed'))).toBe('ok')
  })

  it('a rejected decision holds, whatever routed it', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.verified, w.rule, { state: 'consent_precheck' })
    await poll(listing)
    await declare(w, listing, { decision: 'rejected' })
    expect(await attempt(move(listing, 'listed'))).toBe('provenance_review_pending')
    expect(await mirror(w, listing, 'listed')).toBe('provenance_review_pending')
  })

  it('the hold comes after the screen and before the poll, as the mirror orders it', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'consent_precheck', screenBand: 'red' })
    await declare(w, listing, { thirdParty: true })
    expect(await attempt(move(listing, 'listed'))).toBe('stolen_inventory_red')
    await db.migrator`UPDATE market.listing SET screen_band = 'green' WHERE id = ${listing}`
    // No poll yet: the review is said first.
    expect(await attempt(move(listing, 'listed'))).toBe('provenance_review_pending')
  })
})

describe('0402 §2–§3 · market.listing.commitment_check — the contract with the index', () => {
  it('derived at insert: an unverified commitment is auto, a verified one verified', async () => {
    const w = await world()
    const auto = await makeListing(db, w.seller, w.unverified, w.rule)
    const verified = await makeListing(db, w.seller, w.verified, w.rule)
    const rows = await db.migrator<{ id: string; commitment_check: string }[]>`SELECT id::text, commitment_check FROM market.listing WHERE id IN (${auto}, ${verified})`
    expect(Object.fromEntries(rows.map((r) => [r.id, r.commitment_check]))).toEqual({ [auto]: 'auto', [verified]: 'verified' })
  })

  it('an explicit value at insert is not believed: the commitment decides', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule)
    const [copy] = await db.migrator<{ commitment_check: string }[]>`
      INSERT INTO market.listing (tenant_id, commitment_id, instrument_rule_id, state, units, units_available, unit, divisible,
                                  price_mode_at_listing, economic_structure, committed_rate, committed_rate_currency, expires_on,
                                  seller_kyb_tier, settlement_currency, jurisdiction_pair, book, commitment_check)
      SELECT tenant_id, commitment_id, instrument_rule_id, 'intake', units, units_available, unit, divisible,
             price_mode_at_listing, economic_structure, committed_rate, committed_rate_currency, expires_on,
             seller_kyb_tier, settlement_currency, jurisdiction_pair, book, 'verified'
        FROM market.listing WHERE id = ${listing}
      RETURNING commitment_check`
    expect(copy.commitment_check).toBe('auto')
  })

  it('frozen after the insert — even when the commitment is verified later', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule)
    expect(await attempt(() => db.migrator`UPDATE market.listing SET commitment_check = 'verified' WHERE id = ${listing}`)).toBe('commitment_check_frozen')
    const [r] = await db.migrator<{ commitment_check: string }[]>`SELECT commitment_check FROM market.listing WHERE id = ${listing}`
    expect(r.commitment_check).toBe('auto')
  })

  it('a seller session can neither write it nor choose it', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule)
    const failure = await attempt(() =>
      db.as('app_tenant', { tenantId: w.seller, userId: w.user, roleSlug: 'owner' }, (tx) => tx`UPDATE market.listing SET commitment_check = 'verified' WHERE id = ${listing}`),
    )
    expect(failure).toMatch(/^42501/)
    const [g] = await db.migrator<{ ins: boolean; upd: boolean }[]>`
      SELECT has_column_privilege('app_tenant', 'market.listing', 'commitment_check', 'INSERT') AS ins,
             has_column_privilege('app_tenant', 'market.listing', 'commitment_check', 'UPDATE') AS upd`
    expect(g).toEqual({ ins: false, upd: false })
  })

  it('only two values exist', async () => {
    const [c] = await db.migrator<{ def: string }[]>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'listing_commitment_check_values'`
    expect(c.def).toMatch(/'verified'/)
    expect(c.def).toMatch(/'auto'/)
  })
})

describe('the index protection that stays: only a verified commitment is a rate reference', () => {
  it('observe_commitment refuses an unverified commitment and observes a verified one', async () => {
    const w = await world()
    expect(
      await attempt(() => db.migrator`SELECT register.observe_commitment(c) FROM register.commitment c WHERE c.id = ${w.unverified}`),
    ).toMatch(/observed_bilateral_unverified/)
    const [r] = await db.migrator<{ ref: string | null }[]>`SELECT register.observe_commitment(c)::text AS ref FROM register.commitment c WHERE c.id = ${w.verified}`
    expect(r.ref).toMatch(/^[0-9a-f-]{36}$/)
  })
})
