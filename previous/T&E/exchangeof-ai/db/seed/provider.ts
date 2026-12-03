/* The Provider portal seed. P5G-provider.md build item 6.

   SEED = PRODUCT PATH: every consent/execution exhibit below is driven through P5-E's real
   operations (`lib/actions/transfers/core/{match,consent}`, imported dynamically the same
   way `db/seed/transfers.ts` does), with the business clock moved and restored to the epoch
   afterward — never a hand-written `state` column.

   THE DEMO SET (round 3, plan Part 4b; Stage 3). One exhibit, the Azure inbox item:
     northwind-pending   azure_ptu · Northwind → Anadolu Enerji, consent requested the day
                                     before the epoch — the Azure consent authority's inbox
                                     holds it, unanswered (19 §5)
     + a signed standing carve-out for azure_ptu's intra_group class [EST] (19 §3 Phase B)
   The Nebius and GCP exhibits, the anthropic/nebius checks of db/seed/transfers.ts's refused
   and failed exhibits, and the five buyer reservations that filled the provider briefing's
   curve went with the organisations the demo set dropped: the briefing says "not enough data"
   below five tenants, by design (plan Part 4a).

   Idempotent and resumable, same convention as db/seed/transfers.ts: a listing that already
   carries a slice is skipped unless it was left at `matched` by an interrupted run. */
import type { SeedContext } from './index'
import { id } from './ids'
import { fromEpoch, dateFromEpoch } from './scenario'

export const SEED_NAME = 'provider'

type Rule = 'azure_ptu'

interface Exhibit {
  key: string
  /** The commitment's name on its owner's Commitments page. */
  label: string
  seller: string
  buyer: string
  rule: Rule
  startDay: number
  price: string
  until: 'matched' | 'consent_requested' | 'consented'
  /** Only for `consent_requested`/`consented`: how many days before the epoch the request
   *  was sent (so `daysSinceSent`/"funds collected N days ago" match the brief's wording). */
  sentDaysBeforeEpoch?: number
}

const RULE: Record<Rule, { provider: string; unit: string; committedRate: string; floor: string; ceiling: string; authority: string; providerOrg: string }> = {
  azure_ptu: { provider: 'azure_foundry', unit: 'PTU-month', committedRate: '138.0000000000', floor: '25.0000000000', ceiling: '130.0000000000', authority: 'azure', providerOrg: 'provider-azure' },
}

/* The inbox item: matched two days before the epoch, the request sent the day before, nothing
   answered yet. The buyer is the demo's buyer, Anadolu Enerji. */
const EXHIBITS: Exhibit[] = [
  { key: 'northwind-pending', label: 'Azure OpenAI PTU reservation — second order', seller: 'northwind', buyer: 'anadolu-enerji', rule: 'azure_ptu', startDay: -2, price: '118.0000000000', until: 'consent_requested', sentDaysBeforeEpoch: 1 },
]

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx

  const { loadClockOverride } = await import('@/lib/db/client')
  const match = await import('@/lib/actions/transfers/core/match')
  const consent = await import('@/lib/actions/transfers/core/consent')

  const setClock = async (at: Date) => {
    await sql.begin(async (tx) => {
      await tx`SELECT set_config('app.env', 'dev', true)`
      await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${at}, now())
               ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
    })
    await loadClockOverride()
  }

  const user = (key: string) => id(`user:${key}`)
  const tenant = (slug: string) => id(`tenant:${slug}`)
  const staffOrg = tenant('te-staff')
  const desk = { userId: user('staff-desk'), role: 'desk' as const, tenantId: staffOrg, orgType: 'te_staff' as const }
  const k = (s: string) => `seed:provider:${s}`

  // ── fill any provider_user_id gap on the named consent authorities (P1/P2 create the
  //    users; this only links a still-unlinked authority row to an account_owner already
  //    seated at that provider org, the same lookup db/seed/tenants.ts's own comment
  //    anticipates: "provider_user_id stays NULL until P2 seeds users") ──────────────────
  const gaps = await sql<{ id: string; provider_tenant_id: string | null; key: string }[]>`
    SELECT a.id, a.provider_tenant_id::text, a.provider::text AS key FROM market.consent_authority a WHERE a.provider_user_id IS NULL`
  let linked = 0
  for (const g of gaps) {
    if (!g.provider_tenant_id) continue
    const owner = (await sql<{ user_id: string }[]>`
      SELECT user_id FROM auth.member WHERE organization_id = ${g.provider_tenant_id}::uuid ORDER BY (role = 'account_owner') DESC LIMIT 1`)[0]
    if (!owner) continue
    await sql`UPDATE market.consent_authority SET provider_user_id = ${owner.user_id}::uuid WHERE id = ${g.id}::uuid`
    linked++
  }

  // ── buyer prerequisites the exhibits below need, defensively (idempotent — most already
  //    exist from db/seed/transfers.ts; only added when this file's own buyer/provider
  //    pairing is one that package did not already cover) ──────────────────────────────
  const buyerAccounts = new Map<string, Set<string>>()
  for (const e of EXHIBITS) {
    const set = buyerAccounts.get(e.buyer) ?? new Set<string>()
    set.add(RULE[e.rule].provider)
    buyerAccounts.set(e.buyer, set)
  }
  for (const [buyer, providers] of buyerAccounts) {
    for (const provider of providers) {
      // Only when the buyer has no live account with that provider yet (its own source from
      // db/seed/register.ts is the one it names).
      const short = provider === 'azure_foundry' ? 'azure' : provider
      await sql`
        INSERT INTO register.provider_account (id, tenant_id, provider, external_account_id, display_name, adapter, ingest_enabled, created_at)
        SELECT ${id(`provider_account:${buyer}:${short}`)}, ${tenant(buyer)}, ${provider}::register.provider_kind,
               ${`${buyer}-${short}-tenant`}, ${`${short} — buyer tenant`}, 'manual_csv', false, ${fromEpoch(-120)}
         WHERE NOT EXISTS (SELECT 1 FROM register.provider_account p
                            WHERE p.tenant_id = ${tenant(buyer)} AND p.provider = ${provider}::register.provider_kind AND p.revoked_at IS NULL)
        ON CONFLICT DO NOTHING
      `
    }
    await sql`
      INSERT INTO core.acknowledgement (id, tenant_id, kind, version, signed_by, signed_at)
      SELECT ${id(`ack:${buyer}:provider`)}, ${tenant(buyer)}, 'mirror_intermediation_ban', 'v1', m.user_id, ${fromEpoch(-150)}
        FROM auth.member m WHERE m.organization_id = ${tenant(buyer)} ORDER BY (m.role = 'buyer_officer') DESC, (m.role = 'owner') DESC LIMIT 1
      ON CONFLICT DO NOTHING
    `
    await sql`
      INSERT INTO market.buyer_payment_method (id, tenant_id, processor_ref, brand, last4, verified_at, active, added_at)
      SELECT ${id(`buyer_payment_method:provider:${buyer}`)}, ${tenant(buyer)}, ${`pm_${buyer}_provider`}, 'visa', '4242', ${fromEpoch(-100)}, true, ${fromEpoch(-100)}
       WHERE NOT EXISTS (SELECT 1 FROM market.buyer_payment_method p WHERE p.tenant_id = ${tenant(buyer)} AND p.active AND p.verified_at IS NOT NULL)
      ON CONFLICT DO NOTHING
    `
  }
  for (const seller of new Set(EXHIBITS.map((e) => e.seller))) {
    await sql`
      INSERT INTO compliance.trusted_payout_account (id, tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at, active)
      SELECT ${id(`payout:provider:${seller}`)}, t.id, ${`acct_${seller}_provider`}, t.display_name, t.jurisdiction, ${fromEpoch(-190)}, ${fromEpoch(-189)}, true
        FROM core.tenant t
       WHERE t.id = ${tenant(seller)}
         AND NOT EXISTS (SELECT 1 FROM compliance.trusted_payout_account p WHERE p.tenant_id = t.id AND p.active)
      ON CONFLICT DO NOTHING
    `
  }

  let made = 0
  let skipped = 0
  try {
    for (const e of EXHIBITS) {
      const listingId = id(`listing:provider:${e.key}`)
      const existing = (await sql<{ id: string; state: string }[]>`
        SELECT id, state::text AS state FROM market.slice WHERE listing_id = ${listingId} ORDER BY matched_at LIMIT 1`)[0]
      const resume = existing?.state === 'matched' && e.until !== 'matched'
      if (existing && !resume) {
        skipped++
        continue
      }
      const r = RULE[e.rule]
      const commitmentId = id(`commitment:${e.seller}:provider-${e.key}`)
      const docId = id(`document:${e.seller}:provider-${e.key}`)
      const sellerSigner = (await sql<{ user_id: string }[]>`
        SELECT user_id FROM auth.member WHERE organization_id = ${tenant(e.seller)} ORDER BY (role = 'signing_officer') DESC, (role = 'owner') DESC LIMIT 1`)[0]

      await setClock(fromEpoch(e.startDay - 1))
      await sql`
        INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
        VALUES (${docId}, ${tenant(e.seller)}, 'commitment_order_form', ${`seed/${e.seller}/provider-${e.key}.pdf`},
                ${'c'.repeat(64)}, 20480, 'application/pdf', ${sellerSigner?.user_id ?? null}, ${fromEpoch(-300)})
        ON CONFLICT (id) DO NOTHING
      `
      await sql`
        INSERT INTO register.commitment (id, tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, rollover,
                                         source_document_id, committed_rate, committed_rate_unit, committed_rate_currency,
                                         data_quality, verified_by, verified_at)
        VALUES (${commitmentId}, ${tenant(e.seller)}, ${r.provider}::register.provider_kind, 'reserved_throughput',
                ${e.label}, '460000.000000', 'USD',
                ${dateFromEpoch(-240)}, ${dateFromEpoch(200)}, 'forfeit', ${docId},
                ${r.committedRate}, ${r.unit}, 'USD',
                'verified', ${sellerSigner?.user_id ?? null}, ${fromEpoch(-230)})
        ON CONFLICT (id) DO NOTHING
      `
      await sql`
        INSERT INTO market.listing (id, tenant_id, commitment_id, instrument_rule_id, state, units, units_available, unit,
                                    divisible, price_mode_at_listing, constraints, economic_structure, committed_rate,
                                    committed_rate_currency, expires_on, transfer_by, seller_kyb_tier, settlement_currency,
                                    jurisdiction_pair, book, corridor_ceiling, corridor_floor, corridor_status,
                                    corridor_reference_basis, corridor_computed_at, screen_band, screen_comparator_kind,
                                    screened_at, intake_at, attested_at, kyb_cleared_at, consent_precheck_at, listed_at)
        VALUES (${listingId}, ${tenant(e.seller)}, ${commitmentId}, ${id(`instrument_rule:${e.rule}`)}, 'listed',
                100.000000, 100.000000, ${r.unit}, false, 'desk', '{}'::jsonb, 'prepaid',
                ${r.committedRate}, 'USD', ${dateFromEpoch(200)}, ${dateFromEpoch(150)}, 'T2', 'USD',
                'US-GB', 'usd_cross_border', ${r.ceiling}, ${r.floor}, 'open',
                -- corridor_reference_basis is NULL, not 'list_rate_equivalent'.
                -- It held the bare comparator KIND — the literal on the same line that
                -- correctly fills screen_comparator_kind, copied one column too far left.
                -- The column stores a CorridorBasis object (lib/actions/market-seller/rules.ts)
                -- and four pages parsed it, so twenty seeded rows threw during the server
                -- render. NULL rather than a fabricated basis: this fixture asserts a ceiling
                -- and a floor directly and never computed a corridor from a reference, so
                -- claiming one would invent the provenance (CLAUDE.md rule 2). Every reader
                -- already handles null: the type has always been CorridorBasis-or-null.
                NULL, ${fromEpoch(e.startDay - 3)}, 'green', 'list_rate_equivalent',
                ${fromEpoch(e.startDay - 3)}, ${fromEpoch(e.startDay - 6)}, ${fromEpoch(e.startDay - 5)},
                ${fromEpoch(e.startDay - 4)}, ${fromEpoch(e.startDay - 3)}, ${fromEpoch(e.startDay - 2)})
        ON CONFLICT (id) DO NOTHING
      `
      const a = await (await import('@/adapters')).adapters()
      await a.attestation.arm({ commitmentRef: commitmentId, instrument: e.rule, remaining: '100.000000', remainingUnit: r.unit })

      const say = (step: string, s: { status: string }) => {
        if (s.status !== 'ok') throw new Error(`provider seed: ${e.key} ${step} → ${JSON.stringify(s)}`)
      }

      await setClock(fromEpoch(e.startDay))
      let sliceId: string
      if (resume && existing) {
        sliceId = existing.id
      } else {
        const matched = await match.createMatch(
          { listingId, buyerTenantId: tenant(e.buyer), pricePerUnit: e.price, priceMode: 'desk' },
          { ...desk, idempotencyKey: k(`${e.key}:match`) },
        )
        say('match', matched)
        sliceId = (matched as { data: { sliceId: string } }).data.sliceId
      }
      if (e.until === 'matched') {
        made++
        continue
      }

      const authorityId = id(`consent_authority:${r.authority}`)
      const authorityActor = {
        userId: user(`${r.providerOrg}-authority`),
        role: 'account_owner' as const,
        tenantId: tenant(r.providerOrg),
        orgType: 'provider' as const,
      }
      const requestAt = e.sentDaysBeforeEpoch !== undefined ? fromEpoch(-e.sentDaysBeforeEpoch) : fromEpoch(e.startDay, 2)
      await setClock(requestAt)
      say('consent request', await consent.sendConsentRequest({ sliceId, authorityId }, { ...desk, idempotencyKey: k(`${e.key}:request`) }))
      if (e.until === 'consent_requested') {
        made++
        continue
      }

      // "funds collected N days ago" — consent, and the funding it triggers, one day after
      // the request went out.
      await setClock(fromEpoch(-(e.sentDaysBeforeEpoch ?? 1) + 1))
      say('consent', await consent.recordProviderResponse({ sliceId, outcome: 'consented' }, { ...authorityActor, idempotencyKey: k(`${e.key}:consent`) }))
      made++
    }

    // ── a signed standing carve-out for azure_ptu's intra_group class (19 §3 Phase B) ──
    await setClock(fromEpoch(-10))
    const azureTenant = tenant('provider-azure')
    const azureOwner = (await sql<{ user_id: string }[]>`
      SELECT user_id FROM auth.member WHERE organization_id = ${azureTenant}::uuid ORDER BY (role = 'account_owner') DESC LIMIT 1`)[0]
    const carveDoc = id('document:provider-azure:carve-out-intra-group')
    await sql`
      INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
      VALUES (${carveDoc}, ${azureTenant}, 'carve_out_signature', 'seed/provider-azure/carve-out-intra-group.pdf',
              ${'d'.repeat(64)}, 4096, 'application/pdf', ${azureOwner?.user_id ?? null}, ${fromEpoch(-10)})
      ON CONFLICT (id) DO NOTHING
    `
    await sql`
      INSERT INTO market.carve_out_proposal (id, provider, instrument, class, cap_per_quarter, cap_currency,
                                             evidence_pack_as_consent_record, proposed_by_tenant_id, proposed_by_user_id,
                                             proposed_at, signed_by_user_id, signed_at, signed_document_id, note)
      VALUES (${id('carve_out_proposal:provider-azure:intra_group')}, 'azure_foundry', 'azure_ptu', 'intra_group',
              '500000.000000', 'USD', true, ${azureTenant}, ${azureOwner?.user_id ?? null},
              ${fromEpoch(-12)}, ${azureOwner?.user_id ?? null}, ${fromEpoch(-10)}, ${carveDoc},
              'seed exhibit [EST] — 19 §3 Phase B; applying to instrument_rule.consent_status is the desk''s own action')
      ON CONFLICT (id) DO NOTHING
    `

    log(`  provider: ${made} slice exhibit driven, ${skipped} already present; ${linked} consent-authority user links filled; 1 signed carve-out`)
  } finally {
    await setClock(ctx.epoch)
  }
}
