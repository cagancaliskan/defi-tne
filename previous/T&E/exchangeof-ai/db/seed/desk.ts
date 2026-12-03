/* The desk area's seed (P5B-desk.md build item 7).

   Leans on P1's `tenants.ts` (orgs, users, the azure/openai/gcp/nebius consent authorities)
   and P5-A's `register.ts` (commitments, and the forecasts `registerRefresh()` computes for
   them) rather than re-typing either — this file adds exactly what those two do not: the
   desk's own tables (`desk.lead`, `desk.deal` and its children, `desk.provider_record`,
   `desk.offer_ladder_entry`, `desk.manual_metric`), two consent authorities the corpus
   marks refused/data-only (anthropic, aws — tenants.ts seeds only the four that ARE
   obtainable), and a renewal-observation pair.

   Northwind's baseline needs a `register.stranding_forecast` row for the Anthropic-minimum
   commitment; register.ts's own comment says forecasts are "the job's own output" via
   `registerRefresh()`, so this file looks one up first and only fabricates a minimal
   fallback [EST] row — clearly marked — when register hasn't run yet (a standalone
   `pnpm db:seed --only desk` run, or register landing after this file in a future wave).

   THE DEMO SET (Stage 3): leads for the two sellers and the two buyers, Northwind's deal at
   baseline_frozen countersigned by its Trader, Anadolu Enerji's realised intra-group deal. The
   closed-lost deal was Harbourline's, which the demo set dropped.

   THE STANDING BROKER STATEMENT (Round 3 · Stage 5): the desk lead's signed `broker_statement`,
   dated the seed epoch, so a trade posted in the demo seals its proof pack without anyone first
   pressing "Sign" on Desk › Today. It holds ninety days from the epoch; when it lapses the Today
   row asking the desk lead for the next one comes back, as it should.

   THE GATE'S ENQUIRY (SEED_SCENARIO=gate only; Round 4 · Part 1, lane R1). Deals › Enquiries
   (P23e) and one enquiry's sheet (S33e) are measured by the budget gate, and the demo set holds no
   /contact message, so the gate seed writes one: a question in English, new (not invited, not
   handled), sent two days before the epoch — the oldest message, so the sheet's query opens it. */
import { adapters } from '@/adapters'
import { canonicalJson, type Json } from '@/domain/audit'
import { Decimal } from '@/domain/decimal'
import { needsDeskHandoff } from '@/domain/desk-fee'
import { BROKER_STATEMENT_KEY, BROKER_STATEMENT_KIND, statementBody } from '@/lib/actions/desk/standing-statement'
import type { SeedContext } from './index'
import { id } from './ids'
import { dateFromEpoch, fromEpoch } from './scenario'

export const SEED_NAME = 'desk'

function tenant(key: string): string {
  return id(`tenant:${key}`)
}
function user(seat: string): string {
  return id(`user:${seat}`)
}
function commitment(tenantKey: string, key: string): string {
  return id(`commitment:${tenantKey}:${key}`)
}

/* The demo set (Stage 3): the two sellers, and the two buyers. Anadolu Enerji is both. */
const SELLER_KEYS = ['northwind', 'anadolu-enerji']
const BUYER_KEYS = ['anadolu-enerji', 'bosphorus']

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const a = await adapters()
  const d = (days: number) => dateFromEpoch(days)

  // ── seller leads: one per seeded seller tenant, against its Azure PTU (or the one
  //    commitment it has) — ≥$150k ones would normally come from lib/jobs/desk.ts's
  //    `deskHandoffLeads`; seeded directly here so the page is populated without a job run.
  const sellerLeadCommitmentKey: Record<string, string> = {
    northwind: 'anthropic-minimum', 'anadolu-enerji': 'azure-ptu-try',
  }
  let leadCount = 0
  for (const key of SELLER_KEYS) {
    const cKey = sellerLeadCommitmentKey[key]
    const cid = commitment(key, cKey)
    const exists = await sql<{ id: string; provider: string }[]>`SELECT id::text, provider::text FROM register.commitment WHERE id = ${cid}`
    if (exists.length === 0) continue
    const projected = key === 'northwind' ? '210000' : key === 'anadolu-enerji' ? '180000' : '60000'
    await sql`
      INSERT INTO desk.lead (id, tenant_id, side, commitment_id, instrument, projected_stranding_usd, currency, source, status, owner_user_id)
      VALUES (${id(`lead:seller:${key}`)}, ${tenant(key)}, 'seller', ${cid},
              ${exists[0].provider === 'anthropic' ? 'anthropic_pt' : 'azure_ptu'}, ${projected}, 'USD',
              ${needsDeskHandoff(projected) ? 'auto_150k' : 'auto'}, 'open', ${user('staff-desk')})
      ON CONFLICT (id) DO NOTHING
    `
    leadCount++
  }
  for (const key of BUYER_KEYS) {
    const t = await sql<{ id: string }[]>`SELECT id::text FROM core.tenant WHERE id = ${tenant(key)}`
    if (t.length === 0) continue
    await sql`
      INSERT INTO desk.lead (id, tenant_id, side, instrument, source, status, owner_user_id, note)
      VALUES (${id(`lead:buyer:${key}`)}, ${tenant(key)}, 'buyer', 'azure_ptu', 'auto', 'open', ${user('staff-desk')}, 'on-demand Azure spend observed against the same instrument the desk already brokers')
      ON CONFLICT (id) DO NOTHING
    `
  }
  log(`  desk: ${leadCount} seller leads, up to ${BUYER_KEYS.length} buyer leads`)

  // ── Northwind: baseline_frozen, countersigned ───────────────────────────────────────
  const nwCommitmentId = commitment('northwind', 'anthropic-minimum')
  const nwCommitmentRow = (await sql<{ id: string }[]>`SELECT id::text FROM register.commitment WHERE id = ${nwCommitmentId}`)[0]
  if (nwCommitmentRow) {
    let forecastId: string
    const existingForecast = await sql<{ id: string; stranded_p50: string | null; currency: string }[]>`
      SELECT id::text, stranded_p50::text, currency FROM register.stranding_forecast
       WHERE commitment_id = ${nwCommitmentId} ORDER BY computed_at DESC LIMIT 1
    `
    let baselineStranded: string
    let baselineCurrency: string
    if (existingForecast[0]) {
      forecastId = existingForecast[0].id
      baselineStranded = existingForecast[0].stranded_p50 ?? '48000'
      baselineCurrency = existingForecast[0].currency
    } else {
      // Fallback only: register hasn't run in this pass. [EST] — a placeholder forecast,
      // not a corpus number, so the demo path still reaches baseline_frozen.
      forecastId = id('stranding_forecast:northwind:anthropic-minimum:desk-fallback')
      baselineStranded = '48000.000000'
      baselineCurrency = 'USD'
      await sql`
        INSERT INTO register.stranding_forecast
          (id, tenant_id, commitment_id, as_of, horizon_days, stranded_p50, currency, quality, model_version, computed_at)
        VALUES (${forecastId}, ${tenant('northwind')}, ${nwCommitmentId}, ${d(-1)}, 90, ${baselineStranded}, ${baselineCurrency}, 'estimated', 'strand-v0.1', ${fromEpoch(-1)})
        ON CONFLICT (id) DO NOTHING
      `
    }

    const baselineText = `T&E Exchange of AI — Frozen Baseline\nNorthwind Systems Inc — Anthropic spend minimum\nBaseline stranded: ${baselineStranded} ${baselineCurrency}\nCountersigned per 09 §6(c) step 2.`
    const blob = await a.blobs.put(`desk/baseline/northwind-anthropic-minimum`, new TextEncoder().encode(baselineText), 'text/plain')
    const docId = id('document:desk_baseline:northwind:anthropic-minimum')
    await sql`
      INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
      VALUES (${docId}, ${tenant('northwind')}, 'desk_baseline', ${blob.storageKey}, ${blob.sha256}, ${blob.byteSize}, 'text/plain', ${user('staff-desk')}, ${fromEpoch(-3)})
      ON CONFLICT (id) DO NOTHING
    `
    const nwDealId = id('deal:northwind:anthropic-minimum')
    await sql`
      INSERT INTO desk.deal
        (id, tenant_id, commitment_id, stage, play, owner_user_id, baseline_forecast_id, baseline_document_id,
         baseline_stranded, baseline_currency, baseline_signed_at, baseline_signed_by, fee_rate, projected_stranding_usd, opened_at)
      VALUES
        (${nwDealId}, ${tenant('northwind')}, ${nwCommitmentId}, 'baseline_frozen', 'internal_realloc', ${user('staff-desk')},
         ${forecastId}, ${docId}, ${baselineStranded}, ${baselineCurrency}, ${fromEpoch(-1)}, ${user('northwind-trader')},
         0.15, ${baselineStranded}, ${fromEpoch(-5)})
      ON CONFLICT (id) DO NOTHING
    `
    await sql`
      INSERT INTO desk.deal_stage_event (id, deal_id, from_stage, to_stage, at, actor)
      VALUES (${id('deal_stage_event:northwind:1')}, ${nwDealId}, 'identified', 'qualified', ${fromEpoch(-4)}, ${user('staff-desk')}),
             (${id('deal_stage_event:northwind:2')}, ${nwDealId}, 'qualified', 'baseline_frozen', ${fromEpoch(-1)}, ${user('staff-desk')})
      ON CONFLICT (id) DO NOTHING
    `
    log(`  desk: Northwind deal ${nwDealId} at baseline_frozen (countersigned by its Trader ${user('northwind-trader')})`)
  } else {
    log('  desk: skipped the Northwind deal — register.commitment:northwind:anthropic-minimum not seeded yet')
  }

  // ── Anadolu: intra-group, realised, with a recovery event and a fee invoice ─────────
  const aeCommitmentId = commitment('anadolu-enerji', 'azure-ptu-try')
  const aeCommitmentRow = (await sql<{ id: string }[]>`SELECT id::text FROM register.commitment WHERE id = ${aeCommitmentId}`)[0]
  if (aeCommitmentRow) {
    const baselineStranded = '2100000.000000' // TRY — [EST], sized to the Anadolu Enerji fixture
    const forecastId = id('stranding_forecast:anadolu-enerji:azure-ptu-try:desk-fallback')
    const existingForecast = await sql<{ id: string }[]>`SELECT id::text FROM register.stranding_forecast WHERE commitment_id = ${aeCommitmentId} ORDER BY computed_at DESC LIMIT 1`
    const usedForecastId = existingForecast[0]?.id ?? forecastId
    if (!existingForecast[0]) {
      await sql`
        INSERT INTO register.stranding_forecast (id, tenant_id, commitment_id, as_of, horizon_days, stranded_p50, currency, quality, model_version, computed_at)
        VALUES (${forecastId}, ${tenant('anadolu-enerji')}, ${aeCommitmentId}, ${d(-40)}, 120, ${baselineStranded}, 'TRY', 'estimated', 'strand-v0.1', ${fromEpoch(-40)})
        ON CONFLICT (id) DO NOTHING
      `
    }
    const baselineText = `T&E Exchange of AI — Frozen Baseline\nAnadolu Enerji A.Ş. — Azure PTU (TRY)\nIntra-group reallocation within the Anadolu group.\nBaseline stranded: ${baselineStranded} TRY.`
    const blob = await a.blobs.put(`desk/baseline/anadolu-enerji-azure-ptu`, new TextEncoder().encode(baselineText), 'text/plain')
    const docId = id('document:desk_baseline:anadolu-enerji:azure-ptu-try')
    await sql`
      INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
      VALUES (${docId}, ${tenant('anadolu-enerji')}, 'desk_baseline', ${blob.storageKey}, ${blob.sha256}, ${blob.byteSize}, 'text/plain', ${user('staff-desk-lead')}, ${fromEpoch(-38)})
      ON CONFLICT (id) DO NOTHING
    `
    const aeDealId = id('deal:anadolu-enerji:azure-ptu-try')
    const realisedStranded = '600000.000000'
    await sql`
      INSERT INTO desk.deal
        (id, tenant_id, commitment_id, stage, play, owner_user_id, baseline_forecast_id, baseline_document_id,
         baseline_stranded, baseline_currency, baseline_signed_at, baseline_signed_by, fee_rate,
         realised_stranded, realised_model_version, measured_at, projected_stranding_usd, intra_group, opened_at, closed_at)
      VALUES
        (${aeDealId}, ${tenant('anadolu-enerji')}, ${aeCommitmentId}, 'realised', 'internal_realloc', ${user('staff-desk-lead')},
         ${usedForecastId}, ${docId}, ${baselineStranded}, 'TRY', ${fromEpoch(-38)}, ${user('anadolu-enerji-signing')},
         0.15, ${realisedStranded}, 'strand-v0.1', ${fromEpoch(-2)}, ${baselineStranded}, true, ${fromEpoch(-40)}, ${fromEpoch(-2)})
      ON CONFLICT (id) DO NOTHING
    `
    const recovered = new Decimal(baselineStranded).minus(realisedStranded).toFixed(6) // lint-fmt-allow: Decimal#toFixed, numeric(20,6) column
    const evText = `Reallocated ${recovered} TRY of unused Azure PTU capacity within the Anadolu group, 2026-08 billing cycle.`
    const evBlob = await a.blobs.put(`desk/recovery/anadolu-enerji-azure-ptu-try/1`, new TextEncoder().encode(evText), 'text/plain')
    const evDocId = id('document:desk_recovery_evidence:anadolu-enerji:1')
    await sql`
      INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
      VALUES (${evDocId}, ${tenant('anadolu-enerji')}, 'desk_recovery_evidence', ${evBlob.storageKey}, ${evBlob.sha256}, ${evBlob.byteSize}, 'text/plain', ${user('staff-desk-lead')}, ${fromEpoch(-5)})
      ON CONFLICT (id) DO NOTHING
    `
    await sql`
      INSERT INTO desk.recovery_event (id, tenant_id, deal_id, kind, amount, currency, evidence_document_id, evidence_uri, occurred_on, recorded_at, recorded_by)
      VALUES (${id('recovery_event:anadolu-enerji:1')}, ${tenant('anadolu-enerji')}, ${aeDealId}, 'reallocated', ${recovered}, 'TRY', ${evDocId}, ${evText}, ${d(-5)}, ${fromEpoch(-5)}, ${user('staff-desk-lead')})
      ON CONFLICT (id) DO NOTHING
    `
    const fee = new Decimal(recovered).times('0.15').toFixed(6) // lint-fmt-allow: Decimal#toFixed, numeric(20,6) column
    await sql`
      INSERT INTO desk.fee_invoice (id, tenant_id, deal_id, recovered, fee, currency, recompute_fee, recompute_delta_pct, stripe_invoice_ref, issued_at)
      VALUES (${id('fee_invoice:anadolu-enerji:1')}, ${tenant('anadolu-enerji')}, ${aeDealId}, ${recovered}, ${fee}, 'TRY', ${fee}, '0', 'DESK-SEED-0001', ${fromEpoch(-1)})
      ON CONFLICT (id) DO NOTHING
    `
    log(`  desk: Anadolu Enerji deal ${aeDealId} at realised, intra-group, recovery event + fee invoice`)
  } else {
    log('  desk: skipped the Anadolu Enerji deal — register.commitment:anadolu-enerji:azure-ptu-try not seeded yet')
  }

  // ── the desk lead's standing broker statement, signed at the epoch ──────────────────
  //    The same bytes `fileBrokerStatement` files (statementBody → canonical JSON, content-
  //    addressed in the blob store, a core.document of kind `broker_statement` under the desk's
  //    own organisation, uploaded by the desk lead), so `brokerStatementInForce` reads it like
  //    any other. Skipped, loudly, when the cast has no desk lead at T&E.
  const deskLeadId = user('staff-desk-lead')
  const isDeskLead = await sql<{ one: number }[]>`
    SELECT 1 AS one FROM auth.member m JOIN core.tenant t ON t.id = m.organization_id
     WHERE m.user_id = ${deskLeadId} AND m.role = 'desk_lead' AND t.org_type = 'te_staff'`
  if (isDeskLead.length > 0) {
    const signedAt = fromEpoch(0).toISOString()
    const bytes = new TextEncoder().encode(canonicalJson(statementBody(deskLeadId, signedAt) as unknown as Json))
    const put = await a.blobs.put(BROKER_STATEMENT_KEY, bytes, 'application/json')
    await sql`
      INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
      VALUES (${id('document:broker_statement:desk-lead:seed')}, ${tenant('te-staff')}, ${BROKER_STATEMENT_KIND}, ${put.storageKey}, ${put.sha256}, ${put.byteSize}, 'application/json', ${deskLeadId}, ${signedAt})
      ON CONFLICT (id) DO NOTHING
    `
    log('  desk: standing broker statement signed by the desk lead at the epoch (holds ninety days)')
  } else {
    log('  desk: skipped the standing broker statement — no desk lead at te-staff seeded yet')
  }

  // ── consent authorities the corpus marks refused / data-only (19 §5) ───────────────
  // tenants.ts already seeds azure/openai/gcp/nebius (obtainable); anthropic and aws are
  // this package's to add per the brief ("anthropic/aws marked refused/data-only").
  //
  // WAVE3-FIX reconciliation (P5-E's wave-2 report §3, P5-B item 4): this row and the
  // Transfers seed's own `consent_authority:anthropic:transfers` (active, verified,
  // "Commercial Counsel" — used to send and refuse the transfers "refused" exhibit's
  // consent letter) are two DIFFERENT, both-true facts about Anthropic, not a contradiction
  // to pick one of: Anthropic's GENERAL support channel (this row — no named person,
  // `instrument` left NULL as AWS Bedrock's row is, since the refusal is not specific to
  // Priority Tier) declined to even discuss a reassignment consent process in writing —
  // which is why this row stays inactive/unverified, never used to send a real letter.
  // The desk separately reached Commercial Counsel independently for the anthropic_pt
  // Priority Tier programme specifically; that channel IS established (19 §5's bar), and
  // when actually asked on a slice it still refuses. One refusal on one slice does not make
  // a standing PRACTICE — `register.instrument_rule`'s own `anthropic_pt` row (P1's
  // reference seed) is right to keep `consent_status = 'unknown'` rather than 'obtainable'.
  await sql`
    INSERT INTO market.consent_authority (id, provider, instrument, person_name, role, email, channel_established_independently, verified_at, active)
    VALUES
      (${id('consent_authority:anthropic')}, 'anthropic', NULL, 'No named authority on Anthropic''s general support channel — declined in writing to discuss a reassignment consent process at all (separate from the named Commercial Counsel contact reached for Priority Tier specifically, which the transfers seed exercises and which still refuses case by case)', 'n/a', NULL, false, NULL, false),
      (${id('consent_authority:aws')}, 'aws_bedrock', NULL, 'No named authority — AWS Bedrock reservations are data-only (no consent instrument exists)', 'n/a', NULL, false, NULL, false)
    ON CONFLICT (id) DO NOTHING
  `

  // ── provider records: phase-exit evidence, the offer ladder, one never-listed ───────
  await sql`
    INSERT INTO desk.provider_record (provider, phase_exit_a_to_b_at, phase_exit_a_to_b_evidence, carve_outs, note)
    VALUES ('azure_foundry', ${fromEpoch(-90)}, 'Five consented reassignments completed with a median 11-day cycle — phase B evidence per 19 §3.', ARRAY['no reassignment inside 90 days of the exchange-policy cliff'], 'Reservation exchange is the default play until 2027-02-01.')
    ON CONFLICT (provider) DO NOTHING
  `
  await sql`
    INSERT INTO desk.provider_record (provider, never_listed, never_listed_reason, never_listed_at)
    VALUES ('deepseek', true, 'No consent process exists and the provider has not responded to three outreach attempts (19 §3).', ${fromEpoch(-60)})
    ON CONFLICT (provider) DO NOTHING
  `
  await sql`
    INSERT INTO desk.offer_ladder_entry (id, provider, rung, ceiling_usd, offered_at, note)
    VALUES
      (${id('offer_ladder:azure_foundry:1')}, 'azure_foundry', 1, 25000, ${fromEpoch(-85)}, 'rung 1 — reservation exchange, standard terms'),
      (${id('offer_ladder:openai:1')}, 'openai', 1, 15000, ${fromEpoch(-70)}, 'rung 1 offered'),
      (${id('offer_ladder:openai:2')}, 'openai', 2, 30000, NULL, 'rung 2 declined pending legal review')
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    UPDATE desk.offer_ladder_entry SET declined_at = ${fromEpoch(-55)} WHERE id = ${id('offer_ladder:openai:2')} AND declined_at IS NULL
  `

  // ── manual Friday rows, current epoch week ──────────────────────────────────────────
  const epochMonday = dateFromEpoch(-((ctx.epoch.getUTCDay() + 6) % 7))
  await sql`
    INSERT INTO desk.manual_metric (metric_code, week_start, reading, updated_by)
    VALUES
      ('roadmap.emails_sent', ${epochMonday}, 42, ${user('staff-desk')}),
      ('roadmap.calls_held', ${epochMonday}, 9, ${user('staff-desk')}),
      ('roadmap.tenants_connected', ${epochMonday}, 3, ${user('staff-desk')}),
      ('roadmap.reports_delivered', ${epochMonday}, 5, ${user('staff-desk')})
    ON CONFLICT (metric_code, week_start) DO NOTHING
  `

  // ── a renewal observation pair (19 §4 rung 2 / §7) ──────────────────────────────────
  await sql`
    INSERT INTO register.renewal_observation (id, provider, cohort, as_of, treated_renewal_rate, control_renewal_rate, delta_pp, n_treated, n_control)
    VALUES
      (${id('renewal_observation:azure_foundry:desk-brokered')}, 'azure_foundry', 'desk_brokered_reassignment', ${d(-7)}, '0.72', '0.58', '14.0', 18, 42),
      (${id('renewal_observation:azure_foundry:control')}, 'azure_foundry', 'no_desk_contact', ${d(-7)}, '0.58', '0.58', '0.0', 42, 42)
    ON CONFLICT (id) DO NOTHING
  `

  // ── gate only: one /contact message, a question (header) ────────────────────────────
  const gate = ctx.scenario === 'gate'
  if (gate) {
    await sql`
      INSERT INTO core.lead (id, kind, name, email, company, interest, message, locale, created_at)
      VALUES (${id('lead:gate:contact-question')}, 'contact', 'Jonas Weber', 'jonas.weber@weber-analytics.example', 'Weber Analytics',
              'question', 'Do you accept reservations bought through a reseller? Who should we talk to?', 'en', ${fromEpoch(-2)})
      ON CONFLICT (id) DO NOTHING
    `
  }

  log(`  desk: consent authorities (anthropic/aws refused), provider records, offer ladder, manual metrics, renewal pair${gate ? '; gate: one /contact question' : ''}`)
}
