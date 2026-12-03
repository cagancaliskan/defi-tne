/* The provider read path (P5-G#1, blocker; 0016_provider_read_path.sql).

   The provider portal's inbox INNER JOINed market.listing and core.tenant under the
   provider's own app_tenant session. Neither table has a policy that admits a provider, so
   RLS removed every row and every authority saw an empty inbox. The first test below
   reproduces that join and proves it is empty — the defect, pinned — and the rest prove the
   door 0016 opened is exactly as wide as ADR-10 allows:

     provider A reads its own consent request and slice through the views, with the columns
     the portal renders; provider B, the seller, the buyer and a session without a tenant
     read none; the views carry no seller-book column; nobody can write through them; and
     market.listing itself stays closed to the provider. Corpus: 19 §3 A, §5 · 20 §3 ·
     Invariant 14.

   0802 (Wave 0, G4 — 24 Sep 2026) widened the consent-request view by exactly what the consent
   page needs to SHOW the letter and the schedule it asks the authority to sign: each document's
   storage key and recorded sha256, and the listing's constraints. The last block proves the new
   columns are there, still filtered to the provider's own tenant, that core.document itself
   stays closed to the provider, and — end to end through the blob store — that
   `consentDetail` returns the whitelisted letter and schedule when the bytes are intact, never
   the schedule's price or a tenant id, and reports a changed document as changed. */
import { createHash } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser, type TenantRow } from '../helpers/factories'

const db = testDatabase('provider_read_path')

let seller: TenantRow
let buyer: TenantRow
let providerA: TenantRow
let providerB: TenantRow
let listingId: string
let sliceId: string
let requestId: string
let authorityUser: string

beforeAll(async () => {
  seller = await makeTenant(db, { kybTier: 'T2' })
  buyer = await makeTenant(db, { kybTier: 'T1' })
  providerA = await makeTenant(db, { orgType: 'provider' })
  providerB = await makeTenant(db, { orgType: 'provider' })
  const c = await makeCommitment(db, seller.id)
  const r = await makeInstrumentRule(db)
  listingId = await makeListing(db, seller.id, c, r, { state: 'listed' })
  sliceId = await makeSlice(db, listingId, seller.id, buyer.id, { state: 'consent_requested' })
  authorityUser = await makeUser(db)
  const [a] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at, provider_user_id)
    VALUES ('azure_foundry', 'azure_ptu', ${providerA.id}, 'A. Authority', true, ops.now(), ${authorityUser}) RETURNING id
  `
  // Provider B has an authority of its own, with nothing addressed to it.
  await db.migrator`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at)
    VALUES ('openai', 'openai_gc', ${providerB.id}, 'B. Authority', true, ops.now())
  `
  const [cr] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel)
    VALUES (${seller.id}, ${listingId}, ${sliceId}, ${a.id}, 'email') RETURNING id
  `
  requestId = cr.id
})

const count = (tenantId: string | null, relation: string) =>
  db.as('app_tenant', { tenantId }, async (tx) => (await tx.unsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM ${relation}`))[0].n)

describe('the defect: the base tables do not admit a provider', () => {
  it("the inbox's old INNER JOIN over market.listing and core.tenant returns nothing to provider A", async () => {
    const n = await db.as('app_tenant', { tenantId: providerA.id }, async (tx) => {
      const rows = await tx<{ n: number }[]>`
        SELECT count(*)::int AS n
          FROM market.consent_request cr
          JOIN market.slice s ON s.id = cr.slice_id
          JOIN market.listing l ON l.id = cr.listing_id
          JOIN core.tenant bt ON bt.id = s.buyer_tenant_id`
      return rows[0].n
    })
    expect(n).toBe(0)
    // …while the consent request alone is visible (0013 provider_r): the join was the break.
    expect(await count(providerA.id, 'market.consent_request')).toBe(1)
  })

  it('market.listing stays closed to the provider — 0016 added no policy there', async () => {
    expect(await count(providerA.id, 'market.listing')).toBe(0)
  })
})

describe('market.v_provider_consent_request', () => {
  it('provider A reads its own request with everything the inbox and the consent page render', async () => {
    const rows = await db.as('app_tenant', { tenantId: providerA.id }, (tx) =>
      tx<Record<string, unknown>[]>`SELECT * FROM market.v_provider_consent_request`,
    )
    expect(rows).toHaveLength(1)
    const row = rows[0]
    expect(row.consent_request_id).toBe(requestId)
    expect(row.slice_id).toBe(sliceId)
    expect(row.listing_id).toBe(listingId)
    expect(row.instrument).toBe('azure_ptu')
    expect(row.seller_kyb_tier).toBe('T2')
    expect(row.buyer_kyb_tier).toBe('T1')
    expect(row.unit).toBe('PTU-month')
    expect(row.slice_state).toBe('consent_requested')
    expect(row.state).toBe('sent')
    expect(row.authority_user_id).toBe(authorityUser)
    expect(row.authority_active).toBe(true)
    expect(row.authority_verified).toBe(true)
    expect(row.has_letter).toBe(false)
  })

  it('provider B, the seller, the buyer and a session with no tenant read none', async () => {
    expect(await count(providerB.id, 'market.v_provider_consent_request')).toBe(0)
    expect(await count(seller.id, 'market.v_provider_consent_request')).toBe(0)
    expect(await count(buyer.id, 'market.v_provider_consent_request')).toBe(0)
    expect(await count(null, 'market.v_provider_consent_request')).toBe(0)
  })

  it('a customer tenant named as an authority tenant still reads nothing (org_type is checked)', async () => {
    const [a] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently)
      VALUES ('azure_foundry', 'azure_ptu', ${buyer.id}, 'Not A Provider', true) RETURNING id`
    await db.migrator`
      INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel)
      VALUES (${seller.id}, ${listingId}, ${sliceId}, ${a.id}, 'email')`
    try {
      expect(await count(buyer.id, 'market.v_provider_consent_request')).toBe(0)
      // The buyer reads its own slice through party_rw on the base table — never through this view.
      expect(await count(buyer.id, 'market.v_provider_slice')).toBe(0)
    } finally {
      await db.migrator`DELETE FROM market.consent_request WHERE authority_id = ${a.id}`
      await db.migrator`DELETE FROM market.consent_authority WHERE id = ${a.id}`
    }
  })
})

describe('market.v_provider_slice', () => {
  it('provider A reads the slice its request points at; nobody else does', async () => {
    const rows = await db.as('app_tenant', { tenantId: providerA.id }, (tx) =>
      tx<{ slice_id: string; state: string; buyer_kyb_tier: string; unit: string }[]>`SELECT slice_id, state::text, buyer_kyb_tier::text, unit FROM market.v_provider_slice`,
    )
    expect(rows).toEqual([{ slice_id: sliceId, state: 'consent_requested', buyer_kyb_tier: 'T1', unit: 'PTU-month' }])
    expect(await count(providerB.id, 'market.v_provider_slice')).toBe(0)
    expect(await count(seller.id, 'market.v_provider_slice')).toBe(0)
    expect(await count(null, 'market.v_provider_slice')).toBe(0)
  })
})

describe('the door is read-only and narrow', () => {
  const VIEWS = ['market.v_provider_consent_request', 'market.v_provider_slice']

  it('grants SELECT to app_tenant and nothing else to anyone', async () => {
    for (const v of VIEWS) {
      const [p] = await db.admin<{ sel: boolean; ins: boolean; upd: boolean; del: boolean; staff: boolean; idx: boolean; reg: boolean }[]>`
        SELECT has_table_privilege('app_tenant', ${v}, 'SELECT') AS sel,
               has_table_privilege('app_tenant', ${v}, 'INSERT') AS ins,
               has_table_privilege('app_tenant', ${v}, 'UPDATE') AS upd,
               has_table_privilege('app_tenant', ${v}, 'DELETE') AS del,
               has_table_privilege('app_staff', ${v}, 'SELECT') AS staff,
               has_table_privilege('app_index', ${v}, 'SELECT') AS idx,
               has_table_privilege('app_regulator', ${v}, 'SELECT') AS reg`
      expect({ v, ...p }).toEqual({ v, sel: true, ins: false, upd: false, del: false, staff: false, idx: false, reg: false })
    }
  })

  it('refuses a write through either view as the provider', async () => {
    // 55000 (a join view is not updatable) or 42501 (no UPDATE privilege) — either way, no write.
    for (const v of VIEWS) {
      const err = await db
        .as('app_tenant', { tenantId: providerA.id }, (tx) => tx.unsafe(`UPDATE ${v} SET slice_id = slice_id`))
        .then(() => null, (e: { code?: string }) => e)
      expect(['42501', '55000'], v).toContain(err?.code)
    }
  })

  it("a provider UPDATE of the seller's listing touches no row", async () => {
    // 0023 (tenant write perimeter): no tenant holds UPDATE on market.listing.ask any more, so
    // the statement is refused with 42501 before RLS is consulted — a stronger refusal than the
    // zero-row UPDATE this test was written against. Either way the row must be unchanged.
    const [before] = await db.migrator<{ ask: string | null }[]>`SELECT ask::text FROM market.listing WHERE id = ${listingId}`
    const outcome = await db
      .as('app_tenant', { tenantId: providerA.id }, async (tx) => (await tx`UPDATE market.listing SET ask = 1 WHERE id = ${listingId}`).count)
      .then((count) => ({ count, code: null as string | null }), (e: { code?: string }) => ({ count: 0, code: e.code ?? 'unknown' }))
    expect(outcome.code).toBe('42501')
    expect(outcome.count).toBe(0)
    const [after] = await db.migrator<{ ask: string | null }[]>`SELECT ask::text FROM market.listing WHERE id = ${listingId}`
    expect(after.ask).toBe(before.ask)
  })

  it("exposes no column of the seller's book", async () => {
    const cols = await db.migrator<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'market' AND table_name IN ('v_provider_consent_request', 'v_provider_slice')`
    const names = cols.map((c) => c.column_name)
    for (const forbidden of ['tenant_id', 'buyer_tenant_id', 'commitment_id', 'committed_rate', 'ask', 'corridor_floor', 'corridor_ceiling', 'screen_basis', 'exit_cost', 'price_per_unit']) {
      expect(names, forbidden).not.toContain(forbidden)
    }
  })

  it('is a security-barrier view', async () => {
    const rows = await db.migrator<{ relname: string; opts: string[] | null }[]>`
      SELECT c.relname, c.reloptions AS opts FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'market' AND c.relname IN ('v_provider_consent_request', 'v_provider_slice')`
    expect(rows).toHaveLength(2)
    for (const r of rows) expect(r.opts ?? []).toContain('security_barrier=true')
  })
})

describe('0802 — the letter and the schedule reach the provider, and nothing else of the seller does', () => {
  type Mod = {
    client: typeof import('@/lib/db/client')
    adapters: typeof import('@/adapters')
    consents: typeof import('@/lib/queries/provider/consents')
    consent: typeof import('@/lib/actions/transfers/core/consent')
    requests: typeof import('@/lib/queries/provider/requests')
  }
  let m: Mod
  let letterId: string
  let scheduleId: string
  let scheduleSha: string

  const PRICE = '92.0000000000'
  const onClone = (url: string | undefined) => {
    const u = new URL(url as string)
    u.pathname = `/${db.name}`
    return u.toString()
  }
  const hex = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
  const session = () =>
    ({ userId: authorityUser, organizationId: providerA.id, orgType: 'provider', role: 'account_owner', ip: null, kybTier: 'T0' }) as never

  beforeAll(async () => {
    // The application modules read DATABASE_URL on first use: point them at this file's clone
    // before importing them (the same dance tests/db/provider.test.ts does).
    process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
    process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
    m = {
      client: await import('@/lib/db/client'),
      adapters: await import('@/adapters'),
      consents: await import('@/lib/queries/provider/consents'),
      consent: await import('@/lib/actions/transfers/core/consent'),
      requests: await import('@/lib/queries/provider/requests'),
    }
    const { canonicalJson } = await import('@/domain/audit')
    const a = await m.adapters.adapters()

    // The two documents exactly as `sendConsentRequest` records them — under the SELLER's tenant.
    const letter = new TextEncoder().encode(
      canonicalJson({
        slice_id: sliceId, to_authority: 'A. Authority', provider: 'azure_foundry', seller: 'Seller Ltd', buyer: 'Buyer Ltd',
        instrument: 'azure_ptu', units: '100.000000', unit: 'PTU-month', expires_on: '2027-12-31', transfer_by: null,
        per_transaction: true, broker_not_principal: 'T&E is broker and not principal to this transfer.',
      }),
    )
    const schedule = new TextEncoder().encode(
      canonicalJson({ slice_id: sliceId, instrument: 'azure_ptu', units: '100.000000', unit: 'PTU-month', price_per_unit: PRICE, currency: 'USD', seller: seller.id, buyer: buyer.id }),
    )
    const lb = await a.blobs.put('transfers/consent_letter', letter, 'application/json')
    const sb = await a.blobs.put('transfers/slice_schedule', schedule, 'application/json')
    scheduleSha = sb.sha256
    expect(lb.sha256).toBe(hex(letter))
    ;[{ id: letterId }] = await db.migrator<{ id: string }[]>`
      INSERT INTO core.document (tenant_id, kind, storage_key, sha256, mime, byte_size)
      VALUES (${seller.id}, 'consent_letter', ${lb.storageKey}, ${lb.sha256}, 'application/json', ${lb.byteSize}) RETURNING id`
    ;[{ id: scheduleId }] = await db.migrator<{ id: string }[]>`
      INSERT INTO core.document (tenant_id, kind, storage_key, sha256, mime, byte_size)
      VALUES (${seller.id}, 'slice_schedule', ${sb.storageKey}, ${sb.sha256}, 'application/json', ${sb.byteSize}) RETURNING id`
    await db.migrator`UPDATE market.consent_request SET letter_document_id = ${letterId}, slice_schedule_document_id = ${scheduleId} WHERE id = ${requestId}`
    await db.migrator`
      UPDATE market.listing SET constraints = ${db.migrator.json({ model_lock: ['gpt-4o'], region: 'westeurope', data_class: 'D2', workload_restriction: null })}
       WHERE id = ${listingId}`
  }, 60_000)

  afterAll(async () => {
    await m?.client.closeDb()
  })

  it('provider A reads both pointers, both recorded hashes and the constraints through the view', async () => {
    const rows = await db.as('app_tenant', { tenantId: providerA.id }, (tx) =>
      tx<{ has_letter: boolean; has_schedule: boolean; letter_storage_key: string; letter_sha256: string; schedule_storage_key: string; schedule_sha256: string; listing_constraints: unknown }[]>`
        SELECT has_letter, has_schedule, letter_storage_key, letter_sha256, schedule_storage_key, schedule_sha256, listing_constraints
          FROM market.v_provider_consent_request WHERE consent_request_id = ${requestId}`,
    )
    expect(rows).toHaveLength(1)
    const [docs] = await db.migrator<{ id: string; storage_key: string; sha256: string }[]>`SELECT id::text, storage_key, sha256 FROM core.document WHERE id = ${scheduleId}`
    expect(rows[0]).toMatchObject({ has_letter: true, has_schedule: true, schedule_storage_key: docs.storage_key, schedule_sha256: docs.sha256 })
    expect(rows[0].letter_storage_key).toMatch(/^transfers\/consent_letter\//)
    expect(rows[0].letter_sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(rows[0].listing_constraints).toEqual({ model_lock: ['gpt-4o'], region: 'westeurope', data_class: 'D2', workload_restriction: null })
  })

  it('the new columns are still filtered to the provider tenant: B, the seller, the buyer and no tenant read none', async () => {
    for (const t of [providerB.id, seller.id, buyer.id, null]) {
      const n = await db.as('app_tenant', { tenantId: t }, async (tx) =>
        (await tx<{ n: number }[]>`SELECT count(letter_storage_key)::int AS n FROM market.v_provider_consent_request`)[0].n)
      expect(n, String(t)).toBe(0)
    }
  })

  it('core.document itself stays closed to the provider — the view is the only door, and only to these two', async () => {
    const n = await db.as('app_tenant', { tenantId: providerA.id }, async (tx) =>
      (await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM core.document WHERE id IN (${letterId}, ${scheduleId})`)[0].n)
    expect(n).toBe(0)
  })

  it('consentDetail shows the letter and the schedule, never the price or a tenant id, and allows Consent', async () => {
    const cr = await m.consents.consentDetail(session(), requestId)
    expect(cr?.documents.answerable).toBe(true)
    expect(cr?.documents.letter).toMatchObject({ status: 'intact', fields: { seller: 'Seller Ltd', buyer: 'Buyer Ltd', instrument: 'azure_ptu', units: '100.000000', perTransaction: true } })
    expect(cr?.documents.schedule).toMatchObject({ status: 'intact', fields: { instrument: 'azure_ptu', units: '100.000000', unit: 'PTU-month' } })
    expect(cr?.documents.constraints).toEqual({ modelLock: ['gpt-4o'], region: 'westeurope', dataClass: 'D2', workloadRestriction: null })
    const flat = JSON.stringify(cr)
    for (const leaked of [PRICE, seller.id, buyer.id]) expect(flat, leaked).not.toContain(leaked)
  })

  it('a schedule whose bytes no longer match the recorded hash is reported as changed, and Consent is withheld', async () => {
    const tampered = 'f'.repeat(64)
    await db.migrator`UPDATE core.document SET sha256 = ${tampered} WHERE id = ${scheduleId}`
    try {
      const cr = await m.consents.consentDetail(session(), requestId)
      expect(cr?.documents.answerable).toBe(false)
      expect(cr?.documents.schedule).toMatchObject({ status: 'changed', recordedSha256: tampered, currentSha256: scheduleSha, fields: null })
      expect(cr?.documents.letter.status).toBe('intact')
    } finally {
      await db.migrator`UPDATE core.document SET sha256 = ${scheduleSha} WHERE id = ${scheduleId}`
    }
  })

  it('a request without its letter is not answerable', async () => {
    await db.migrator`UPDATE market.consent_request SET letter_document_id = NULL WHERE id = ${requestId}`
    try {
      const cr = await m.consents.consentDetail(session(), requestId)
      expect(cr?.documents.answerable).toBe(false)
      expect(cr?.documents.letter).toMatchObject({ status: 'missing', fields: null })
    } finally {
      await db.migrator`UPDATE market.consent_request SET letter_document_id = ${letterId} WHERE id = ${requestId}`
    }
  })

  /* The same rule where a hidden button cannot be the boundary: `recordProviderResponse`
     refuses a consent whose letter or schedule is absent or changed, BEFORE it writes the
     consent instrument, the request's answer or a collection. */
  const authority = () => ({ userId: authorityUser, role: 'account_owner' as const, tenantId: providerA.id, orgType: 'provider' as const })
  const untouched = async () => {
    const [r] = await db.migrator<{ state: string; instruments: number; slice: string }[]>`
      SELECT cr.state, (SELECT count(*)::int FROM market.consent_instrument ci WHERE ci.slice_id = ${sliceId}) AS instruments,
             (SELECT s.state::text FROM market.slice s WHERE s.id = ${sliceId}) AS slice
        FROM market.consent_request cr WHERE cr.id = ${requestId}`
    expect(r).toEqual({ state: 'sent', instruments: 0, slice: 'consent_requested' })
  }

  it('the action refuses a consent to a request with no letter, and writes nothing', async () => {
    await db.migrator`UPDATE market.consent_request SET letter_document_id = NULL WHERE id = ${requestId}`
    try {
      const out = await m.consent.recordProviderResponse({ sliceId, outcome: 'consented' }, authority())
      expect(out).toMatchObject({ status: 'refused', code: 'consent_request_missing' })
      expect(out.status === 'refused' ? out.detail : '').toMatch(/no letter/)
      await untouched()
    } finally {
      await db.migrator`UPDATE market.consent_request SET letter_document_id = ${letterId} WHERE id = ${requestId}`
    }
  })

  it('the action refuses a consent whose schedule changed after it was sent, and writes nothing', async () => {
    await db.migrator`UPDATE core.document SET sha256 = ${'e'.repeat(64)} WHERE id = ${scheduleId}`
    try {
      const out = await m.consent.recordProviderResponse({ sliceId, outcome: 'consented' }, authority())
      expect(out).toMatchObject({ status: 'refused', code: 'consent_request_missing' })
      expect(out.status === 'refused' ? out.detail : '').toMatch(/schedule changed/)
      await untouched()
    } finally {
      await db.migrator`UPDATE core.document SET sha256 = ${scheduleSha} WHERE id = ${scheduleId}`
    }
  })

  it('with both documents intact the guard lets the consent through (last: this one answers the request)', async () => {
    // The register's own rule (0007): the authority must be verified BEFORE the receipt, and the
    // business clock of this clone may sit before the wall-clock `verified_at` the fixture wrote.
    await db.migrator`UPDATE market.consent_authority SET verified_at = '2026-01-01T00:00:00Z' WHERE provider_user_id = ${authorityUser}`
    const out = await m.consent.recordProviderResponse({ sliceId, outcome: 'consented' }, authority())
    expect(out.status === 'refused' ? out.code : null).not.toBe('consent_request_missing')
    // No buyer payment method in this fixture, so ADR-04's half-way state: consented, funding pending.
    expect(out, JSON.stringify(out)).toMatchObject({ status: 'ok' })
    const [r] = await db.migrator<{ state: string; instruments: number }[]>`
      SELECT cr.state, (SELECT count(*)::int FROM market.consent_instrument ci WHERE ci.slice_id = ${sliceId}) AS instruments
        FROM market.consent_request cr WHERE cr.id = ${requestId}`
    expect(r).toEqual({ state: 'consented', instruments: 1 })
  })

  /* Round 4 · Part 2 (L-PROVIDER follow-up): the Requests list names a consent that stands on the
     provider's standing carve-out (0609) — `carveOutRequestIds` reads market.consent_instrument.basis
     under the provider's OWN app_tenant session. That read rests on 0013 provider_r (instruments
     signed by this provider's authorities) and on 0023 having revoked only the writes. `readOrNull`
     swallows a missing object only, so a 42501 here would throw to the page's error state: these
     two tests are the proof it does not, and that the read is no wider than the provider. */
  const sessionOf = (tenantId: string, userId: string) =>
    ({ userId, organizationId: tenantId, orgType: 'provider', role: 'account_owner', ip: null, kybTier: 'T0' }) as never

  it("carveOutRequestIds: the provider reads its own instrument's basis, and a per-transaction consent is not listed", async () => {
    // The consent above went in per transaction: provider A can read the column, and it says so.
    const seen = await db.as('app_tenant', { tenantId: providerA.id }, (tx) =>
      tx<{ id: string; basis: string }[]>`SELECT consent_request_id::text AS id, basis FROM market.consent_instrument`)
    expect(seen).toEqual([{ id: requestId, basis: 'per_transaction' }])
    expect([...(await m.requests.carveOutRequestIds(session()))]).toEqual([])
  })

  it('carveOutRequestIds: a consent recorded under the carve-out is listed for its provider, and for nobody else', async () => {
    const [au] = await db.migrator<{ id: string }[]>`SELECT id FROM market.consent_authority WHERE provider_user_id = ${authorityUser}`
    // The insert trigger's coverage test is tests/db/transfers-integrity.test.ts '0609 · …'; here only
    // the READ is under test, so the row goes in with triggers off (the CHECKs still hold it to a
    // coherent carve-out row: basis and proposal together, per_transaction false). The listing is
    // indivisible and already holds this file's slice, so the second slice goes in the same way.
    const carved = await db.admin.begin(async (tx) => {
      await tx.unsafe('SET LOCAL session_replication_role = replica')
      const [{ id: slice2 }] = await tx<{ id: string }[]>`
        INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units)
        VALUES (${seller.id}, ${buyer.id}, ${listingId}, 'consented', 100) RETURNING id`
      const [doc] = await tx<{ id: string }[]>`
        INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (${seller.id}, 'consent_instrument', ${`blob/carve-out/${slice2}`}, ${'b'.repeat(64)}) RETURNING id`
      const [cr] = await tx<{ id: string }[]>`
        INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel, state)
        VALUES (${seller.id}, ${listingId}, ${slice2}, ${au.id}, 'email', 'consented') RETURNING id`
      await tx`
        INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id, per_transaction, basis, carve_out_proposal_id)
        VALUES (${seller.id}, ${listingId}, ${slice2}, ${cr.id}, ${au.id}, ${doc.id}, false, 'standing_carve_out', gen_random_uuid())`
      return cr.id
    })
    expect([...(await m.requests.carveOutRequestIds(session()))]).toEqual([carved])
    // Provider B's own session reads none of A's: provider_r is the provider's own authorities only.
    expect([...(await m.requests.carveOutRequestIds(sessionOf(providerB.id, await makeUser(db))))]).toEqual([])
    // A session that is not a provider's is answered without a query.
    expect([...(await m.requests.carveOutRequestIds({ ...(session() as object), orgType: 'customer', organizationId: buyer.id } as never))]).toEqual([])
  })
})
