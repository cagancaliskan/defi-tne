/* Reference data: the rows every other seed file and every page depends on, none of which
   belong to a tenant.

   The rule from CLAUDE.md is the one that shaped this file: **never invent a figure.**
   Where the corpus or the website's captures give a number, it is here with its source.
   Where they do not, the row is tagged `[EST]` in `source_uri` so it is visible on the
   page as an estimate rather than passing as a measurement. P1's report lists every one. */
import { Decimal, dec } from '@/domain/decimal'
import type { SeedContext } from './index'
import { dateFromEpoch, datesBetween, fromEpoch, offsetOfDate } from './scenario'
import { id } from './ids'

/* ── the six instruments (plan §Seed; 19 §2/§5; integrity.md §5 choice 17) ───────────── */
/* Price modes (Round 3 · Stage 5, founder 9 Oct 2026; ADR-0015 — overrides corpus 20 §4's
   graduation thresholds): every instrument a seller can offer is POSTED — the buyer presses Buy at
   the seller's ask — except `openai_gc`, which stays `rfq` (Ask for prices and a posted ask cannot
   share one instrument rule: createMatch's quote rule binds an RFQ quote to an `rfq` listing), and
   `bedrock_pt`, which stays `desk`: the provider refused transfer in writing, so nothing on it is
   offered at all and the desk mode is the record of that refusal, not a market. A later mode
   change goes through the admin path (SEC-041: the old rule row is closed and a successor opened,
   so a deal in flight keeps the mode it was listed under). A seeded database keeps the modes it
   was seeded with (`ON CONFLICT DO NOTHING`): `pnpm db:reset` reseeds them. */
const INSTRUMENTS = [
  {
    key: 'azure_ptu',
    provider: 'azure_foundry',
    instrument: 'azure_ptu',
    region: 'westeurope',
    dataClass: 'D2',
    priceMode: 'posted',
    depth: 'consented',
    consentStatus: 'obtainable',
    refusedInWriting: false,
    unit: 'PTU-month',
    divisible: false,
    buyerGuarantee: false,
    minLot: '1.000000',
    note: 'Azure reservation exchange exists and consent is obtainable (19 §5)',
  },
  {
    key: 'openai_gc',
    provider: 'openai',
    instrument: 'openai_gc',
    region: 'us-east',
    dataClass: 'D2',
    priceMode: 'rfq',
    depth: 'consented',
    consentStatus: 'obtainable',
    refusedInWriting: false,
    unit: 'USD',
    divisible: true,
    buyerGuarantee: false,
    minLot: '10000.000000',
    note: 'Past the RFQ thresholds (20 §4): ≥10 attested listings and ≥5 active buyers',
  },
  {
    key: 'neocloud_top',
    provider: 'together',
    instrument: 'neocloud_top',
    region: 'us-east',
    dataClass: 'D2',
    priceMode: 'posted',
    depth: 'consented',
    consentStatus: 'unknown',
    refusedInWriting: false,
    unit: 'GPU-hour',
    divisible: false,
    buyerGuarantee: false,
    minLot: '1.000000',
    note: 'Nebius-class reserved capacity; consent practice not yet observed',
  },
  {
    key: 'vertex_gsu',
    provider: 'google_vertex',
    instrument: 'vertex_gsu',
    region: 'us-central1',
    dataClass: 'D2',
    priceMode: 'posted',
    depth: 'consented',
    consentStatus: 'obtainable',
    refusedInWriting: false,
    unit: 'GSU-month',
    divisible: false,
    buyerGuarantee: false,
    minLot: '1.000000',
    note: 'Scope change is the usual play before reassignment (runbook (c) step 5)',
  },
  {
    key: 'bedrock_pt',
    provider: 'aws_bedrock',
    instrument: 'bedrock_pt',
    region: 'us-east-1',
    dataClass: 'D2',
    priceMode: 'desk',
    depth: 'consented',
    consentStatus: 'unknown',
    refusedInWriting: true,
    unit: 'PTU-month',
    divisible: false,
    buyerGuarantee: false,
    minLot: '1.000000',
    note: 'Refused in writing (19 §2): transfer of provisioned throughput was banned in June 2025',
  },
  {
    key: 'anthropic_pt',
    provider: 'anthropic',
    instrument: 'anthropic_pt',
    region: 'global',
    dataClass: 'D2',
    priceMode: 'posted',
    depth: 'consented',
    consentStatus: 'unknown',
    refusedInWriting: false,
    unit: 'USD',
    divisible: false,
    buyerGuarantee: false,
    minLot: '25000.000000',
    note: 'Consent practice unknown; the desk asks and records the answer (19 §5)',
  },
] as const

/* ── the H100 on-demand capture (website data/h100-posted-2026-08.json, 27 Aug 2026) ──
   Eleven sellers publish a rate; three quote only. The list rate the corridor uses for
   `neocloud_top` is the median of the per-GPU-hour rates, which is why it is recorded
   with rate_basis 'derived' and the dataset as its source. */
const H100_CAPTURE = {
  capturedAt: '2026-08-27T21:00:00Z',
  sourceUri: 'https://github.com/…/website/data/h100-posted-2026-08.json (captured 27 Aug 2026; evidence under data/evidence/2026-08-27/)',
  rows: [
    { seller: 'Amazon Web Services', sku: 'p5.48xlarge', perGpuHour: '6.8800000000', url: 'https://aws.amazon.com/ec2/pricing/on-demand/' },
    { seller: 'Microsoft Azure', sku: 'Standard_ND96isr_H100_v5', perGpuHour: '12.2900000000', url: 'https://prices.azure.com/api/retail/prices' },
    { seller: 'Oracle Cloud Infrastructure', sku: 'BM.GPU.H100.8', perGpuHour: '10.0000000000', url: 'https://www.oracle.com/cloud/price-list/' },
    { seller: 'CoreWeave', sku: 'NVIDIA HGX H100', perGpuHour: '6.1550000000', url: 'https://www.coreweave.com/pricing' },
    { seller: 'Lambda', sku: 'NVIDIA H100 SXM, 8x', perGpuHour: '3.9900000000', url: 'https://lambda.ai/pricing' },
    { seller: 'Nebius', sku: 'NVIDIA HGX H100', perGpuHour: '3.8500000000', url: 'https://nebius.com/prices' },
    { seller: 'Crusoe', sku: 'NVIDIA H100 80GB HGX', perGpuHour: '3.9000000000', url: 'https://crusoe.ai/cloud/pricing/' },
    { seller: 'Together AI', sku: 'NVIDIA HGX H100', perGpuHour: '3.9900000000', url: 'https://www.together.ai/pricing' },
    { seller: 'RunPod', sku: 'H100 SXM', perGpuHour: '3.2900000000', url: 'https://www.runpod.io/pricing' },
    { seller: 'Verda (formerly DataCrunch)', sku: '1x H100 SXM5 80GB', perGpuHour: '3.2500000000', url: 'https://verda.com/pricing' },
    { seller: 'Hyperstack', sku: 'NVIDIA H100 SXM', perGpuHour: '3.2000000000', url: 'https://www.hyperstack.cloud/gpu-pricing' },
  ],
}

/* ── the one posted token-rate move the corpus actually gives (plan §Seed, ADR-20) ────
   Sonnet-family list rates step from $2/$10 to $3/$15 per million tokens on 1 Sep 2026.
   Everything else in a token price list would be a number nobody sourced, so it is not
   here: the pages render the em dash instead. */
const SONNET_MOVE = [
  { model: 'claude-sonnet-4-5', from: '2026-01-01T00:00:00Z', to: '2026-09-01T00:00:00Z', input: '2.0000000000', output: '10.0000000000' },
  { model: 'claude-sonnet-4-5', from: '2026-09-01T00:00:00Z', to: null, input: '3.0000000000', output: '15.0000000000' },
]

/* ── the static grade map (16 §6.1). The bands are the corpus's; the assignment of ~40
   public model slugs to them is P1's, tagged [EST] and replaceable in one place. ─────── */
const GRADE_MAP: [string, 'G1' | 'G2' | 'G3' | 'G4', string][] = [
  ['claude-opus-4-1', 'G1', 'anthropic'], ['claude-opus-4-5', 'G1', 'anthropic'],
  ['claude-sonnet-4-5', 'G2', 'anthropic'], ['claude-sonnet-4', 'G2', 'anthropic'],
  ['claude-haiku-4-5', 'G3', 'anthropic'], ['claude-haiku-3-5', 'G4', 'anthropic'],
  ['gpt-5', 'G1', 'openai'], ['gpt-5-pro', 'G1', 'openai'], ['gpt-5-mini', 'G3', 'openai'],
  ['gpt-5-nano', 'G4', 'openai'], ['gpt-4-1', 'G2', 'openai'], ['gpt-4-1-mini', 'G3', 'openai'],
  ['o4-mini', 'G2', 'openai'], ['o3', 'G1', 'openai'], ['o3-mini', 'G3', 'openai'],
  ['gemini-2-5-pro', 'G1', 'google_vertex'], ['gemini-2-5-flash', 'G3', 'google_vertex'],
  ['gemini-2-5-flash-lite', 'G4', 'google_vertex'], ['gemini-2-0-flash', 'G3', 'google_vertex'],
  ['llama-4-maverick', 'G2', 'aws_bedrock'], ['llama-4-scout', 'G3', 'aws_bedrock'],
  ['llama-3-3-70b', 'G3', 'together'], ['llama-3-1-405b', 'G2', 'together'],
  ['llama-3-1-8b', 'G4', 'together'], ['mistral-large-2', 'G2', 'mistral'],
  ['mistral-small-3', 'G3', 'mistral'], ['ministral-8b', 'G4', 'mistral'],
  ['codestral', 'G3', 'mistral'], ['deepseek-v3', 'G2', 'deepseek'],
  ['deepseek-r1', 'G1', 'deepseek'], ['deepseek-chat', 'G3', 'deepseek'],
  ['qwen-3-235b', 'G2', 'together'], ['qwen-3-32b', 'G3', 'together'],
  ['kimi-k2', 'G2', 'together'], ['glm-4-6', 'G2', 'together'],
  ['gpt-oss-120b', 'G3', 'groq'], ['gpt-oss-20b', 'G4', 'groq'],
  ['llama-3-3-70b-versatile', 'G3', 'groq'], ['whisper-large-v3', 'G4', 'groq'],
  ['nova-pro', 'G2', 'aws_bedrock'], ['nova-lite', 'G3', 'aws_bedrock'], ['nova-micro', 'G4', 'aws_bedrock'],
]

export const SEED_NAME = 'reference'

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log, rng } = ctx
  /* SEED_SCENARIO=production (Round 4 · Part 3, lane L8): only what is CITED. The instrument rules, the list rates with
     a source (the H100 median and the two definitional dollar units), the posted Sonnet move, the licence tiers. Not
     the `[EST]` list rates, not the `[EST]` grade map and not the synthetic USD/TRY walk: a live venue renders the em
     dash until a person or the FX job (`fx_ingest`, 0210) supplies a figure someone can name (CLAUDE.md rule 2). */
  const production = ctx.scenario === 'production'

  // ── instrument rules ────────────────────────────────────────────────────────────────
  for (const i of INSTRUMENTS) {
    await sql`
      INSERT INTO market.instrument_rule (
        id, provider, instrument, region, data_class, price_mode, market_form, integration_depth,
        consent_status, refused_in_writing, min_lot, unit, divisible, buyer_guarantee,
        consent_cycle_days_p50, effective_from
      ) VALUES (
        ${id(`instrument_rule:${i.key}`)}, ${i.provider}::register.provider_kind,
        ${i.instrument}::market.instrument_kind, ${i.region}, ${i.dataClass},
        ${i.priceMode}::market.price_mode, 'assignment', ${i.depth}::market.integration_depth,
        ${i.consentStatus}::market.consent_status, ${i.refusedInWriting}, ${i.minLot}, ${i.unit},
        ${i.divisible}, ${i.buyerGuarantee},
        ${i.key === 'azure_ptu' ? 21 : null},
        ${fromEpoch(-365)}
      )
      ON CONFLICT (id) DO NOTHING
    `
  }
  log(`  reference: ${INSTRUMENTS.length} instrument rules`)

  // ── the list rate per instrument ────────────────────────────────────────────────────
  // neocloud_top is the median of the eleven captured on-demand rates; the others carry no
  // published list rate in the corpus, so they are seeded [EST] and say so on the page.
  const sorted = H100_CAPTURE.rows.map((r) => dec(r.perGpuHour)).sort((a, b) => a.comparedTo(b))
  const median = sorted[Math.floor(sorted.length / 2)].toDP(10, Decimal.ROUND_HALF_EVEN).toString()

  const listRates: { instrument: string; region: string; unit: string; rate: string; basis: 'list' | 'derived'; source: string }[] = [
    {
      instrument: 'neocloud_top',
      region: 'us-east',
      unit: 'GPU-hour',
      rate: median,
      basis: 'derived',
      source: `median of 11 published on-demand H100 SXM rates · ${H100_CAPTURE.sourceUri}`,
    },
    { instrument: 'azure_ptu', region: 'westeurope', unit: 'PTU-month', rate: '150.0000000000', basis: 'derived', source: '[EST] no published Azure PTU list rate in the corpus; seeded so the corridor has a comparator — replace with a capture' },
    { instrument: 'openai_gc', region: 'us-east', unit: 'USD', rate: '1.0000000000', basis: 'list', source: 'A Global Commit is denominated in dollars: one unit is one dollar of commitment (20 §2)' },
    { instrument: 'vertex_gsu', region: 'us-central1', unit: 'GSU-month', rate: '130.0000000000', basis: 'derived', source: '[EST] no published GSU list rate in the corpus; seeded so the corridor has a comparator' },
    { instrument: 'anthropic_pt', region: 'global', unit: 'USD', rate: '1.0000000000', basis: 'list', source: 'A spend minimum is denominated in dollars (20 §2)' },
    { instrument: 'bedrock_pt', region: 'us-east-1', unit: 'PTU-month', rate: '110.0000000000', basis: 'derived', source: '[EST] refused in writing, so never listable — the rate exists only so the refusal page can show what it would have compared against' },
  ]

  const seededRates = production ? listRates.filter((r) => !r.source.startsWith('[EST]')) : listRates
  for (const r of seededRates) {
    await sql`
      INSERT INTO register.instrument_list_rate (id, instrument, region, data_class, unit, rate, currency, rate_basis, source_uri, observed_at, effective_from)
      VALUES (${id(`instrument_list_rate:${r.instrument}`)}, ${r.instrument}::market.instrument_kind, ${r.region}, 'D2',
              ${r.unit}, ${r.rate}, 'USD', ${r.basis}::register.rate_basis, ${r.source},
              ${H100_CAPTURE.capturedAt}, ${H100_CAPTURE.capturedAt})
      ON CONFLICT (id) DO NOTHING
    `
  }
  log(production
    ? `  reference: ${seededRates.length} cited instrument list rates (the [EST] ones are not seeded in production)`
    : `  reference: ${listRates.length} instrument list rates (1 captured, 4 [EST], 1 definitional)`)

  // ── posted token rates ──────────────────────────────────────────────────────────────
  let pricePoints = 0
  for (const m of SONNET_MOVE) {
    for (const [cls, rate] of [
      ['input_uncached', m.input],
      ['output_visible', m.output],
    ] as const) {
      await sql`
        INSERT INTO register.price_point (id, provider, model, class, region, unit, rate, currency, rate_basis, source_uri, observed_at, effective_from, effective_to)
        VALUES (${id(`price_point:${m.model}:${cls}:${m.from}`)}, 'anthropic', ${m.model}, ${cls}::register.billing_class,
                'global', '$/M dTok', ${rate}, 'USD', 'list',
                'plan §Seed / ADR-20 — the Sonnet-family list move of 1 Sep 2026 ($2/$10 → $3/$15 per million tokens)',
                ${m.from}, ${m.from}, ${m.to})
        ON CONFLICT (id) DO NOTHING
      `
      pricePoints++
    }
  }
  log(`  reference: ${pricePoints} posted price points (the corpus gives no other token list rates; see P1's report)`)

  // ── the grade map ───────────────────────────────────────────────────────────────────
  for (const [slug, grade, provider] of production ? [] : GRADE_MAP) {
    await sql`
      INSERT INTO register.model_grade_map (model_slug, grade, provider, source_uri, effective_from)
      VALUES (${slug}, ${grade}, ${provider}::register.provider_kind,
              '[EST] 16 §6.1 defines the four grade bands; the assignment of public model slugs to them is the seed''s',
              ${dateFromEpoch(-365)})
      ON CONFLICT (model_slug) DO NOTHING
    `
  }
  log(production ? '  reference: no model grades (the assignment is [EST]; not seeded in production)' : `  reference: ${GRADE_MAP.length} model grades ([EST] assignment, 16 §6.1 bands)`)

  // ── daily USD/TRY, 2025-09-01 → the epoch ───────────────────────────────────────────
  // [EST]: the corpus carries no FX series. A deterministic random walk from the seed PRNG, tagged
  // `seed:synthetic` (0210: in `source` and in `policy`), so every figure derived from it renders as an estimate and the
  // real FX adapter (adapters/real/fx) never answers from it.
  const firstOffset = offsetOfDate('2025-09-01T00:00:00Z')
  if (production) log('  reference: no synthetic USD/TRY (production takes its rates from fx_ingest, 0210)')
  let tryRate = dec('41.5')
  const fxDates = production ? [] : datesBetween(firstOffset, 0)
  const fxValues: [string, string][] = []
  for (const d of fxDates) {
    // A deterministic random walk, carried in Decimal so the stored rate is exactly the
    // rate every downstream figure divides by.
    tryRate = tryRate.times(dec('1').plus(dec(String(rng.next() - 0.45)).times('0.004')))
    fxValues.push([d, tryRate.toDP(10, Decimal.ROUND_HALF_EVEN).toString()])
  }
  for (const [d, r] of fxValues) {
    await sql`
      INSERT INTO register.fx_rate (id, base, quote, rate_date, rate, source, policy)
      VALUES (${id(`fx:USD:TRY:${d}`)}, 'USD', 'TRY', ${d}, ${r}, 'seed:synthetic [EST] — the corpus carries no FX series; deterministic from SEED_RNG', 'seed:synthetic')
      ON CONFLICT (base, quote, rate_date) DO NOTHING
    `
  }
  if (!production) log(`  reference: ${fxValues.length} daily USD/TRY rates ([EST], deterministic)`)

  // ── licence tiers (04 §8.5) ─────────────────────────────────────────────────────────
  const licences = [
    { kind: 'free_headline', amount: '0.000000', period: 'day', perContract: null, note: 'the current-day headline, free' },
    { kind: 'terminal', amount: '1400.000000', period: 'month', perContract: null, note: 'per seat' },
    { kind: 'feed', amount: '45000.000000', period: 'year', perContract: null, note: null },
    { kind: 'redistribution', amount: '180000.000000', period: 'year', perContract: null, note: null },
    { kind: 'settlement', amount: '420000.000000', period: 'year', perContract: '0.035000', note: 'plus $0.035 per contract' },
  ] as const
  for (const l of licences) {
    await sql`
      INSERT INTO index.licence (id, tenant_id, kind, price_amount, currency, period, per_contract_amount, active)
      VALUES (${id(`licence:tier:${l.kind}`)}, NULL, ${l.kind}::index.licence_tier, ${l.amount}, 'USD', ${l.period}, ${l.perContract}, true)
      ON CONFLICT (id) DO NOTHING
    `
  }
  log(`  reference: ${licences.length} licence tiers (04 §8.5)`)
}
