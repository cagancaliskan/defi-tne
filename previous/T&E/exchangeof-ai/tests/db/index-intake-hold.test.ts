/* 1004 · THE HELD OFFER AND THE INDEX INTAKE HOLD (Round 3 · Stage 4, plan 3a/3b; founder, 9 Oct
   2026: "every paperwork step goes"; "mostly full-autonomous").

   Against a clone of the migrated template:
     · §1  `ops.job_kind` carries `listing_advance`, last;
     · §2  a print of an offer made on an unverified commitment (`market.listing.commitment_check =
           'auto'`, 0402) is held out of the series inputs AT THE PRINT, reason
           `commitment_unverified` — whoever inserts it, app_index included (the definer reads
           what app_index may not); a verified offer, a commitment verified since, and a row
           that is not a print are not held; a row arriving held for the band keeps both codes;
     · §3  `index.release_commitment_holds()` lifts the hold once a person verified the
           commitment (data_quality — the listing's own column is frozen), leaves the band hold
           standing, does nothing before, and is app_index's alone;
     · the `listing_advance` job, end to end (lib/jobs/listing-advance.ts): an offer waiting on
       the provenance review is left exactly where it is, with no refusal row written; once
       compliance clears the review the next run lists it; and the same run releases the index
       hold of a print whose commitment was verified meanwhile. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'index_intake_hold'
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
  job: typeof import('@/lib/jobs/listing-advance')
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
    job: await import('@/lib/jobs/listing-advance'),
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
    unverified: await makeCommitment(db, seller, { verified: false }),
    verified: await makeCommitment(db, seller),
  }
}

type Ref = { held_for_review: boolean; hold_reason: string | null }

/** A print of `listing`, written as the migrator (market.print's owner) unless `as` says otherwise. */
async function print(listing: string | null, over: { held?: boolean; reason?: string | null; isPrint?: boolean; asIndex?: boolean } = {}): Promise<string> {
  const insert = (tx: typeof db.migrator) => tx<{ id: string }[]>`
    INSERT INTO index.market_reference (instrument, region, data_class, basis, unit, rate, currency, effective_from, observed_at,
                                        is_print, listing_id, held_for_review, hold_reason)
    VALUES ('azure_ptu', 'westeurope', 'D2', 'venue_print', 'PTU-month', '60.0000000000', 'USD', ops.now(), ops.now(),
            ${over.isPrint ?? true}, ${listing}, ${over.held ?? false}, ${over.reason ?? null})
    RETURNING id::text AS id`
  const [r] = over.asIndex ? await db.as('app_index', { roleSlug: 'index_admin' }, (tx) => insert(tx)) : await insert(db.migrator)
  return r!.id
}

async function refOf(id: string): Promise<Ref> {
  return (await db.migrator<Ref[]>`SELECT held_for_review, hold_reason FROM index.market_reference WHERE id = ${id}`)[0]!
}

async function verify(commitment: string): Promise<void> {
  const colleague = await makeUser(db)
  await db.migrator`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${colleague}, verified_at = ops.now() WHERE id = ${commitment}`
}

const release = () =>
  db.as('app_index', { roleSlug: 'index_admin' }, (tx) => tx<{ reference_id: string; still_held: boolean }[]>`SELECT reference_id::text AS reference_id, still_held FROM index.release_commitment_holds()`)

async function failure(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
    return 'ok'
  } catch (e) {
    return (e as { code?: string }).code ?? 'error'
  }
}

describe('1004 §1 · the job kind', () => {
  it('ops.job_kind carries listing_advance, appended by 1004, with evidence_assembly (1005) right after it and only later kinds beyond', async () => {
    const [r] = await db.admin<{ labels: string[] }[]>`
      SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
        FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid JOIN pg_namespace n ON n.oid = t.typnamespace
       WHERE n.nspname = 'ops' AND t.typname = 'job_kind'`
    // 1004 appended listing_advance and 1005 evidence_assembly right after it; Round 4 Part 2 and Part 3 · Stage A then
    // appended ten more kinds (1008 prices_digest … 1017 invoice_issue), so the pair is no longer the enum's tail — it is
    // still adjacent and in order, and everything after it is a later migration's kind (the enum is append-only).
    const at = r!.labels.indexOf('listing_advance')
    expect(at, 'listing_advance is a job kind').toBeGreaterThanOrEqual(0)
    expect(r!.labels[at + 1], '1005 appended evidence_assembly right after it').toBe('evidence_assembly')
    expect(r!.labels.slice(at + 2), 'only later kinds follow (1008 onward)').toEqual(expect.arrayContaining(['prices_digest', 'invoice_issue']))
  })
})

describe('1004 §2 · the hold, taken at the print', () => {
  it('an offer on an unverified commitment: held, commitment_unverified', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'listed' })
    expect(await refOf(await print(listing))).toEqual({ held_for_review: true, hold_reason: 'commitment_unverified' })
  })

  it('the same when app_index writes the row — the definer reads what the index may not', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'listed' })
    expect(await refOf(await print(listing, { asIndex: true }))).toEqual({ held_for_review: true, hold_reason: 'commitment_unverified' })
  })

  it('a verified offer, a commitment verified since the offer, and a row that is not a print: not held', async () => {
    const w = await world()
    const verifiedOffer = await makeListing(db, w.seller, w.verified, w.rule, { state: 'listed' })
    expect(await refOf(await print(verifiedOffer))).toEqual({ held_for_review: false, hold_reason: null })

    const autoOffer = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'listed' })
    expect(await failure(() => print(null, { isPrint: false }))).toBe('ok')
    expect(await refOf(await print(autoOffer, { isPrint: false }))).toEqual({ held_for_review: false, hold_reason: null })
    await verify(w.unverified)
    const [c] = await db.migrator<{ commitment_check: string }[]>`SELECT commitment_check FROM market.listing WHERE id = ${autoOffer}`
    expect(c!.commitment_check).toBe('auto') // frozen (0402): the commitment, not the column, says it is checked now
    expect(await refOf(await print(autoOffer))).toEqual({ held_for_review: false, hold_reason: null })
  })

  it('a row arriving held for the band keeps both codes; one held for any other reason keeps its reason', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'listed' })
    expect(await refOf(await print(listing, { held: true, reason: 'outlier_band' }))).toEqual({ held_for_review: true, hold_reason: 'commitment_unverified,outlier_band' })
    expect(await refOf(await print(listing, { held: true, reason: 'looks wrong' }))).toEqual({ held_for_review: true, hold_reason: 'looks wrong' })
  })
})

describe('1004 §3 · the release, once a person verified the commitment', () => {
  it('nothing before the verification; after it the hold is lifted and the band hold stays', async () => {
    const w = await world()
    const listing = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'listed' })
    const plain = await print(listing)
    const both = await print(listing, { held: true, reason: 'outlier_band' })
    const manual = await print(listing, { held: true, reason: 'looks wrong' })

    expect(await release()).toEqual([])
    await verify(w.unverified)
    const touched = await release()
    expect(Object.fromEntries(touched.map((t) => [t.reference_id, t.still_held]))).toEqual({ [plain]: false, [both]: true })
    expect(await refOf(plain)).toEqual({ held_for_review: false, hold_reason: 'released: commitment_verified' })
    expect(await refOf(both)).toEqual({ held_for_review: true, hold_reason: 'outlier_band' })
    expect(await refOf(manual)).toEqual({ held_for_review: true, hold_reason: 'looks wrong' })
    expect(await release()).toEqual([])
  })

  it('app_index alone may run it; definer, pinned search_path, no PUBLIC', async () => {
    expect(await failure(() => db.as('app_staff', { roleSlug: 'desk' }, (tx) => tx`SELECT * FROM index.release_commitment_holds()`))).toBe('42501')
    expect(await failure(() => db.as('app_tenant', { roleSlug: 'owner' }, (tx) => tx`SELECT * FROM index.release_commitment_holds()`))).toBe('42501')
    const fns = await db.admin<{ fn: string; definer: boolean; config: string[]; public_exec: boolean }[]>`
      SELECT p.oid::regprocedure::text AS fn, p.prosecdef AS definer, p.proconfig AS config,
             has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec
        FROM pg_proc p WHERE p.oid IN ('index.release_commitment_holds()'::regprocedure, 'index.hold_unchecked_commitment_print()'::regprocedure)`
    expect(fns).toHaveLength(2)
    for (const f of fns) {
      expect(f.definer, f.fn).toBe(true)
      expect(f.config, f.fn).toContain('search_path=pg_catalog, pg_temp')
      expect(f.public_exec, f.fn).toBe(false)
    }
  })
})

describe('the listing_advance job, end to end', () => {
  async function poll(listing: string) {
    await db.migrator`INSERT INTO market.attestation_poll (listing_id, polled_at, strength, remaining_units, result)
                      VALUES (${listing}, ops.now(), 'strong', '1000.000000', 'ok')`
  }
  async function declare(w: World, listing: string, thirdParty: boolean): Promise<string> {
    const [d] = await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, channel, third_party_acquired, retain_until)
      VALUES (${w.seller}, ${listing}, ${w.user}, 'direct_provider', ${thirdParty}, '2034-09-14') RETURNING id`
    return d!.id
  }
  const stateOf = async (listing: string) => (await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.listing WHERE id = ${listing}`)[0]!.state
  const refusalsOf = async (listing: string) =>
    (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE resource_type = 'listing' AND resource_id = ${listing} AND detail->>'outcome' = 'refused'`)[0]!.n

  it('leaves a waiting offer alone, lists it once compliance clears the review, and releases a verified print', async () => {
    const w = await world()
    const offer = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'consent_precheck' })
    await poll(offer)
    const d = await declare(w, offer, true)
    const printed = await makeListing(db, w.seller, w.unverified, w.rule, { state: 'listed' })
    const ref = await print(printed)

    const first = await m.job.listingAdvance()
    expect(await stateOf(offer)).toBe('consent_precheck')
    expect(first.detail.waiting.provenance_review_pending).toBeGreaterThanOrEqual(1)
    expect(await refusalsOf(offer)).toBe(0)
    expect(first.detail.released).toBe(0)

    await db.migrator`UPDATE compliance.provenance_declaration SET decision = 'cleared', reviewed_at = ops.now() WHERE id = ${d}`
    await verify(w.unverified)
    const second = await m.job.listingAdvance()
    expect(await stateOf(offer)).toBe('listed')
    expect(second.changed).toBeGreaterThanOrEqual(1)
    expect(second.detail.released).toBeGreaterThanOrEqual(1)
    expect(await refOf(ref)).toEqual({ held_for_review: false, hold_reason: 'released: commitment_verified' })

    const [moved] = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.audit_event WHERE action = 'listing.transition.listed' AND resource_type = 'listing' AND resource_id = ${offer}`
    expect(moved!.n).toBe(1)
    const third = await m.job.listingAdvance()
    expect(third.detail.released).toBe(0)
  })
})
