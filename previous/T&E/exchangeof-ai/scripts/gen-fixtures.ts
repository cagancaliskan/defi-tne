#!/usr/bin/env tsx
/* `pnpm tsx scripts/gen-fixtures.ts` — write `adapters/fixtures/<provider>/<tenant>.csv`
   and `<tenant>.invoices.json` for every tenant in the fixture manifest.
   Owner P4a. Corpus: 16 §5.2 (the canonical row), PRD §2.2.1 (what each connector exposes
   and hides), §2.2.2 (restatement, GCP not backfilled), §2.3.1 (the cache-read and batch
   multipliers), Invariant 22 (recon bands 0.5% / 2%); plan Seed section (the tenants).

   Three properties, and every one of them is load-bearing:

     1. DETERMINISTIC. A seeded PRNG (`SEED_RNG`), no wall clock, no `Date.now()`. Running
        this twice produces byte-identical files; that is why they are committed, and why
        the walkthrough can narrate a number and have it still be true next week.
     2. SHAPED, not random. Weekly seasonality (weekends are quiet), one launch spike, six
        missing Azure days for Northwind, a restated month, a late-enabled GCP export. Each
        of those exists because a page has to render it.
     3. RECONCILING TO A TARGET. The stated invoice total for the closed month is written so
        that (connector total − stated) / stated is EXACTLY the tenant's `reconDelta` — the
        pass / warn / block exhibits of Invariant 22 are constructed, not hoped for.

   The per-class unit rates below are synthetic fixture inputs, not corpus prices: the only
   cited ratios are the cache-read 0.1x and batch 0.5x multipliers of PRD §2.3.1. The seed's
   real `price_point` rows come from the website's cited captures (critic G49), not here. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Decimal } from '../domain/decimal'
import { FIXTURE_HEADER, FIXTURE_TENANTS, closedMonthOf, statedTotals, type FixtureTenant } from '../adapters/fixtures'
import { PROVIDER_ADAPTERS, type ConnectedProvider } from '../adapters/shared/providers'

// ── the clock, from the environment, never from the machine ───────────────────────────
const EPOCH = process.env.CLOCK_EPOCH ?? '2026-09-14T09:00:00Z'
const TODAY = EPOCH.slice(0, 10)
/** The last complete month before the epoch: the "closed month" every report reconciles.
 *  The reader re-dates the files by the seed's anchor and recomputes the totals with the same
 *  `statedTotals` against the same `closedMonthOf` — so keep this the default epoch
 *  (`FIXTURE_EPOCH_DATE`, 2026-09-14) when regenerating the committed files. */
const CLOSED_MONTH = closedMonthOf(TODAY)

const SEED = parseInt(process.env.SEED_RNG ?? '20260914', 10)
const OUT = join(process.cwd(), 'adapters', 'fixtures')

// ── seeded PRNG (mulberry32) ──────────────────────────────────────────────────────────
function prng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A stream seeded by the run seed AND the pair, so adding a tenant does not move another
 *  tenant's numbers. */
function streamFor(provider: string, slug: string): () => number {
  let h = SEED >>> 0
  for (const ch of `${provider}/${slug}`) h = (Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0) >>> 0
  return prng(h)
}

// ── dates ─────────────────────────────────────────────────────────────────────────────
const DAY = 86_400_000

function dayIndex(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map((s) => parseInt(s, 10))
  return Date.UTC(y, m - 1, d) / DAY
}

function isoOfDay(index: number): string {
  const ms = index * DAY
  const y = new Date(ms).getUTCFullYear()
  const mo = new Date(ms).getUTCMonth() + 1
  const d = new Date(ms).getUTCDate()
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function weekdayOf(index: number): number {
  // 1970-01-01 was a Thursday (isodow 4).
  return ((index % 7) + 7 + 3) % 7 // 0 = Monday … 6 = Sunday
}

// ── what each connector reports ───────────────────────────────────────────────────────
interface ClassSpec {
  billingClass: string
  unit: string
  /** Fixture unit rate per unit of quantity, as a decimal string. [EST] — synthetic. */
  rate: string
  /** Expected quantity on a busy weekday, before seasonality. */
  base: number
  /** Emit on 1 day in `every` (1 = daily). Keeps the exotic classes rare but present. */
  every: number
}

interface ProviderSpec {
  provider: ConnectedProvider
  providerKind: string
  servedProvider?: string
  models: string[]
  region: string
  classes: ClassSpec[]
}

/* Rates: `input_cache_read` is 0.1x the uncached input rate and `input_cache_write_1h` is
   2x the 5m write — the only two multipliers taken from the corpus (PRD §2.3.1). Every
   other number in this table is a synthetic fixture input. */
const PROVIDERS: Record<ConnectedProvider, ProviderSpec> = {
  anthropic: {
    provider: 'anthropic', providerKind: 'anthropic', region: 'us-east',
    models: ['claude-sonnet-4-5', 'claude-haiku-4-5'],
    classes: [
      { billingClass: 'input_uncached', unit: 'token', rate: '0.000003', base: 42_000_000, every: 1 },
      { billingClass: 'input_cache_write_5m', unit: 'token', rate: '0.00000375', base: 6_400_000, every: 1 },
      { billingClass: 'input_cache_write_1h', unit: 'token', rate: '0.0000075', base: 1_100_000, every: 2 },
      { billingClass: 'input_cache_read', unit: 'token', rate: '0.0000003', base: 88_000_000, every: 1 },
      { billingClass: 'output_visible', unit: 'token', rate: '0.000015', base: 5_600_000, every: 1 },
      { billingClass: 'output_reasoning', unit: 'token', rate: '0.000015', base: 2_100_000, every: 1 },
      { billingClass: 'tool_call_metered', unit: 'request', rate: '0.004', base: 1_900, every: 3 },
    ],
  },
  openai: {
    provider: 'openai', providerKind: 'openai', region: 'us-east',
    models: ['gpt-5.6', 'text-embedding-3-large'],
    classes: [
      { billingClass: 'input_uncached', unit: 'token', rate: '0.0000025', base: 36_000_000, every: 1 },
      { billingClass: 'input_cache_read', unit: 'token', rate: '0.00000025', base: 61_000_000, every: 1 },
      { billingClass: 'output_visible', unit: 'token', rate: '0.00001', base: 4_800_000, every: 1 },
      { billingClass: 'output_reasoning', unit: 'token', rate: '0.00001', base: 3_400_000, every: 1 },
      { billingClass: 'embedding_input', unit: 'token', rate: '0.00000013', base: 24_000_000, every: 2 },
      { billingClass: 'image_input', unit: 'request', rate: '0.008', base: 640, every: 3 },
      { billingClass: 'audio_second', unit: 'second', rate: '0.0011', base: 5_400, every: 4 },
    ],
  },
  azure_foundry: {
    provider: 'azure_foundry', providerKind: 'azure_foundry', region: 'westeurope',
    models: ['gpt-5.6-ptu', 'gpt-5.6-mini'],
    classes: [
      { billingClass: 'container_hour', unit: 'hour', rate: '2.15', base: 420, every: 1 },
      { billingClass: 'input_uncached', unit: 'token', rate: '0.0000025', base: 29_000_000, every: 1 },
      { billingClass: 'input_cache_read', unit: 'token', rate: '0.00000025', base: 44_000_000, every: 1 },
      { billingClass: 'output_visible', unit: 'token', rate: '0.00001', base: 3_900_000, every: 1 },
    ],
  },
  aws_bedrock: {
    provider: 'aws_bedrock', providerKind: 'aws_bedrock', servedProvider: 'anthropic', region: 'us-east-1',
    models: ['anthropic.claude-sonnet-4-5-v1:0'],
    classes: [
      // Bedrock Provisioned Throughput bills hourly regardless of use (PRD §2.2.1) — the
      // charge is present, the utilization is not. `unmeasurable` downstream.
      { billingClass: 'container_hour', unit: 'hour', rate: '39.6', base: 24, every: 1 },
      { billingClass: 'input_uncached', unit: 'token', rate: '0.000003', base: 8_200_000, every: 1 },
      { billingClass: 'output_visible', unit: 'token', rate: '0.000015', base: 1_100_000, every: 1 },
    ],
  },
  google_vertex: {
    provider: 'google_vertex', providerKind: 'google_vertex', region: 'europe-west4',
    models: ['gemini-3.1-pro'],
    classes: [
      { billingClass: 'container_hour', unit: 'hour', rate: '5.4', base: 168, every: 1 },
      { billingClass: 'input_uncached', unit: 'token', rate: '0.00000125', base: 17_000_000, every: 1 },
      { billingClass: 'output_visible', unit: 'token', rate: '0.00001', base: 2_300_000, every: 1 },
      { billingClass: 'embedding_input', unit: 'token', rate: '0.0000001', base: 9_000_000, every: 3 },
    ],
  },
}

const PROJECTS = ['core-platform', 'research', 'support-copilot']

/** Monday-heavy, weekend-quiet: the shape every usage chart in the product shows. */
const WEEKDAY_FACTOR = [1.0, 1.06, 1.04, 1.0, 0.92, 0.38, 0.31]

// ── the exhibits the pages need ───────────────────────────────────────────────────────
/** Northwind's six missing Azure days (plan Seed; PRD §2.10 completeness). */
const MISSING_AZURE_DAYS = ['2026-06-11', '2026-06-12', '2026-06-13', '2026-06-14', '2026-06-15', '2026-06-16']
/** The month Azure restated for Northwind (PRD §2.2.2): its lines carry statement_version
 *  2 and the file carries a `restatement` marker row, so `fetchWindow` reports the higher
 *  statement version for that window and the ingest's idempotency key changes with it.
 *  One pair only — a restatement everywhere would make the exhibit invisible. */
const RESTATED_MONTH = '2026-07'
const RESTATED_PAIR = { slug: 'northwind', provider: 'azure_foundry' as ConnectedProvider }
/** Days before the end of history when seller-02 turned the GCP detailed export on. */
const GCP_ENABLED_DAYS_BEFORE_END = 118

interface Row {
  occurredAt: string
  provider: string
  servedProvider: string
  model: string
  billingClass: string
  quantity: string
  quantityUnit: string
  quantityReference: string
  cost: string
  currency: string
  region: string
  sourceLineId: string
  statementVersion: number
  projectRef: string
  marker: string
}

function generatePair(tenant: FixtureTenant, provider: ConnectedProvider): { rows: Row[]; earliestAvailable: string | null } {
  const spec = PROVIDERS[provider]
  const rnd = streamFor(provider, tenant.slug)
  const endDay = dayIndex(TODAY) - 1 // history ends yesterday: today is not yet invoiced
  let startDay = endDay - tenant.historyDays + 1

  let earliestAvailable: string | null = null
  if (provider === 'google_vertex') {
    // PRD §2.2.1: the GCP detailed export is not backfilled — data starts the day it was
    // enabled, and the connect flow has to say so.
    startDay = endDay - GCP_ENABLED_DAYS_BEFORE_END + 1
    earliestAvailable = isoOfDay(startDay)
  }

  const spikeStart = startDay + Math.floor((endDay - startDay) * 0.62)
  const rows: Row[] = []
  let line = 0

  for (let d = startDay; d <= endDay; d++) {
    const date = isoOfDay(d)
    if (tenant.slug === 'northwind' && provider === 'azure_foundry' && MISSING_AZURE_DAYS.includes(date)) continue

    const seasonal = WEEKDAY_FACTOR[weekdayOf(d)]
    const drift = 1 + ((d - startDay) / Math.max(1, endDay - startDay)) * 0.34 // the book grows
    const spike = d >= spikeStart && d < spikeStart + 5 ? 2.45 : 1
    const month = date.slice(0, 7)
    const restates = tenant.slug === RESTATED_PAIR.slug && provider === RESTATED_PAIR.provider
    const statementVersion = restates && month === RESTATED_MONTH ? 2 : 1

    for (const cls of spec.classes) {
      if (cls.every > 1 && (d - startDay) % cls.every !== 0) continue
      const jitter = 0.82 + rnd() * 0.36
      const model = spec.models[Math.floor(rnd() * spec.models.length)]
      const projectRef = PROJECTS[(d + cls.billingClass.length) % PROJECTS.length]
      const qtyRaw = cls.base * seasonal * drift * spike * jitter
      const quantity = cls.unit === 'token' ? new Decimal(Math.round(qtyRaw)) : new Decimal(qtyRaw).toDP(4, Decimal.ROUND_HALF_EVEN)
      const cost = quantity.times(new Decimal(cls.rate)).toDP(6, Decimal.ROUND_HALF_EVEN)
      // Azure bills a reference quantity on its own tokenizer (16 §7 `qty_reference`).
      const quantityReference =
        provider === 'azure_foundry' && cls.unit === 'token'
          ? quantity.times(new Decimal('1.0180')).toDP(0, Decimal.ROUND_HALF_EVEN).toString()
          : ''
      rows.push({
        occurredAt: `${date}T00:00:00Z`,
        provider: spec.providerKind,
        servedProvider: spec.servedProvider ?? '',
        model,
        billingClass: cls.billingClass,
        quantity: quantity.toString(),
        quantityUnit: cls.unit,
        quantityReference,
        cost: cost.toString(),
        currency: tenant.currency,
        region: spec.region,
        sourceLineId: `${tenant.slug}-${provider}-${String(line++).padStart(6, '0')}`,
        statementVersion,
        projectRef,
        marker: '',
      })
    }
  }

  // The restatement marker: one row per file, naming the month whose lines were restated,
  // so `fetchWindow` can raise `statementVersion` for that window without guessing.
  if (rows.some((r) => r.statementVersion === 2)) {
    rows.push({
      occurredAt: `${RESTATED_MONTH}-01T00:00:00Z`,
      provider: spec.providerKind, servedProvider: '', model: '', billingClass: '',
      quantity: '0', quantityUnit: '', quantityReference: '', cost: '0',
      currency: tenant.currency, region: '',
      sourceLineId: `${tenant.slug}-${provider}-restatement`, statementVersion: 2,
      projectRef: '', marker: 'restatement',
    })
  }

  return { rows, earliestAvailable }
}

function toCsv(rows: Row[]): string {
  const lines = [FIXTURE_HEADER.join(',')]
  for (const r of rows) {
    lines.push(
      [
        r.occurredAt, r.provider, r.servedProvider, r.model, r.billingClass, r.quantity,
        r.quantityUnit, r.quantityReference, r.cost, r.currency, r.region, r.sourceLineId,
        String(r.statementVersion), r.projectRef, r.marker,
      ].join(','),
    )
  }
  return lines.join('\n') + '\n'
}

// ── run ───────────────────────────────────────────────────────────────────────────────
let files = 0
let totalRows = 0

for (const tenant of FIXTURE_TENANTS) {
  for (const provider of tenant.providers) {
    const { rows, earliestAvailable } = generatePair(tenant, provider)
    const dir = join(OUT, provider)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${tenant.slug}.csv`), toCsv(rows))

    // The stated invoice totals. Every month matches the connector exactly EXCEPT the
    // closed month, where the total is written so that (connector − stated) / stated is
    // exactly `reconDelta` — on every one of the tenant's connectors, so the tenant's
    // reconciliation outcome is the same whichever source the report reads (Invariant 22).
    // `statedTotals` is shared with the reader, which recomputes these after a re-date.
    const stated = statedTotals(rows, CLOSED_MONTH, tenant.reconDelta)
    writeFileSync(
      join(dir, `${tenant.slug}.invoices.json`),
      JSON.stringify(
        {
          provider,
          adapter: PROVIDER_ADAPTERS[provider],
          tenantSlug: tenant.slug,
          currency: tenant.currency,
          totals: stated,
          earliestAvailable,
          restatedMonth: rows.some((r) => r.marker === 'restatement') ? RESTATED_MONTH : null,
        },
        null,
        2,
      ) + '\n',
    )
    files += 2
    totalRows += rows.length
    console.log(`  gen-fixtures: ${provider}/${tenant.slug}.csv — ${rows.length} rows, ${Object.keys(stated).length} months`)
  }
}

console.log(`\n  gen-fixtures: ${files} files, ${totalRows} rows, seed ${SEED}, epoch ${EPOCH}, closed month ${CLOSED_MONTH}\n`)
