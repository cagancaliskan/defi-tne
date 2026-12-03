/* The Transfers seed: a slice in every state the lifecycle has, and every exit.

   SEED = PRODUCT PATH. Nothing below writes a `state`, a settlement, a ledger line or a fee
   row by hand: each exhibit is driven through the same operations the pages call
   (`createMatch → sendConsentRequest → recordProviderResponse → recordExecution → settle →
   signSettledPrice → completeEvidencePack → enterPrint`, and the exits), with the business
   clock moved the way `pnpm clock advance` moves it. What IS hand-entered is what a human
   enters before the lifecycle starts: the commitment, the listing already `listed` (the
   seller's wizard is P5-C's), and the attestation the provider's surface would return.

   Every figure is a FIXTURE value [EST] sized for the demo — never a corpus number. Every
   instant is relative to CLOCK_EPOCH, and the clock is put back to the epoch at the end.

   Exhibits (ids are uuid v5 names — other packages can name these rows):
     listing:transfers:<key> · commitment:<seller>:transfers-<key>
       try-match   azure_ptu · Anadolu Enerji → Bosphorus, TR↔TR, TRY book, matched
     + one clean `ops.reconciliation_run`.

   THE DEMO SET (round 3, plan Part 4b; Stage 3) keeps `try-match` — the TRY path needs two
   Turkish parties, and both are in the demo. The other fourteen exhibits (four vertex_gsu
   prints, the evidence pack waiting at /index/intake, the first-payout hold, consented,
   requested, funding-pending, withdrawn, intra-group, expired, refused, failed) and the Sev-2
   reconciliation break all named organisations the demo set dropped; a demo drives a transfer
   end to end live (plan stop 2).

   THE GATE'S EXHIBITS (SEED_SCENARIO=gate only; the e2e database, never the founder's demo).
   The perimeter files read rows the demo set dropped (Invariants 2, 7, 10 and 22). Under `gate`
   two come back, mapped onto the surviving organisations:
       intra-group  azure_ptu · Anadolu Enerji → the personal account (Nilay Aksoy), TR↔TR,
                    settled: paid out, the seller fee invoiced in TRY with its USD reference
                    (the buyer fee is zero on a posted trade), and
                    never a print — her card pays from the account Anadolu Enerji is paid into,
                    so the match records the overlap (`funding_payout_ref`, SEC-029). Matched on
                    day −80, in the quarter BEFORE the epoch's (THE EPOCH'S QUARTER, below).
                    Never a print, so no index window reads its date
     + one Sev-2 `ops.reconciliation_run` blocking Bosphorus: no journey settles a Bosphorus
       trade (try-match stays at `matched`). Bosphorus is not a party to intra-group, but it IS
       the buyer of gate-pack (below), which is paid out too — a probe of gate-pack's settlement
       meets `recon_break_open` before the 28-day and never-netted CHECKs, so Inv 2's probe
       (tests/perimeter/inv-02-payout.test.ts) picks a paid-out settlement with no party under
       an open break.
   Round 4 · Part 1 (lane R1) adds two more, so the budget gate can open the sheets that wait on
   them (e2e/routes.ts; db/seed/walkthrough.ts checks both):
       gate-pack    azure_ptu · Anadolu Enerji → Bosphorus, TR↔TR, settled and its proof pack
                    complete, waiting at Index › Today for its print (S30, the pack sheet). Matched
                    on day −90, in the quarter BEFORE the epoch's (below), and driven first, so its
                    clock steps (to day −83) run before intra-group's (from day −81); it settled
                    long before the Sev-2 break on Bosphorus below is written; try-match stays at
                    `matched` (a demo settles it live);
       gate-hold    azure_ptu · Anadolu Enerji, TR↔TR, a draft at intake whose price screened amber:
                    the wizard's hold (lib/actions/market-seller/wizard.ts), one
                    `compliance.screen_review` waiting for compliance, due four hours after the
                    epoch (S27a, the holds sheet). Never matched. The review is written here, not
                    in db/seed/compliance.ts, because it names this listing and that file runs first.
   Walkthrough and default write none of it: their outcome is unchanged.

   THE EPOCH'S QUARTER (Round 4 · Part 1 · Wave 2, lane C2). The Buy sheet counts the unreleased
   slices of azure_ptu's calendar quarter (`buyerQuarterOf`), and from the fifth one on the 20%
   buyer cap applies (BUYER_CAP_MIN_SLICES, domain/concentration). Anadolu Enerji, the journeys'
   buyer, already holds 100 units of it (northwind-pending), so once the cap applies every buy of
   hers is refused `buyer_concentration` — rightly. The demo seeds two slices in that quarter
   (northwind-pending, try-match), and between two resets of the e2e database the journeys buy
   twice as her (market-happy's offer A, then provider's refused request): the third and the
   fourth, below the fifth. A gate exhibit that matches must therefore sit in an earlier quarter —
   gate-pack did not (day −12), so provider.spec's buy was the fifth slice and its sheet drew the
   concentration sentence instead of the form. Both matched gate exhibits are in the quarter
   before; tests/db/gate-quarter-buy.test.ts seeds `gate` on a clone and holds the count.

   Idempotent and resumable: an exhibit whose listing already carries a slice is skipped,
   except a slice left at `matched` by an interrupted run, which continues. */
import { NDA_VERSION } from '../../lib/actions/market-buyer/constants'
import type { SeedContext } from './index'
import { id } from './ids'
import { dateFromEpoch, fromEpoch } from './scenario'

export const SEED_NAME = 'transfers'

type Rule = 'azure_ptu'

interface Exhibit {
  key: string
  /** The commitment's name on its owner's Commitments page. */
  label: string
  seller: string
  buyer: string
  rule: Rule
  /** Day offset (from the epoch) of the match; each later step is a few days on. */
  startDay: number
  price: string
  until: 'printed' | 'settled_pack' | 'executed_hold' | 'consented' | 'consent_requested' | 'funding_pending' | 'matched' | 'withdrawn' | 'settled' | 'expired' | 'refused' | 'failed' | 'amber_hold'
  pair?: 'TR-TR'
  transferByDay?: number
}

const RULE: Record<Rule, { provider: string; unit: string; committedRate: string; floor: string; ceiling: string; authority: string; providerOrg: string }> = {
  azure_ptu: { provider: 'azure_foundry', unit: 'PTU-month', committedRate: '138.0000000000', floor: '25.0000000000', ceiling: '130.0000000000', authority: 'azure', providerOrg: 'provider-azure' },
}

const EXHIBITS: Exhibit[] = [
  { key: 'try-match', label: 'Azure OpenAI PTU rezervasyonu — ikinci sipariş (TRY)', seller: 'anadolu-enerji', buyer: 'bosphorus', rule: 'azure_ptu', startDay: -1, price: '4100.0000000000', until: 'matched', pair: 'TR-TR' },
]

/** Written under `gate` only (header). First, so its clock steps run before try-match's; in the
 *  order of their days, so the business clock only moves forward. The two that match are in the
 *  quarter before the epoch's (header: THE EPOCH'S QUARTER). */
const GATE_EXHIBITS: Exhibit[] = [
  { key: 'gate-pack', label: 'Azure OpenAI PTU rezervasyonu — üçüncü sipariş (TRY)', seller: 'anadolu-enerji', buyer: 'bosphorus', rule: 'azure_ptu', startDay: -90, price: '4150.0000000000', until: 'settled_pack', pair: 'TR-TR' },
  { key: 'intra-group', label: 'Azure OpenAI PTU rezervasyonu — grup içi devir (TRY)', seller: 'anadolu-enerji', buyer: 'personal-tr', rule: 'azure_ptu', startDay: -80, price: '4200.0000000000', until: 'settled', pair: 'TR-TR' },
  { key: 'gate-hold', label: 'Azure OpenAI PTU rezervasyonu — dördüncü sipariş (TRY)', seller: 'anadolu-enerji', buyer: 'bosphorus', rule: 'azure_ptu', startDay: -1, price: '3550.0000000000', until: 'amber_hold', pair: 'TR-TR' },
]

/** The amber hold's screen (gate-hold): its price over the reference, inside 08 §2.4's amber band
 *  (0.45–0.65 of the index; domain/screen). */
const AMBER_RATIO = '0.5500'

/** The amber hold's stored basis (perimeter Inv 5: every red rejection and amber hold carries its
 *  screen_basis; the compliance hold sheet reads it, lib/queries/compliance/holds.ts). Only what
 *  this row itself states — its comparator kind, ratio, band and price — the shape
 *  db/seed/market-seller.ts writes, with no comparator value or ref this fixture never read. */
const heldBasis = (price: string, settlementCurrency: string) => ({
  comparatorKind: 'list_rate_equivalent',
  ratio: AMBER_RATIO,
  band: 'amber',
  screenedPrice: price,
  settlementCurrency,
  reasonCode: null,
})

const TR_RATE = { committedRate: '6450.0000000000', floor: '1200.0000000000', ceiling: '6100.0000000000' }

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const gate = ctx.scenario === 'gate'
  const exhibits = gate ? [...GATE_EXHIBITS, ...EXHIBITS] : EXHIBITS

  // The application modules read DATABASE_URL at import; the seed runner has it from .env.
  const { loadClockOverride } = await import('@/lib/db/client')
  const { adapters } = await import('@/adapters')
  const match = await import('@/lib/actions/transfers/core/match')
  const consent = await import('@/lib/actions/transfers/core/consent')
  const execution = await import('@/lib/actions/transfers/core/execution')
  const settlement = await import('@/lib/actions/transfers/core/settlement')
  const evidence = await import('@/lib/actions/transfers/core/evidence')
  const exits = await import('@/lib/actions/transfers/core/exits')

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
  const lead = { userId: user('staff-desk-lead'), role: 'desk_lead' as const, tenantId: staffOrg, orgType: 'te_staff' as const }
  const indexAdmin = { userId: user('index-admin'), role: 'index_admin' as const, tenantId: tenant('benchmark'), orgType: 'benchmark_admin' as const }
  const k = (s: string) => `seed:transfers:${s}`

  const a = await adapters()

  // ── prerequisites a person would have set up before the lifecycle starts ────────────
  // Gate only: the personal account's card is the account Anadolu Enerji is paid into, so a
  // trade between the two is one group (`uboOverlap`'s funding_payout_ref). Written before the
  // buyers' payment methods below, which then find it and add none.
  if (gate) {
    await sql`
      INSERT INTO market.buyer_payment_method (id, tenant_id, processor_ref, brand, last4, verified_at, active, added_at)
      SELECT ${id('buyer_payment_method:gate:personal-tr')}, ${tenant('personal-tr')}, a.processor_external_account_ref, 'visa', '4242',
             ${fromEpoch(-100)}, true, ${fromEpoch(-100)}
        FROM compliance.trusted_payout_account a
       WHERE a.tenant_id = ${tenant('anadolu-enerji')} AND a.active
       ORDER BY a.added_at DESC LIMIT 1
      ON CONFLICT (id) DO NOTHING
    `
  }
  // Every buyer names its own provider account for the instrument it buys (19 §2 op. 1).
  const buyerAccounts = new Map<string, Set<string>>()
  for (const e of exhibits) {
    const set = buyerAccounts.get(e.buyer) ?? new Set<string>()
    set.add(RULE[e.rule].provider)
    buyerAccounts.set(e.buyer, set)
  }
  for (const [buyer, providers] of buyerAccounts) {
    for (const provider of providers) {
      // Only when the buyer has no live account with that provider yet: the demo's buyers
      // connected their own Azure source in db/seed/register.ts, and a second "buyer tenant"
      // row would show up in their sources list.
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
      SELECT ${id(`ack:${buyer}:mirror`)}, ${tenant(buyer)}, 'mirror_intermediation_ban', 'v1', m.user_id, ${fromEpoch(-150)}
        FROM auth.member m WHERE m.organization_id = ${tenant(buyer)} ORDER BY (m.role = 'buyer_officer') DESC, (m.role = 'owner') DESC LIMIT 1
      ON CONFLICT DO NOTHING
    `
    // ADR-04 / 20 §2 — the NDA's one representation: `market.buyer_nda_acceptance` at the
    // current version (wave-3 decision; `createMatch` reads nothing else).
    await sql`
      INSERT INTO market.buyer_nda_acceptance (id, tenant_id, version, accepted_by, accepted_at)
      SELECT ${id(`buyer_nda:transfers:${buyer}`)}, ${tenant(buyer)}, ${NDA_VERSION}, m.user_id, ${fromEpoch(-150)}
        FROM auth.member m WHERE m.organization_id = ${tenant(buyer)} ORDER BY (m.role = 'buyer_officer') DESC, (m.role = 'owner') DESC LIMIT 1
      ON CONFLICT (tenant_id, version) DO NOTHING
    `
    await sql`
      INSERT INTO market.buyer_payment_method (id, tenant_id, processor_ref, brand, last4, verified_at, active, added_at)
      SELECT ${id(`buyer_payment_method:transfers:${buyer}`)}, ${tenant(buyer)}, ${`pm_${buyer}_transfers`}, 'visa', '4242', ${fromEpoch(-100)}, true, ${fromEpoch(-100)}
       WHERE NOT EXISTS (SELECT 1 FROM market.buyer_payment_method p WHERE p.tenant_id = ${tenant(buyer)} AND p.active AND p.verified_at IS NOT NULL)
      ON CONFLICT DO NOTHING
    `
  }
  // Sellers without a payout destination on file get one, added long ago.
  for (const seller of new Set(exhibits.map((e) => e.seller))) {
    await sql`
      INSERT INTO compliance.trusted_payout_account (id, tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at, active)
      SELECT ${id(`payout:transfers:${seller}`)}, t.id, ${`acct_${seller}_transfers`}, t.display_name, t.jurisdiction, ${fromEpoch(-190)}, ${fromEpoch(-189)}, true
        FROM core.tenant t
       WHERE t.id = ${tenant(seller)}
         AND NOT EXISTS (SELECT 1 FROM compliance.trusted_payout_account p WHERE p.tenant_id = t.id AND p.active)
      ON CONFLICT DO NOTHING
    `
  }

  let made = 0
  let skipped = 0
  try {
    for (const e of exhibits) {
      const listingId = id(`listing:transfers:${e.key}`)
      // Resumable: a run that stopped after the match (a refusal further down) continues
      // from the consent request on the next run; any other slice present means done.
      const existing = (await sql<{ id: string; state: string }[]>`
        SELECT id, state::text AS state FROM market.slice WHERE listing_id = ${listingId} ORDER BY matched_at LIMIT 1`)[0]
      const resume = existing?.state === 'matched' && !['matched', 'withdrawn'].includes(e.until)
      if (existing && !resume) {
        skipped++
        continue
      }
      const r = RULE[e.rule]
      const tr = e.pair === 'TR-TR'
      const held = e.until === 'amber_hold'
      const commitmentId = id(`commitment:${e.seller}:transfers-${e.key}`)
      const docId = id(`document:${e.seller}:transfers-${e.key}`)
      const sellerSigner = await sql<{ user_id: string }[]>`
        SELECT user_id FROM auth.member WHERE organization_id = ${tenant(e.seller)} ORDER BY (role = 'signing_officer') DESC, (role = 'owner') DESC LIMIT 1`
      const buyerOfficer = await sql<{ user_id: string }[]>`
        SELECT user_id FROM auth.member WHERE organization_id = ${tenant(e.buyer)} ORDER BY (role = 'buyer_officer') DESC, (role = 'owner') DESC LIMIT 1`

      await setClock(fromEpoch(e.startDay - 1))
      await sql`
        INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
        VALUES (${docId}, ${tenant(e.seller)}, 'commitment_order_form', ${`seed/${e.seller}/transfers-${e.key}.pdf`},
                ${'b'.repeat(64)}, 20480, 'application/pdf', ${sellerSigner[0]?.user_id ?? null}, ${fromEpoch(-300)})
        ON CONFLICT (id) DO NOTHING
      `
      await sql`
        INSERT INTO register.commitment (id, tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, rollover,
                                         source_document_id, committed_rate, committed_rate_unit, committed_rate_currency,
                                         data_quality, verified_by, verified_at)
        VALUES (${commitmentId}, ${tenant(e.seller)}, ${r.provider}::register.provider_kind, 'reserved_throughput',
                ${e.label}, ${tr ? '2580000.000000' : '460000.000000'}, ${tr ? 'TRY' : 'USD'},
                ${dateFromEpoch(-240)}, ${dateFromEpoch(200)}, 'forfeit', ${docId},
                ${tr ? TR_RATE.committedRate : r.committedRate}, ${r.unit}, ${tr ? 'TRY' : 'USD'},
                'verified', ${sellerSigner[0]?.user_id ?? null}, ${fromEpoch(-230)})
        ON CONFLICT (id) DO NOTHING
      `
      const transferBy = e.transferByDay !== undefined ? dateFromEpoch(e.transferByDay) : dateFromEpoch(150)
      await sql`
        INSERT INTO market.listing (id, tenant_id, commitment_id, instrument_rule_id, state, units, units_available, unit,
                                    divisible, price_mode_at_listing, constraints, economic_structure, committed_rate,
                                    committed_rate_currency, expires_on, transfer_by, seller_kyb_tier, settlement_currency,
                                    jurisdiction_pair, book, corridor_ceiling, corridor_floor, corridor_status,
                                    corridor_reference_basis, corridor_computed_at, screen_band, screen_comparator_kind,
                                    screened_at, intake_at, attested_at, kyb_cleared_at, consent_precheck_at, listed_at,
                                    screen_ratio, seller_floor_price, screen_basis)
        VALUES (${listingId}, ${tenant(e.seller)}, ${commitmentId}, ${id(`instrument_rule:${e.rule}`)}, ${held ? 'intake' : 'listed'}::market.listing_state,
                100.000000, 100.000000, ${r.unit}, false, 'desk', '{}'::jsonb, 'prepaid',
                ${tr ? TR_RATE.committedRate : r.committedRate}, ${tr ? 'TRY' : 'USD'},
                ${dateFromEpoch(200)}, ${transferBy}, 'T2', ${tr ? 'TRY' : 'USD'},
                ${tr ? 'TR-TR' : 'US-GB'}, ${tr ? 'try_domestic' : 'usd_cross_border'},
                ${tr ? TR_RATE.ceiling : r.ceiling}, ${tr ? TR_RATE.floor : r.floor}, 'open',
                -- corridor_reference_basis is NULL, not 'list_rate_equivalent'.
                -- It held the bare comparator KIND — the literal on the same line that
                -- correctly fills screen_comparator_kind, copied one column too far left.
                -- The column stores a CorridorBasis object (lib/actions/market-seller/rules.ts)
                -- and four pages parsed it, so twenty seeded rows threw during the server
                -- render. NULL rather than a fabricated basis: this fixture asserts a ceiling
                -- and a floor directly and never computed a corridor from a reference, so
                -- claiming one would invent the provenance (CLAUDE.md rule 2). Every reader
                -- already handles null: the type has always been CorridorBasis-or-null.
                NULL, ${fromEpoch(e.startDay - 3)}, ${held ? 'amber' : 'green'}::market.screen_band, 'list_rate_equivalent',
                ${fromEpoch(e.startDay - 3)}, ${fromEpoch(e.startDay - 6)}, ${held ? null : fromEpoch(e.startDay - 5)},
                ${held ? null : fromEpoch(e.startDay - 4)}, ${held ? null : fromEpoch(e.startDay - 3)}, ${held ? null : fromEpoch(e.startDay - 2)},
                ${held ? AMBER_RATIO : null}, ${held ? e.price : null}, ${held ? sql.json(heldBasis(e.price, tr ? 'TRY' : 'USD')) : null})
        ON CONFLICT (id) DO NOTHING
      `
      // The wizard's amber hold: compliance reviews the price before the draft goes further.
      if (held) {
        await sql`
          INSERT INTO compliance.screen_review (id, tenant_id, listing_id, band, opened_at, due_at)
          VALUES (${id(`screen_review:transfers:${e.key}`)}, ${tenant(e.seller)}, ${listingId}, 'amber'::market.screen_band, ${fromEpoch(0, -2)}, ${fromEpoch(0, 4)})
          ON CONFLICT (id) DO NOTHING
        `
        made++
        continue
      }
      await a.attestation.arm({ commitmentRef: commitmentId, instrument: e.rule, remaining: '100.000000', remainingUnit: r.unit })

      // The hold exhibit's payee has just added a new payout destination (08 §6).
      if (e.until === 'executed_hold') {
        await sql`
          INSERT INTO compliance.trusted_payout_account (id, tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at, active)
          SELECT ${id(`payout:transfers:${e.seller}:new`)}, t.id, ${`acct_${e.seller}_new`}, t.display_name, t.jurisdiction,
                 ${fromEpoch(0, -18)}, ${fromEpoch(0, -18)}, true
            FROM core.tenant t WHERE t.id = ${tenant(e.seller)}
          ON CONFLICT DO NOTHING
        `
      }

      const say = (step: string, s: { status: string }) => {
        if (s.status !== 'ok') throw new Error(`transfers seed: ${e.key} ${step} → ${JSON.stringify(s)}`)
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
      if (e.until === 'withdrawn') {
        await setClock(fromEpoch(e.startDay + 2))
        say('withdraw', await exits.withdrawSlice({ sliceId }, { ...desk, idempotencyKey: k(`${e.key}:withdraw`) }))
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
      await setClock(fromEpoch(e.startDay, 2))
      say('consent request', await consent.sendConsentRequest({ sliceId, authorityId }, { ...desk, idempotencyKey: k(`${e.key}:request:${authorityId}`) }))
      if (e.until === 'consent_requested') {
        made++
        continue
      }

      await setClock(fromEpoch(e.until === 'executed_hold' ? -1 : e.startDay + 1))
      if (e.until === 'refused') {
        say('refusal', await consent.recordProviderResponse({ sliceId, outcome: 'refused', reason: 'Priority Tier is not assignable under this agreement' }, { ...authorityActor, idempotencyKey: k(`${e.key}:refuse`) }))
        made++
        continue
      }
      if (e.until === 'funding_pending') {
        await sql`UPDATE market.buyer_payment_method SET active = false WHERE tenant_id = ${tenant(e.buyer)}`
        try {
          say('consent (funding fails)', await consent.recordProviderResponse({ sliceId, outcome: 'consented' }, { ...authorityActor, idempotencyKey: k(`${e.key}:consent`) }))
        } finally {
          // 0503 (lane L3b): an open or lapsed hosted session is never a method on file — leave it inactive.
          await sql`UPDATE market.buyer_payment_method SET active = true WHERE tenant_id = ${tenant(e.buyer)} AND (state IS NULL OR state NOT IN ('open', 'expired'))`
        }
        made++
        continue
      }
      if (e.until === 'executed_hold') await setClock(fromEpoch(0, -12))
      say('consent', await consent.recordProviderResponse({ sliceId, outcome: 'consented' }, { ...authorityActor, idempotencyKey: k(`${e.key}:consent`) }))
      if (e.until === 'consented') {
        made++
        continue
      }
      if (e.until === 'expired') {
        await setClock(fromEpoch(0))
        say('expire', await exits.expire({ kind: 'slice', id: sliceId }, { ...desk, idempotencyKey: k(`${e.key}:expire`) }))
        made++
        continue
      }
      if (e.until === 'failed') {
        await setClock(fromEpoch(0))
        say('failed execution', await exits.failExecution({ sliceId }, { ...desk, idempotencyKey: k(`${e.key}:failed`) }))
        made++
        continue
      }

      await setClock(e.until === 'executed_hold' ? fromEpoch(0, -8) : fromEpoch(e.startDay + 4))
      const engineer = { userId: user(`${r.providerOrg}-engineer`), role: 'provider_engineer' as const, tenantId: tenant(r.providerOrg), orgType: 'provider' as const }
      say('execution', await execution.recordExecution(
        { sliceId, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: `${e.buyer}-${r.authority}-tenant` },
        { ...engineer, idempotencyKey: k(`${e.key}:execute`) },
      ))
      if (e.until === 'executed_hold') {
        made++
        continue
      }

      await setClock(fromEpoch(e.startDay + 6))
      say('settle', await settlement.settle({ sliceId }, { ...desk, idempotencyKey: k(`${e.key}:settle`) }))
      if (e.until === 'settled') {
        made++
        continue
      }

      await setClock(fromEpoch(e.startDay + 7))
      say('seller signs', await evidence.signSettledPrice({ sliceId }, { userId: sellerSigner[0].user_id, role: 'signing_officer', tenantId: tenant(e.seller), orgType: 'customer', idempotencyKey: k(`${e.key}:sign-s`) }))
      say('buyer signs', await evidence.signSettledPrice({ sliceId }, { userId: buyerOfficer[0].user_id, role: 'buyer_officer', tenantId: tenant(e.buyer), orgType: 'customer', idempotencyKey: k(`${e.key}:sign-b`) }))
      say('evidence pack', await evidence.completeEvidencePack({ sliceId }, { ...lead, idempotencyKey: k(`${e.key}:pack`) }))
      if (e.until === 'settled_pack') {
        made++
        continue
      }
      await setClock(fromEpoch(e.startDay + 8))
      say('print', await evidence.enterPrint({ sliceId }, { ...indexAdmin, idempotencyKey: k(`${e.key}:print`) }))
      made++
    }

    // ── reconciliation: one clean run (Invariant 22) ──
    await sql`
      INSERT INTO ops.reconciliation_run (id, kind, ran_at, scope_ref, break_count, breaks, max_break_abs, currency, status)
      VALUES (${id('reconciliation_run:transfers:clean')}, 'ledger_processor', ${fromEpoch(-1, -6)}, ${`daily:${dateFromEpoch(-1)}`},
              0, '[]'::jsonb, 0, 'USD', 'clean')
      ON CONFLICT (id) DO NOTHING
    `
    // Gate only: a three-way break over a cent is a Sev-2 that blocks the counterparty's next
    // settlement (05 §4.4). On Bosphorus (header: why not a party to the paid-out exhibit).
    if (gate) {
      await sql`
        INSERT INTO ops.reconciliation_run (id, kind, ran_at, scope_ref, break_count, breaks, max_break_abs, currency, status, blocks_counterparty_tenant_id, sev)
        VALUES (${id('reconciliation_run:transfers:bosphorus')}, 'ledger_processor', ${fromEpoch(0, -3)}, ${`daily:${dateFromEpoch(0)}`},
                1, ${JSON.stringify([{ slice_id: null, ledger_vs_processor: '12.400000', ledger_vs_provider_billing: null, processor_vs_provider_billing: '12.400000' }])}::jsonb,
                12.400000, 'USD', 'breaks_open', ${tenant('bosphorus')}, 2)
        ON CONFLICT (id) DO NOTHING
      `
    }
  } finally {
    await setClock(ctx.epoch)
  }
  log(`  transfers: ${made} slice exhibits driven through the lifecycle, ${skipped} already present; one clean reconciliation run${gate ? ', and the gate\'s Sev-2 break on Bosphorus' : ''}`)
}
