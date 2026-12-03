/* The seller side's seed (P5-C brief §6): a listing in every listing state and every listing
   exit, the demo slice, and the exhibits the wizard's refusals need.

   Every row here is a fixture `[EST]`, sized against A-register's commitments — never a
   corpus number. Every timestamp is relative to CLOCK_EPOCH. Ids are uuid v5 names:

     listing:<tenant>:<key>          e.g. listing:northwind:azure-ptu (the demo slice, `listed`)
     declaration:<listing key>       the source-of-inventory declaration
     document:<kind>:<listing key>   the canonical-JSON documents (schedule, declaration, …)

   THE DEMO SET (round 3, plan Part 4b; Stage 3). Two listings, both kept by name:
     listed       Northwind Azure PTU (the demo slice; 884 PTU-months still under the cap for
                  the wizard walkthrough), declared and signed by Northwind's Trader
     kyb_cleared  Anadolu Enerji Azure PTU in TRY (TR-TR, try_domestic; corridor TRY + USD ref).
                  Its source declaration carries the seller's note, so it is open for compliance's
                  review (0913 `manual_review`) and 0402's g_listed holds it there: the hourly
                  `listing_advance` job (Round 3 · Stage 4) leaves it alone, and the walkthrough's
                  desk precheck (kyb_cleared → consent_precheck) is still the act that moves it.
   Both are POSTED offers (Round 3 · Stage 5; ADR-0015): `azure_ptu` is posted by default, so each
   listing carries its ask (the price it was screened at) and its signed offer says so.
   Plus the attestation arms for both commitments and the tripwire row. Every other state and
   exit (seller-01…05's listings, the amber hold on seller-04's OpenAI GC, the Bedrock refusal
   on seller-05) went with the organisations the demo set dropped; a demo makes them live.
   Under SEED_SCENARIO=gate one red rejection comes back (GATE_SPECS below). */
import { adapters } from '@/adapters'
import { canonicalJson } from '@/domain/audit'
import { dec } from '@/domain/decimal'
import { addDaysToDate, diffDays } from '@/domain/lifecycle'
import { corridorFor, screenFor, type CorridorBasis, type CorridorFacts } from '@/lib/actions/market-seller/rules'
import { signingActOf } from '@/lib/auth/signing-act'
import { createHash } from 'node:crypto'
import type { SeedContext } from './index'
import { id } from './ids'
import { dateFromEpoch, fromEpoch } from './scenario'
import { fixed } from '@/lib/queries/market-seller/fixed'

export const SEED_NAME = 'market-seller'

type State = 'intake' | 'attested' | 'kyb_cleared' | 'consent_precheck' | 'listed' | 'rejected' | 'withdrawn' | 'expired'

type Spec = {
  key: string
  org: string
  commitmentKey: string
  instrument: 'azure_ptu' | 'openai_gc'
  state: State
  units: string
  structure: 'prepaid' | 'take_or_pay'
  /** The indicative price (Modes 1–2) screened, per unit, settlement currency. */
  price: string | null
  exitCostPerUnit?: string
  /** The stamps, in days from the epoch; `exited` for the exits. */
  days: Partial<Record<'intake' | 'attested' | 'kyb_cleared' | 'consent_precheck' | 'listed' | 'exited', number>>
  exitReason?: string
  transferByDays?: number
  domestic?: boolean
  comparator?: { kind: 'index'; value: string; ref: string }
  screenedDays?: number
  /** The seller's note on the source declaration (0913) — a note opens compliance's review. */
  note?: string
}

const LIST_RATE: Record<string, { rate: string; currency: 'USD'; basis: 'list' | 'derived'; source: string; ruleRegion: string }> = {
  azure_ptu: { rate: '150.0000000000', currency: 'USD', basis: 'derived', source: '[EST] no published Azure PTU list rate in the corpus; seeded so the corridor has a comparator — replace with a capture', ruleRegion: 'westeurope' },
  openai_gc: { rate: '1.0000000000', currency: 'USD', basis: 'list', source: 'A Global Commit is denominated in dollars: one unit is one dollar of commitment (20 §2)', ruleRegion: 'us-east' },
}

const SPECS: Spec[] = [
  { key: 'northwind:azure-ptu', org: 'northwind', commitmentKey: 'azure-ptu', instrument: 'azure_ptu', state: 'listed', units: '1000.000000', structure: 'prepaid', price: '95.0000000000', days: { intake: -6, attested: -5, kyb_cleared: -5, consent_precheck: -4, listed: -4 } },
  { key: 'anadolu-enerji:azure-ptu-try', org: 'anadolu-enerji', commitmentKey: 'azure-ptu-try', instrument: 'azure_ptu', state: 'kyb_cleared', units: '60.000000', structure: 'prepaid', price: '4000.0000000000', domestic: true, days: { intake: -3, attested: -2, kyb_cleared: -1 }, note: 'Part of this reservation was moved to us from our parent company\'s Azure account in August.' },
]

/* THE GATE'S RED REJECTION (SEED_SCENARIO=gate only; the e2e database, never the founder's
   demo). Invariant 5's perimeter file reads every seeded red rejection and amber hold for its
   stored screen basis, and the demo set kept none. Under `gate` one comes back, on Anadolu
   Enerji's TRY reservation: a price far under the list-rate equivalent, screened red at intake
   and ended there, its basis stored. Anadolu Enerji, because Northwind's red and amber are made
   live by the journeys and the sanction ladder counts each organisation's red attempts. */
const GATE_SPECS: Spec[] = [
  { key: 'anadolu-enerji:azure-ptu-try-red', org: 'anadolu-enerji', commitmentKey: 'azure-ptu-try', instrument: 'azure_ptu', state: 'rejected', units: '20.000000', structure: 'prepaid', price: '1500.0000000000', domestic: true, exitReason: 'stolen_inventory_red', days: { intake: -3, exited: -3 }, screenedDays: -3 },
]

const CHAIN: State[] = ['intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed']

/** Who signs each seller's declaration and schedule: Northwind's Trader (sells and buys),
 *  Anadolu Enerji's Seller. */
const SIGNER: Record<string, string> = {
  northwind: 'northwind-trader',
  'anadolu-enerji': 'anadolu-enerji-signing',
}

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex')
}

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const a = await adapters()
  const user = (key: string) => id(`user:${key}`)

  // ── attestation arms: every commitment a listing or the wizard polls ────────────────
  const arms: { ref: string; instrument: string; remaining: string }[] = [
    { ref: id('commitment:northwind:azure-ptu'), instrument: 'azure_ptu', remaining: '1884.000000' },
    { ref: id('commitment:anadolu-enerji:azure-ptu-try'), instrument: 'azure_ptu', remaining: '69.000000' },
  ]
  for (const arm of arms) await a.attestation.arm({ commitmentRef: arm.ref, instrument: arm.instrument, remaining: arm.remaining, remainingUnit: arm.instrument === 'openai_gc' ? 'USD' : 'PTU-month' })

  const fx = (await sql<{ id: string; rate: string; rate_date: Date }[]>`
    SELECT id::text, rate::text, rate_date FROM register.fx_rate WHERE base = 'USD' AND quote = 'TRY' AND rate_date <= ${dateFromEpoch(0)}
    ORDER BY rate_date DESC LIMIT 1`)[0]

  let written = 0
  for (const s of ctx.scenario === 'gate' ? [...SPECS, ...GATE_SPECS] : SPECS) {
    const tenantId = id(`tenant:${s.org}`)
    const listingId = id(`listing:${s.key}`)
    const commitment = (await sql<{ id: string; ends_on: Date; committed_rate: string | null; committed_rate_currency: string | null; locked_models: string[] }[]>`
      SELECT id::text, ends_on, committed_rate::text, committed_rate_currency, locked_models FROM register.commitment WHERE id = ${id(`commitment:${s.org}:${s.commitmentKey}`)}`)[0]
    if (!commitment || commitment.committed_rate === null) {
      log(`  market-seller: commitment ${s.org}:${s.commitmentKey} not seeded — listing ${s.key} skipped`)
      continue
    }
    const rule = (await sql<{ id: string; region: string; data_class: string; price_mode: string; min_lot: string | null; unit: string; divisible: boolean; consent_cycle_days_p50: number | null; consent_status: string }[]>`
      SELECT id::text, region, data_class, price_mode::text, min_lot::text, unit, divisible, consent_cycle_days_p50, consent_status::text
        FROM market.instrument_rule WHERE id = ${id(`instrument_rule:${s.instrument}`)}`)[0]
    if (!rule) continue

    const settlement = s.domestic ? 'TRY' : 'USD'
    const pair = s.domestic ? 'TR-TR' : `${s.org === 'anadolu-enerji' ? 'TR' : 'US'}-XX`
    const committedCcy = (commitment.committed_rate_currency ?? 'USD').trim()
    const list = LIST_RATE[s.instrument]
    const toS = (v: string, from: string) => (from === settlement ? dec(v) : from === 'USD' ? dec(v).times(dec(fx.rate)) : dec(v).div(dec(fx.rate)))
    const listS = toS(list.rate, list.currency)
    const committedS = toS(commitment.committed_rate, committedCcy)
    // 20 §6: Mode 1 (desk) charges the seller 10%, Modes 2–3 (rfq, posted) 8% (domain/fees).
    const fees = rule.price_mode === 'desk' ? { sellerRate: '0.1000', buyerRate: '0' } : { sellerRate: '0.0800', buyerRate: '0' }
    // Round 3 · Stage 5 (ADR-0015): a posted offer carries the seller's ask — the indicative
    // price it was screened at — in the settlement currency; a desk or RFQ offer carries none.
    const ask = rule.price_mode === 'posted' && s.price ? s.price : null
    const facts: CorridorFacts = {
      structure: s.structure,
      listRate: fixed(listS, 10),
      committedRate: fixed(committedS, 10),
      exitCostPerUnit: s.structure === 'take_or_pay' ? (s.exitCostPerUnit ?? null) : null,
      useValuePerUnit: '0.0000000000',
      fees,
    }
    const r = corridorFor(facts)
    const basis: CorridorBasis = {
      kind: 'list_rate_equivalent',
      instrument_list_rate_id: id(`instrument_list_rate:${s.instrument}:${list.ruleRegion}`),
      rate_basis: list.basis,
      list_rate: list.rate,
      list_rate_currency: list.currency,
      observed_at: '2026-08-27T21:00:00.000Z',
      source: list.source,
      derived: list.basis === 'derived' || settlement !== list.currency,
      fx: settlement !== list.currency && fx ? { id: fx.id, rate: fx.rate, rate_date: dateString(fx.rate_date) } : null,
      forecast_as_of: null,
      facts,
      fee_schedule_code: `assignment_${rule.price_mode}`,
      fee_provenance: 'EST',
    }
    const listRateRow = (await sql<{ id: string }[]>`SELECT id::text FROM register.instrument_list_rate WHERE instrument = ${s.instrument}::market.instrument_kind ORDER BY effective_from DESC LIMIT 1`)[0]
    if (listRateRow) basis.instrument_list_rate_id = listRateRow.id

    const corridorComputed = s.state !== 'intake'
    let screen: ReturnType<typeof screenFor> | null = null
    if (s.price && corridorComputed) {
      screen = screenFor(s.price, facts, s.comparator
        ? { kind: 'index', value: s.comparator.value, ref: s.comparator.ref, observedAt: fromEpoch(-1).toISOString() }
        : { kind: 'list_rate_equivalent', value: fixed(listS, 10), ref: basis.instrument_list_rate_id, observedAt: basis.observed_at, derived: basis.derived })
    }
    const screenBasis = screen
      ? { ...Object.fromEntries(Object.entries(screen.screenBasis).map(([k, v]) => [k, typeof v === 'object' && v !== null ? v.toString() : v])), screenedPrice: s.price, screenedAllIn: fixed(screen.allIn, 10), settlementCurrency: settlement, reasonCode: screen.reasonCode ?? null, seriesCode: s.comparator?.ref ?? null }
      : null

    const at = (d: number | undefined) => (d === undefined ? null : fromEpoch(d, -2))
    const expiresOn = dateString(commitment.ends_on)
    const transferBy = s.transferByDays !== undefined ? dateFromEpoch(s.transferByDays) : CHAIN.indexOf(s.state) >= 3 || s.state === 'withdrawn' ? isoMinusDays(expiresOn, rule.consent_cycle_days_p50 ?? 120) : null
    const constraints = { model_lock: commitment.locked_models ?? [], region: rule.region, data_class: rule.data_class, workload_restriction: null }
    const attested = s.days.attested !== undefined

    await sql`
      INSERT INTO market.listing (
        id, tenant_id, commitment_id, instrument_rule_id, state, units, units_available, unit, min_lot, divisible,
        price_mode_at_listing, constraints, economic_structure, committed_rate, committed_rate_currency,
        exit_cost, exit_cost_currency, use_value, remaining_term_days, expires_on, transfer_by, consent_status,
        attestation_strength, attestation_polled_at, seller_kyb_tier, settlement_currency, usd_ref_fx_rate_id, jurisdiction_pair, book,
        corridor_ceiling, corridor_floor, corridor_status, corridor_gap, corridor_reference_basis, corridor_computed_at,
        screen_band, screen_basis, screen_comparator_kind, screen_comparator_ref, screen_ratio, screened_at, seller_floor_price,
        ask, ask_currency,
        intake_at, attested_at, kyb_cleared_at, consent_precheck_at, listed_at, exited_at, exit_reason, created_by)
      VALUES (
        ${listingId}, ${tenantId}, ${commitment.id}, ${rule.id}, ${s.state}::market.listing_state, ${s.units}, ${s.units}, ${rule.unit},
        ${rule.min_lot}, ${rule.divisible && rule.price_mode !== 'desk'}, ${rule.price_mode}::market.price_mode, ${sql.json(constraints as never)},
        ${s.structure}::market.economic_structure, ${commitment.committed_rate}, ${committedCcy},
        ${facts.exitCostPerUnit}, ${facts.exitCostPerUnit ? settlement : null}, 0, ${Math.max(0, diffDays(dateFromEpoch(0), expiresOn))},
        ${expiresOn}, ${transferBy}, ${rule.consent_status}::market.consent_status,
        ${attested ? (s.instrument === 'openai_gc' ? 'strong' : 'strong') : null}::market.attestation_strength, ${attested ? fromEpoch(0, -2) : null},
        'T2', ${settlement}, ${basis.fx?.id ?? null}, ${pair}, ${s.domestic ? 'try_domestic' : 'usd_cross_border'}::market.book,
        ${corridorComputed ? fixed(r.ceiling, 10) : null}, ${corridorComputed ? fixed(r.floor, 10) : null},
        ${corridorComputed ? r.status : null}::market.corridor_status, ${corridorComputed && r.gap ? fixed(r.gap, 10) : null},
        ${corridorComputed ? JSON.stringify(basis) : null}, ${corridorComputed ? at(s.days.intake) : null},
        ${screen ? screen.band : null}::market.screen_band, ${screenBasis ? sql.json(screenBasis as never) : null},
        ${screen ? screen.screenBasis.comparatorKind : null}::market.comparator_kind,
        ${screen && !s.comparator ? basis.instrument_list_rate_id : null}, ${screen ? fixed(screen.ratio, 4) : null},
        ${screen ? fromEpoch(s.screenedDays ?? (s.days.intake ?? 0), -2) : null},
        ${screen && rule.price_mode !== 'posted' ? s.price : null},
        ${ask}, ${ask ? settlement : null},
        ${at(s.days.intake)}, ${at(s.days.attested)}, ${at(s.days.kyb_cleared)}, ${at(s.days.consent_precheck)}, ${at(s.days.listed)},
        ${at(s.days.exited)}, ${s.exitReason ?? null}, ${user(SIGNER[s.org] ?? `${s.org}-owner`)})
      ON CONFLICT (id) DO NOTHING`

    // state events, so the timeline has a history
    const path: { from: State; to: State; day: number }[] = []
    let prev: State = 'intake'
    for (const st of CHAIN.slice(1)) {
      const d = s.days[st as keyof Spec['days']]
      if (d === undefined) continue
      path.push({ from: prev, to: st, day: d })
      prev = st
    }
    if (s.days.exited !== undefined) path.push({ from: prev, to: s.state, day: s.days.exited })
    for (const [i, e] of path.entries()) {
      await sql`
        INSERT INTO market.listing_state_event (id, listing_id, from_state, to_state, at, actor, guard_results, note)
        VALUES (${id(`listing_state_event:${s.key}:${i}`)}, ${listingId}, ${e.from}::market.listing_state, ${e.to}::market.listing_state,
                ${fromEpoch(e.day, -2 + i * 0.1)}, ${user(SIGNER[s.org] ?? `${s.org}-owner`)}, ${sql.json({ seeded: true } as never)}, 'seed')
        ON CONFLICT (id) DO NOTHING`
    }

    // the attestation poll, fresh for every live listing past intake
    if (attested) {
      await sql`
        INSERT INTO market.attestation_poll (id, listing_id, polled_at, strength, remaining_units, result, raw)
        VALUES (${id(`attestation_poll:${s.key}`)}, ${listingId}, ${fromEpoch(0, -2)}, 'strong', ${arms.find((x) => x.ref === commitment.id)?.remaining ?? null}, 'ok',
                ${sql.json({ seeded: true, status: 'active' } as never)})
        ON CONFLICT (id) DO NOTHING`
    }

    // the declaration (every listing: the wizard writes it at step 3)
    const signer = SIGNER[s.org] ?? `${s.org}-owner`
    const declBody = { document: 'source_of_inventory_declaration', rule: '08 §2.3', listing_id: listingId, commitment_id: commitment.id, instrument: s.instrument, channel: 'direct_provider', answers: { promotionalAny: false, grantedAny: false, thirdPartyAcquired: false, fromCreditBroker: false, noDispute: true, agreementPermitsDelivery: true, notEncumbered: true }, ...(s.note ? { note: s.note } : {}), signed_by: user(signer), signed_at: fromEpoch(s.days.intake ?? 0, -1).toISOString() }
    const declDoc = await putDocument(sql, a, tenantId, user(signer), 'provenance_declaration', `listing/${listingId}/provenance-declaration`, declBody, id(`document:provenance_declaration:${s.key}`), s.days.intake ?? 0)
    await sql`
      INSERT INTO compliance.provenance_declaration (id, tenant_id, listing_id, signed_by, signed_at, acquisition_date, channel, counterparty,
        promotional_any, granted_any, third_party_acquired, from_credit_broker, no_dispute, agreement_permits_delivery, not_encumbered, note, document_id, retain_until)
      VALUES (${id(`declaration:${s.key}`)}, ${tenantId}, ${listingId}, ${user(signer)}, ${fromEpoch(s.days.intake ?? 0, -1)}, ${dateFromEpoch(-250)},
        'direct_provider', null, false, false, false, false, true, true, true, ${s.note ?? null}, ${declDoc}, ${dateFromEpoch(365 * 8)})
      ON CONFLICT (id) DO NOTHING`
    {
      // signed through Esign like the wizard's step 3 (a one-party envelope over the document's sha256)
      const declSha = sha256(canonicalJson(declBody as never))
      const { envelopeId } = await a.esign.createEnvelope({ title: `provenance_declaration · ${listingId}`, sha256: declSha, signers: [{ userId: user(signer), name: signer, email: `${signer}@${s.org}.example`, role: 'signer' }] })
      // The first-party signature (lane L5): the seeded person's own act, with no session behind it (no network, user
      // agent or session hash), its `esign.sign` audit row written first like any other.
      await a.esign.sign(envelopeId, await signingActOf({ userId: user(signer), organizationId: tenantId }, 'signer', { documentSha256: declSha, userAgent: null }))
    }

    // the signed seller slice schedule, for everything past intake
    if (attested) {
      // What stood behind the offer (0402: derived by the database at INSERT, frozen after).
      const check = (await sql<{ commitment_check: string }[]>`SELECT commitment_check FROM market.listing WHERE id = ${listingId}`)[0]?.commitment_check ?? null
      // The signed offer carries its price mode and — on a posted offer — the ask the buyers see,
      // as the wizard's `signOfferStep` writes it: the proof pack checks the trade price against it.
      const schedule = { document: 'seller_slice_schedule', rule: '20 §2; 20 §9', listing_id: listingId, seller_tenant_id: tenantId, commitment_id: commitment.id, instrument: s.instrument, unit: rule.unit, units: s.units, economic_structure: s.structure, price_mode: rule.price_mode, ask, ask_currency: ask ? settlement : null, settlement_currency: settlement, jurisdiction_pair: pair, delivery_basis: 'immediate', corridor: { ceiling: fixed(r.ceiling, 10), floor: fixed(r.floor, 10), status: r.status }, commitment_check: check, signed_by: user(signer), signed_at: fromEpoch(s.days.intake ?? 0).toISOString() }
      await putDocument(sql, a, tenantId, user(signer), 'seller_slice_schedule', `listing/${listingId}/seller-schedule`, schedule, id(`document:seller_slice_schedule:${s.key}`), s.days.intake ?? 0)
      const sha = sha256(canonicalJson(schedule as never))
      const { envelopeId } = await a.esign.createEnvelope({ title: `seller_slice_schedule · ${listingId}`, sha256: sha, signers: [{ userId: user(signer), name: signer, email: `${signer}@${s.org}.example`, role: 'signer' }] })
      await a.esign.sign(envelopeId, await signingActOf({ userId: user(signer), organizationId: tenantId }, 'signer', { documentSha256: sha, userAgent: null }))
    }
    written++
  }

  // ── the tripwire, once, so the pressure is visible from day one (20 §10) ────────────
  await sql`
    INSERT INTO market.future_delivery_request_log (id, tenant_id, requested_on, surface, note, at)
    VALUES (${id('future_delivery_request_log:northwind:seed')}, ${id('tenant:northwind')}, ${dateFromEpoch(109)}, 'market.listing_wizard',
            'delivery start requested on the listing wizard; refused — the market is spot (20 §10)', ${fromEpoch(-4, 1)})
    ON CONFLICT (id) DO NOTHING`

  log(`  market-seller: ${written} listings (Northwind listed, Anadolu Enerji kyb_cleared), tripwire row`)
}

async function putDocument(
  sql: SeedContext['sql'],
  a: Awaited<ReturnType<typeof adapters>>,
  tenantId: string,
  userId: string,
  kind: string,
  key: string,
  body: unknown,
  docId: string,
  day: number,
): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(body as never))
  const put = await a.blobs.put(key, bytes, 'application/json')
  await sql`
    INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
    VALUES (${docId}, ${tenantId}, ${kind}, ${put.storageKey}, ${put.sha256}, ${put.byteSize}, 'application/json', ${userId}, ${fromEpoch(day)})
    ON CONFLICT (id) DO NOTHING`
  return docId
}

function isoMinusDays(iso: string, days: number): string {
  return addDaysToDate(iso, -days)
}

function dateString(v: Date | string): string {
  return typeof v === 'string' ? v.slice(0, 10) : v.toISOString().slice(0, 10)
}
