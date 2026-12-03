/* The fixture manifest and reader.

   `scripts/gen-fixtures.ts` writes the files; this module is what reads them back, and it
   is also the single place that says WHICH tenant has WHICH provider and HOW LONG its
   history is. The seed (P1 / P6) imports `FIXTURE_TENANTS` so a tenant's slug, its
   connectors and its reconciliation outcome cannot drift between the fixture on disk and
   the row in `core.tenant`.

   The files are committed, not generated at seed time: they are deterministic output of a
   seeded PRNG, and committing them means a clean clone produces byte-identical numbers on
   every machine — which is the only way the golden fixtures and the walkthrough's narrated
   figures can be stable. Regenerate with `pnpm tsx scripts/gen-fixtures.ts`.

   RE-DATED ON READ, NEVER REWRITTEN (round 3 · plan Part 4a). The files are generated against
   one fixed day, `FIXTURE_EPOCH_DATE` (2026-09-14). The app now runs on the real date unless
   the demo clock is on, so a seed made on 9 October has to see history that ends on 8 October,
   not on 13 September. The seed records the day it was made in `mock.fixture_anchor`; the
   connector turns that into `shiftDays = anchor − FIXTURE_EPOCH_DATE` and passes it here, and
   every date in a file moves by that many days on the way out: `occurred_at`, the GCP
   `earliestAvailable`, the restatement marker, and the month keys of the stated invoice
   totals — which are therefore RECOMPUTED from the shifted rows by `statedTotals`, the same
   pure function the generator writes them with (so shift 0 reproduces the committed JSON byte
   for byte, and a test proves it). Ids, quantities and costs never move: the same line is the
   same line on any day, which is what keeps the ingest idempotency key stable. */
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { Decimal, dec } from '@/domain/decimal'
import { addCalendarDays, diffCalendarDays } from '@/domain/clock/civil'
import type { BillingClass, ProviderKind } from '@/domain/enums'
import type { CanonicalRow, IsoDate, IsoMonth } from '@/adapters/types'
import { PROVIDER_ADAPTERS, type ConnectedProvider } from '@/adapters/shared/providers'

export const FIXTURE_DIR = join(process.cwd(), 'adapters', 'fixtures')

/** The header of every fixture CSV, in order. A column added here is a regeneration. */
export const FIXTURE_HEADER = [
  'occurred_at', 'provider', 'served_provider', 'model', 'billing_class', 'quantity',
  'quantity_unit', 'quantity_reference', 'cost', 'currency', 'region', 'source_line_id',
  'statement_version', 'project_ref', 'marker',
] as const

/** How a tenant's closed month reconciles against the provider's stated invoice total
 *  (Invariant 22 / PRD §2.10: ≤0.5% pass · ≤2% warn · >2% block). The generator writes the
 *  invoice totals so that the computed delta IS this number. */
export type ReconOutcome = 'pass' | 'warn' | 'block'

export interface FixtureTenant {
  /** `core.tenant.slug`, and the fixture filename. */
  slug: string
  displayName: string
  /** ISO 3166-1 alpha-2; drives the invoice currency of the connector's own billing. */
  jurisdiction: string
  /** The connectors this tenant has attached, in the order the connect flow created them. */
  providers: ConnectedProvider[]
  /** Days of history the fixture carries. 9-12 months for a real tenant; 20 for the tenant
   *  whose forecast must refuse (`strand: <28 days refuses`). */
  historyDays: number
  /** The signed delta the closed month reconciles to, as a decimal string (0.0021 = +0.21%). */
  reconDelta: string
  reconOutcome: ReconOutcome
  /** Currency the connector's own cost lines are denominated in. */
  currency: 'USD' | 'TRY'
  note: string
}

/* Slugs are the contract between this manifest, `db/seed/tenants.ts` and the fixture files
   on disk. The five customer tenants carrying Azure PTU exist because the provider briefing
   and the digest's panel decile refuse below five contributing tenants (critic D29). */
export const FIXTURE_TENANTS: readonly FixtureTenant[] = [
  {
    slug: 'northwind', displayName: 'Northwind Systems Inc', jurisdiction: 'US',
    providers: ['anthropic', 'openai', 'azure_foundry'], historyDays: 365,
    reconDelta: '0.0021', reconOutcome: 'pass', currency: 'USD',
    note: 'The walkthrough seller. Six missing Azure days 2026-06-11→06-16; a restatement on 2026-07.',
  },
  {
    slug: 'anadolu-enerji', displayName: 'Anadolu Enerji A.Ş.', jurisdiction: 'TR',
    providers: ['azure_foundry'], historyDays: 305,
    reconDelta: '0.0008', reconOutcome: 'pass', currency: 'TRY',
    note: 'Azure PTU billed in TRY on an MCA. Over-committed; the TR↔TR book.',
  },
  {
    slug: 'anadolu-perakende', displayName: 'Anadolu Perakende A.Ş.', jurisdiction: 'TR',
    providers: ['openai'], historyDays: 275,
    reconDelta: '0.0011', reconOutcome: 'pass', currency: 'TRY',
    note: 'Intra-group buyer sharing a UBO with Anadolu Enerji.',
  },
  {
    slug: 'bosphorus-yazilim', displayName: 'Bosphorus Yazılım A.Ş.', jurisdiction: 'TR',
    providers: ['openai'], historyDays: 275,
    reconDelta: '0.0004', reconOutcome: 'pass', currency: 'TRY',
    note: 'TR buyer for the TR↔TR match in the TRY book.',
  },
  {
    slug: 'lakeshore-analytics', displayName: 'Lakeshore Analytics Ltd', jurisdiction: 'GB',
    providers: ['azure_foundry'], historyDays: 305,
    reconDelta: '0.0019', reconOutcome: 'pass', currency: 'USD',
    note: 'The live-print counterparty; has its own Azure tenant to receive the slice.',
  },
  {
    slug: 'seller-01', displayName: 'Cedar Ridge Data Inc', jurisdiction: 'US',
    providers: ['azure_foundry', 'aws_bedrock'], historyDays: 305,
    reconDelta: '0.0013', reconOutcome: 'pass', currency: 'USD',
    note: 'Azure PTU panel member; Bedrock PT for the unmeasurable-utilization exhibit.',
  },
  {
    slug: 'seller-02', displayName: 'Rheinmark Analytik GmbH', jurisdiction: 'DE',
    providers: ['azure_foundry', 'google_vertex'], historyDays: 305,
    reconDelta: '0.0007', reconOutcome: 'pass', currency: 'USD',
    note: 'GCP detailed export enabled late — earliest_available is after the history start.',
  },
  {
    slug: 'seller-03', displayName: 'Polder Compute BV', jurisdiction: 'NL',
    providers: ['azure_foundry'], historyDays: 305,
    reconDelta: '0.0130', reconOutcome: 'warn', currency: 'USD',
    note: 'The closed month reconciles at +1.30% — warn band (0.5%–2%).',
  },
  {
    slug: 'seller-04', displayName: 'Harbourline Media Inc', jurisdiction: 'US',
    providers: ['azure_foundry'], historyDays: 305,
    reconDelta: '0.0240', reconOutcome: 'block', currency: 'USD',
    note: 'The closed month reconciles at +2.40% — blocked (>2%); the report refuses a dollar headline.',
  },
  {
    slug: 'seller-05', displayName: 'Vantage Logistics Ltd', jurisdiction: 'GB',
    providers: ['azure_foundry'], historyDays: 305,
    reconDelta: '0.0016', reconOutcome: 'pass', currency: 'USD',
    note: 'Fifth Azure PTU tenant — the provider briefing needs five (critic D29).',
  },
  {
    slug: 'buyer-01', displayName: 'Kestrel Robotics Inc', jurisdiction: 'US',
    providers: ['openai'], historyDays: 275, reconDelta: '0.0009', reconOutcome: 'pass', currency: 'USD',
    note: 'OpenAI Guaranteed Capacity buyer for the RFQ.',
  },
  {
    slug: 'buyer-02', displayName: 'Saltmarsh Health Ltd', jurisdiction: 'GB',
    providers: ['anthropic'], historyDays: 275, reconDelta: '0.0005', reconOutcome: 'pass', currency: 'USD',
    note: 'Second sealed quote in the RFQ.',
  },
  {
    slug: 'buyer-03', displayName: 'Nordwind Logistik GmbH', jurisdiction: 'DE',
    providers: ['openai'], historyDays: 275, reconDelta: '0.0012', reconOutcome: 'pass', currency: 'USD',
    note: 'Browse-and-NDA buyer.',
  },
  {
    slug: 'buyer-04', displayName: 'Delta Fields NV', jurisdiction: 'NL',
    providers: ['anthropic'], historyDays: 275, reconDelta: '0.0003', reconOutcome: 'pass', currency: 'USD',
    note: 'Concentration exhibit: repeated buyer.',
  },
  {
    slug: 'buyer-05', displayName: 'Granite Peak Media Inc', jurisdiction: 'US',
    providers: ['openai'], historyDays: 275, reconDelta: '0.0014', reconOutcome: 'pass', currency: 'USD',
    note: 'Fifth buyer, for the pair-share threshold.',
  },
  {
    slug: 'greenfield-ai', displayName: 'Greenfield AI Inc', jurisdiction: 'US',
    providers: ['anthropic'], historyDays: 20, reconDelta: '0.0000', reconOutcome: 'pass', currency: 'USD',
    note: 'Twenty days of history: the stranding forecast must refuse (<28 days, Invariant test).',
  },
]

export const FIXTURE_TENANT_BY_SLUG: ReadonlyMap<string, FixtureTenant> = new Map(FIXTURE_TENANTS.map((t) => [t.slug, t]))

/** Every (provider, tenant) pair that has a fixture file. */
export function fixturePairs(): { provider: ConnectedProvider; tenant: FixtureTenant }[] {
  return FIXTURE_TENANTS.flatMap((tenant) => tenant.providers.map((provider) => ({ provider, tenant })))
}

export function usageFixturePath(provider: ConnectedProvider, tenantSlug: string): string {
  return join(FIXTURE_DIR, provider, `${tenantSlug}.csv`)
}

export function invoiceFixturePath(provider: ConnectedProvider, tenantSlug: string): string {
  return join(FIXTURE_DIR, provider, `${tenantSlug}.invoices.json`)
}

/** The stated invoice totals a connector reports, keyed by `YYYY-MM`. */
export interface InvoiceFixture {
  provider: ConnectedProvider
  adapter: string
  tenantSlug: string
  currency: string
  /** Month → the provider's own stated total, as a decimal string. */
  totals: Record<IsoMonth, string>
  /** GCP: the day the detailed export was enabled. Nothing before it is available. */
  earliestAvailable: IsoDate | null
  /** The month whose lines were restated (statement_version 2). */
  restatedMonth: IsoMonth | null
}

/* ── the date the files were generated against, and the shift ───────────────────────── */

/** The calendar day `scripts/gen-fixtures.ts` generated the committed files against (its
 *  default `CLOCK_EPOCH`). History in every file ends the day before; the closed month is
 *  the month before it. Fixed: the files on disk do not move, only what is read from them. */
export const FIXTURE_EPOCH_DATE: IsoDate = '2026-09-14'

/** `anchor − FIXTURE_EPOCH_DATE` in whole days; no anchor ⇒ 0 (the files as committed). */
export function fixtureShiftDays(anchor: IsoDate | null | undefined): number {
  return anchor ? diffCalendarDays(FIXTURE_EPOCH_DATE, anchor) : 0
}

/** The last complete month before `today` — the "closed month" every report reconciles. */
export function closedMonthOf(today: IsoDate): IsoMonth {
  return addCalendarDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)
}

/** A `YYYY-MM-DD…` string with its date part moved by `shiftDays` (the time part is kept). */
function shiftStamp(stamp: string, shiftDays: number): string {
  return shiftDays === 0 ? stamp : addCalendarDays(stamp.slice(0, 10), shiftDays) + stamp.slice(10)
}

/** The provider's stated invoice totals, by month, for a fixture's rows: every month equals
 *  the connector's own total EXCEPT `closedMonth`, which is written so that
 *  (connector − stated) / stated is exactly `reconDelta` — the pass / warn / block exhibits of
 *  Invariant 22 are constructed, not hoped for. Marker rows carry no cost and are skipped.
 *  Pure, and shared: the generator writes the committed `*.invoices.json` with it and the
 *  reader recomputes the totals with it after a shift, so the two can never disagree. */
export function statedTotals(
  rows: readonly { occurredAt: string; cost: Decimal | string; marker?: string }[],
  closedMonth: IsoMonth,
  reconDelta: Decimal | string,
): Record<IsoMonth, string> {
  const totals = new Map<string, Decimal>()
  for (const r of rows) {
    if (r.marker) continue
    const month = r.occurredAt.slice(0, 7)
    totals.set(month, (totals.get(month) ?? new Decimal(0)).plus(new Decimal(r.cost)))
  }
  const delta = new Decimal(reconDelta)
  const stated: Record<IsoMonth, string> = {}
  for (const [month, total] of [...totals].sort(([a], [b]) => a.localeCompare(b))) {
    const value = month === closedMonth ? total.div(new Decimal(1).plus(delta)) : total
    stated[month] = value.toDP(6, Decimal.ROUND_HALF_EVEN).toString()
  }
  return stated
}

/* ── the readers ───────────────────────────────────────────────────────────────────── */

/** Keyed `<provider>/<slug>@<shift>`; the shift-0 entry is the parsed file. */
const csvCache = new Map<string, FixtureRow[]>()
/** The parsed JSON as committed, keyed `<provider>/<slug>` (shift-independent). */
const invoiceFileCache = new Map<string, InvoiceFixture | null>()
/** The re-dated invoice fixture, keyed `<provider>/<slug>@<shift>`. */
const invoiceCache = new Map<string, InvoiceFixture | null>()

export interface FixtureRow extends CanonicalRow {
  /** `restatement` on the marker row that bumps the month's statement version. */
  marker: string
}

/** Parse one fixture CSV. No quoting is used or accepted: the generator writes plain fields
 *  and this reader asserts the header, so a hand-edit that breaks the shape fails loudly.
 *  `shiftDays` moves every row's date (see the file header); 0 is the file as committed. */
export function readUsageFixture(provider: ConnectedProvider, tenantSlug: string, shiftDays = 0): FixtureRow[] {
  const key = `${provider}/${tenantSlug}@${shiftDays}`
  const cached = csvCache.get(key)
  if (cached) return cached
  if (shiftDays !== 0) {
    const shifted = readUsageFixture(provider, tenantSlug, 0).map((r) => ({ ...r, occurredAt: shiftStamp(r.occurredAt, shiftDays) }))
    csvCache.set(key, shifted)
    return shifted
  }
  const path = usageFixturePath(provider, tenantSlug)
  if (!existsSync(path)) {
    csvCache.set(key, [])
    return []
  }
  const text = readFileSync(path, 'utf8')
  const lines = text.split('\n').filter((l) => l.length > 0)
  const header = lines[0].split(',')
  if (header.join(',') !== FIXTURE_HEADER.join(',')) {
    throw new Error(`adapters/fixtures: ${path} header is ${header.join(',')}, expected ${FIXTURE_HEADER.join(',')} — regenerate with scripts/gen-fixtures.ts`)
  }
  const rows: FixtureRow[] = []
  for (let i = 1; i < lines.length; i++) {
    const f = lines[i].split(',')
    rows.push({
      occurredAt: f[0],
      provider: f[1] as ProviderKind,
      servedProvider: f[2] ? (f[2] as ProviderKind) : undefined,
      model: f[3],
      billingClass: f[4] as BillingClass,
      quantity: dec(f[5]),
      quantityUnit: f[6],
      quantityReference: f[7] ? dec(f[7]) : undefined,
      cost: dec(f[8]),
      currency: f[9],
      region: f[10] || undefined,
      sourceLineId: f[11],
      statementVersion: parseInt(f[12], 10),
      dimensions: f[13] ? { project_ref: f[13] } : undefined,
      marker: f[14] ?? '',
    })
  }
  csvCache.set(key, rows)
  return rows
}

function readInvoiceFile(provider: ConnectedProvider, tenantSlug: string): InvoiceFixture | null {
  const key = `${provider}/${tenantSlug}`
  if (invoiceFileCache.has(key)) return invoiceFileCache.get(key) ?? null
  const path = invoiceFixturePath(provider, tenantSlug)
  const parsed = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as InvoiceFixture) : null
  invoiceFileCache.set(key, parsed)
  return parsed
}

/** The invoice side of a fixture pair, re-dated by `shiftDays`. Provider, adapter, slug and
 *  currency come from the committed JSON; the totals are recomputed from the (shifted) usage
 *  rows by `statedTotals` against the closed month of the shifted epoch, and the two dates
 *  move with the rows. A tenant missing from the manifest has no declared delta, so its file
 *  is served as committed (shift 0) or with every month at the connector's own total. */
export function readInvoiceFixture(provider: ConnectedProvider, tenantSlug: string, shiftDays = 0): InvoiceFixture | null {
  const key = `${provider}/${tenantSlug}@${shiftDays}`
  if (invoiceCache.has(key)) return invoiceCache.get(key) ?? null
  const file = readInvoiceFile(provider, tenantSlug)
  const tenant = FIXTURE_TENANT_BY_SLUG.get(tenantSlug)
  let out: InvoiceFixture | null = file
  if (file && (tenant || shiftDays !== 0)) {
    const rows = readUsageFixture(provider, tenantSlug, shiftDays)
    const marker = rows.find((r) => r.marker === 'restatement')
    out = {
      ...file,
      totals: statedTotals(rows, closedMonthOf(addCalendarDays(FIXTURE_EPOCH_DATE, shiftDays)), tenant?.reconDelta ?? '0'),
      earliestAvailable: file.earliestAvailable ? addCalendarDays(file.earliestAvailable, shiftDays) : null,
      restatedMonth: file.restatedMonth ? (marker ? marker.occurredAt.slice(0, 7) : shiftStamp(`${file.restatedMonth}-01`, shiftDays).slice(0, 7)) : null,
    }
  }
  invoiceCache.set(key, out)
  return out
}

/** Drop the in-process caches (tests that regenerate fixtures). */
export function clearFixtureCache(): void {
  csvCache.clear()
  invoiceFileCache.clear()
  invoiceCache.clear()
}

/** The old names, for the mocks and their tests (the facts live in adapters/shared/providers.ts). */
export { PROVIDER_ADAPTERS as MOCK_ADAPTERS }
export type { ConnectedProvider as MockProvider }
