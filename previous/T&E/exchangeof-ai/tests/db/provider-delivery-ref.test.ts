/* The provider's delivery reference (debt register #88, Round 4 · Part 2; 0804_provider_delivery_ref.sql).

   "Record delivery" on the provider request sheet asks the engineer for the reference the
   provider's own system holds for the BUYER's account. The buyer named it when it connected that
   account (`register.provider_account.external_account_id`), a row of the buyer's tenant that no
   provider session may read. 0804 opens exactly one value of it, through a security-barrier view:

     · provider A reads the buyer's reference for the one slice it is delivering — its own
       authority's request consented, the slice consented — and for no other slice: not one
       still waiting for consent, not one already delivered;
     · the reference is the buyer's LIVE account WITH THIS PROVIDER: a revoked account and an
       account at another provider are never it; a buyer with two live accounts at the provider,
       or none, gives no row (a guess would provision into the wrong account);
     · provider B, the seller, the buyer and a session with no tenant read nothing; staff, index
       and regulator roles cannot select it at all; nobody writes through it; the base table stays
       closed to the provider; the view carries two columns and nothing else;
     · end to end, `deliveryRefOf` (lib/queries/provider/requests.ts) — the read the request sheet
       makes — returns that value to provider A's session and null to everything else.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as tests/db/provider.test.ts does. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'provider_delivery_ref'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const VIEW = 'market.v_provider_delivery_ref'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  requests: typeof import('@/lib/queries/provider/requests')
}
let m: Mod

let seller: TenantRow
let buyer: TenantRow
let buyerTwo: TenantRow
let buyerNone: TenantRow
let providerA: TenantRow
let providerB: TenantRow
let engineerA: string
let engineerB: string

/** The slices: the one A delivers, and every slice the view must stay quiet about. */
const S = { deliver: '', waiting: '', delivered: '', twoAccounts: '', noAccount: '', otherProvider: '' }
const REF = 'buyer-azure-tenant'

async function account(tenantId: string, provider: string, ref: string, revoked = false): Promise<void> {
  await db.migrator`
    INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter, ingest_enabled, revoked_at)
    VALUES (${tenantId}, ${provider}::register.provider_kind, ${ref}, ${`${provider} — ${ref}`}, 'manual_csv', false,
            CASE WHEN ${revoked} THEN ops.now() END)`
}

async function request(listingId: string, sliceId: string, authorityId: string, state: string): Promise<void> {
  await db.migrator`
    INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel, state, responded_at)
    VALUES (${seller.id}, ${listingId}, ${sliceId}, ${authorityId}, 'email', ${state}, CASE WHEN ${state} = 'sent' THEN NULL ELSE ops.now() END)`
}

beforeAll(async () => {
  seller = await makeTenant(db, { kybTier: 'T2' })
  buyer = await makeTenant(db, { kybTier: 'T1' })
  buyerTwo = await makeTenant(db, { kybTier: 'T1' })
  buyerNone = await makeTenant(db, { kybTier: 'T1' })
  providerA = await makeTenant(db, { orgType: 'provider' })
  providerB = await makeTenant(db, { orgType: 'provider' })
  engineerA = await makeUser(db)
  engineerB = await makeUser(db)

  const [a] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at)
    VALUES ('azure_foundry', 'azure_ptu', ${providerA.id}, 'A. Authority', true, ops.now()) RETURNING id`
  const [b] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at)
    VALUES ('openai', 'openai_gc', ${providerB.id}, 'B. Authority', true, ops.now()) RETURNING id`

  // The buyer's accounts: one live at Azure (the answer), one revoked at Azure, one live at OpenAI.
  await account(buyer.id, 'azure_foundry', REF)
  await account(buyer.id, 'azure_foundry', 'buyer-azure-old', true)
  await account(buyer.id, 'openai', 'buyer-openai-org')
  // Two live Azure accounts: the buyer has not said which one; and a buyer with none.
  await account(buyerTwo.id, 'azure_foundry', 'two-azure-first')
  await account(buyerTwo.id, 'azure_foundry', 'two-azure-second')

  // One indivisible listing per slice (ADR-01: such a listing carries exactly one slice).
  const rule = await makeInstrumentRule(db)
  const slice = async (buyerId: string, state: string, authorityId: string, requestState: string): Promise<string> => {
    const listing = await makeListing(db, seller.id, await makeCommitment(db, seller.id), rule, { state: 'listed', units: '10.000000' })
    const id = await makeSlice(db, listing, seller.id, buyerId, { state, units: '10.000000' })
    await request(listing, id, authorityId, requestState)
    return id
  }

  S.deliver = await slice(buyer.id, 'consented', a.id, 'consented')
  S.waiting = await slice(buyer.id, 'consent_requested', a.id, 'sent')
  S.delivered = await slice(buyer.id, 'executed', a.id, 'consented')
  S.twoAccounts = await slice(buyerTwo.id, 'consented', a.id, 'consented')
  S.noAccount = await slice(buyerNone.id, 'consented', a.id, 'consented')
  // A slice consented through provider B's authority: B is delivering it, not A — and the buyer
  // holds an OpenAI account, which is what B (and only B) may read.
  S.otherProvider = await slice(buyer.id, 'consented', b.id, 'consented')

  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    requests: await import('@/lib/queries/provider/requests'),
  }
})

afterAll(async () => {
  await m?.client.closeDb()
})

const readAs = (tenantId: string | null) =>
  db.as('app_tenant', { tenantId }, (tx) => tx.unsafe<{ slice_id: string; buyer_provider_tenant_ref: string }[]>(`SELECT slice_id::text, buyer_provider_tenant_ref FROM ${VIEW} ORDER BY slice_id`))

describe('0804 · the provider reads the buyer reference of the delivery it records, and nothing else', () => {
  it('provider A reads exactly one row: the slice it is delivering, with the buyer\'s one live Azure account', async () => {
    expect(await readAs(providerA.id)).toEqual([{ slice_id: S.deliver, buyer_provider_tenant_ref: REF }])
  })

  it('provider B reads only the slice it delivers, with the buyer\'s OpenAI account — never the Azure one', async () => {
    expect(await readAs(providerB.id)).toEqual([{ slice_id: S.otherProvider, buyer_provider_tenant_ref: 'buyer-openai-org' }])
  })

  it('the seller, the buyer and a session with no tenant read nothing', async () => {
    for (const t of [seller.id, buyer.id, buyerTwo.id, null]) expect(await readAs(t), String(t)).toEqual([])
  })

  it('stays quiet before consent, after delivery, for two live accounts and for none', async () => {
    const seen = (await readAs(providerA.id)).map((r) => r.slice_id)
    for (const quiet of [S.waiting, S.delivered, S.twoAccounts, S.noAccount]) expect(seen).not.toContain(quiet)
  })

  it('carries two columns and nothing of the account, the buyer or the listing', async () => {
    const cols = await db.admin<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_schema = 'market' AND table_name = 'v_provider_delivery_ref' ORDER BY ordinal_position`
    expect(cols.map((c) => c.column_name)).toEqual(['slice_id', 'buyer_provider_tenant_ref'])
  })

  it('is a security barrier owned by the migrator, filtered on the session tenant', async () => {
    const [v] = await db.admin<{ owner: string; options: string[] | null; def: string }[]>`
      SELECT pg_get_userbyid(c.relowner) AS owner, c.reloptions AS options, pg_get_viewdef(c.oid) AS def
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'market' AND c.relname = 'v_provider_delivery_ref' AND c.relkind = 'v'`
    expect(v.owner).toBe('app_migrator')
    expect(v.options).toContain('security_barrier=true')
    expect(v.def).toContain('current_tenant()')
  })

  it('staff, index and regulator roles cannot select it (42501)', async () => {
    for (const role of ['app_staff', 'app_index', 'app_regulator'] as const) {
      await expect(db.as(role, { userId: engineerB }, (tx) => tx.unsafe(`SELECT 1 FROM ${VIEW}`)), role).rejects.toMatchObject({ code: '42501' })
    }
  })

  it('nobody writes through it, and the base table stays closed to the provider', async () => {
    for (const sql of [
      `INSERT INTO ${VIEW} (slice_id, buyer_provider_tenant_ref) VALUES ('${S.deliver}', 'x')`,
      `UPDATE ${VIEW} SET buyer_provider_tenant_ref = 'x'`,
      `DELETE FROM ${VIEW}`,
    ]) {
      // A grouped view is not updatable (55000) before any privilege is asked; either way, refused.
      const code = await db.as('app_tenant', { tenantId: providerA.id }, (tx) => tx.unsafe(sql)).then(() => 'written', (e: { code?: string }) => e.code)
      expect(['42501', '55000'], sql).toContain(code)
    }
    const [p] = await db.admin<{ ins: boolean; upd: boolean; del: boolean; sel: boolean }[]>`
      SELECT has_table_privilege('app_tenant', ${VIEW}, 'INSERT') AS ins, has_table_privilege('app_tenant', ${VIEW}, 'UPDATE') AS upd,
             has_table_privilege('app_tenant', ${VIEW}, 'DELETE') AS del, has_table_privilege('app_tenant', ${VIEW}, 'SELECT') AS sel`
    expect(p).toEqual({ ins: false, upd: false, del: false, sel: true })
    const [n] = await db.as('app_tenant', { tenantId: providerA.id }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.provider_account`)
    expect(n.n).toBe(0)
  })
})

describe('deliveryRefOf — the read the request sheet makes', () => {
  const session = (tenantId: string, userId: string, orgType: 'provider' | 'customer' = 'provider') =>
    ({ userId, organizationId: tenantId, orgType, role: orgType === 'provider' ? 'provider_engineer' : 'owner', ip: null, kybTier: 'T0' }) as never

  it("returns the buyer's reference to provider A for the slice it delivers", async () => {
    expect(await m.requests.deliveryRefOf(session(providerA.id, engineerA), S.deliver)).toBe(REF)
  })

  it('returns null for every slice the view is quiet about, to provider B, to a customer and for a malformed id', async () => {
    for (const quiet of [S.waiting, S.delivered, S.twoAccounts, S.noAccount, S.otherProvider]) {
      expect(await m.requests.deliveryRefOf(session(providerA.id, engineerA), quiet), quiet).toBeNull()
    }
    expect(await m.requests.deliveryRefOf(session(providerB.id, engineerB), S.deliver)).toBeNull()
    expect(await m.requests.deliveryRefOf(session(buyer.id, engineerA, 'customer'), S.deliver)).toBeNull()
    expect(await m.requests.deliveryRefOf(session(providerA.id, engineerA), 'not-a-uuid')).toBeNull()
  })
})
