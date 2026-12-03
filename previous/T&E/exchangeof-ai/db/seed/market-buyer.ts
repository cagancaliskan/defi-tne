/* Buyer-side market exhibits (20 §2, §4, §7; ADR-12). Runs after `reference`/`tenants`/
   `auth`/`register` (SEED_ORDER).

   THE DEMO SET (round 3, plan Part 4b; Stage 3). The demo's two buyers are Anadolu Enerji (its
   Buyer) and Bosphorus (its owner, who holds the buy grant alone). Each one is already eligible
   by the time this file runs — its Azure source (db/seed/register.ts), its verified payment
   method and the mirror-intermediation acknowledgement (db/seed/auth.ts) — and this file adds
   the one step that is the market's own: the NDA acceptance at the current version.

   The open Lakeshore RFQ with its two sealed quotes, the closed RFQ matched for Bosphorus
   against seller-04, the expired quote, buyer-03's unverified payment method and the seller-04 /
   seller-05 OpenAI GC listings they quoted from went with the organisations the demo set
   dropped (the plan: "Drop the amber-hold and sealed-RFQ exhibits (create live in a demo)").

   THE GATE'S OPEN REQUEST (SEED_SCENARIO=gate only; Round 4 · Part 1, lane R1). The budget gate
   measures the request sheet (S04) as Anadolu Enerji's Buyer, so the gate seed writes one open
   request for prices on openai_gc (the instrument priced by request), with no quote yet and its
   deadline thirty hours after the epoch (the walkthrough's parked RFQ deadline). The founder's
   demo never carries it: a demo asks for prices live. */
import { NDA_VERSION } from '../../lib/actions/market-buyer/constants'
import { id } from './ids'
import type { SeedContext } from './index'
import { dateFromEpoch, fromEpoch } from './scenario'

/** The demo's buyers and the person who accepted the NDA for each. */
const BUYERS: Record<string, string> = {
  'anadolu-enerji': 'anadolu-enerji-buyer',
  bosphorus: 'bosphorus-owner',
}

export const SEED_NAME = 'market-buyer'

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx

  // ── the NDA, at the current version (ADR-04 / 20 §2) ─────────────────────────────────
  for (const [org, seat] of Object.entries(BUYERS)) {
    await sql`
      INSERT INTO market.buyer_nda_acceptance (id, tenant_id, version, accepted_by, accepted_at)
      VALUES (${id(`buyer_nda:${org}`)}, ${id(`tenant:${org}`)}::uuid, ${NDA_VERSION}, ${id(`user:${seat}`)}::uuid, ${fromEpoch(-45)})
      ON CONFLICT (tenant_id, version) DO NOTHING
    `
  }
  log(`  market-buyer: ${Object.keys(BUYERS).length} buyers accepted the NDA (${NDA_VERSION})`)

  // ── mode_evaluation: OpenAI GC past the RFQ trigger (≥10 listings, ≥5 buyers) ───────
  const instrumentRuleId = id('instrument_rule:openai_gc')
  await sql`
    INSERT INTO market.mode_evaluation (id, instrument_rule_id, as_of, attested_listings, active_buyers, active_sellers, rfqs_per_week, quote_dispersion_pct, recommended_mode, applied)
    VALUES (${id('mode_evaluation:openai_gc')}, ${instrumentRuleId}::uuid, ${dateFromEpoch(0)}, 12, 6, 5, 4, 0.0310000000, 'rfq'::market.price_mode, false)
    ON CONFLICT (id) DO NOTHING
  `
  log('  market-buyer: 1 mode_evaluation row (OpenAI GC ≥10 listings / ≥5 buyers, recommended posted, not applied)')

  // ── gate only: Anadolu Enerji's open request for prices (header) ──────────────────────
  if (ctx.scenario === 'gate') {
    await sql`
      INSERT INTO market.rfq (id, tenant_id, instrument_rule_id, units, unit, region, data_class, transfer_by, deadline_at, state, opened_at)
      VALUES (${id('rfq:gate:anadolu-enerji:openai-gc')}, ${id('tenant:anadolu-enerji')}::uuid, ${instrumentRuleId}::uuid, 50000.000000, 'USD',
              'us-east', 'D2', ${dateFromEpoch(60)}, ${fromEpoch(1, 6)}, 'open'::market.rfq_state, ${fromEpoch(0, -3)})
      ON CONFLICT (id) DO NOTHING
    `
    log('  market-buyer: gate: Anadolu Enerji asks for prices on OpenAI GC (open, no quote)')
  }
}
