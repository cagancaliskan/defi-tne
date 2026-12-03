#!/usr/bin/env tsx
/* `MOCK_CLOCK=1 CLOCK_EPOCH=2026-09-14T09:00:00Z pnpm exec tsx scripts/landing-sample-snapshot.ts`
   (Round 4 · landing part 1b, lane L-SNAP.)

   Writes lib/landing/sample.json: the frozen sample the landing's five hero tiles are drawn from, so they
   need no database. It runs the seed's PURE functions only (db/seed/index-area.ts `seededSeries` and
   `assessedDays`, over lib/index/assessment.ts), opens no connection and asks no network; the clock is the
   seed's epoch, never the wall (CLAUDE.md rule 4).

   WHAT IS COMPUTED AND WHAT IS COPIED.
     · The series (code, name, region, unit, 120 days of values, latest value, flagged or not) are COMPUTED by
       the seed's own functions, the same ones the seed writes `index.series_point` from.
     · The ticket, the quotes and the consent are not available from a pure function: db/seed/provider.ts,
       market-seller.ts and transfers.ts drive a database. Their literal constants are COPIED below, and each
       one is checked against the source line it came from before anything is written (`cite`): if the seed
       moves a line or changes a constant, this script stops and says which. Every record carries a
       `provenance` list of file:line so a reader can open the line.
     · Words (instrument, provider, state, party names) are read from messages/{en,tr}/*.json by key, so the
       sample never types a word the product does not already say, and a missing key stops the run.

   NOTHING HERE IS A PUBLISHED PRICE. The values are the seed's synthetic fixtures: estimates (CLAUDE.md rule 2,
   db/seed/index-area.ts header: "Every rate here is a synthetic fixture value tagged [EST]"). No customer is
   named: a party is the product's word for its side ("Seller", "Buyer"), never a company or a person. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { ChipTone } from '../components/figure/state-chip'
import { listingTone, sliceTone } from '../components/figure/state-groups'
import { assessedDays, seededSeries, type SeriesSeed } from '../db/seed/index-area'
import { dateFromEpoch, epoch, fromEpoch } from '../db/seed/scenario'
import { Decimal } from '../domain/decimal'
import { decStr } from '../lib/index/assessment'
import { decimalsFor, seriesUnit } from '../lib/index/observations'
import { enoughObservations, varies } from '../lib/ui/observations'

const ROOT = process.cwd()
const OUT = join(ROOT, 'lib', 'landing', 'sample.json')

/* ── the clock: pinned, or no run ────────────────────────────────────────────────────────────── */

const EXPECTED_EPOCH = '2026-09-14T09:00:00Z'
if (process.env.MOCK_CLOCK !== '1' || process.env.CLOCK_EPOCH !== EXPECTED_EPOCH) {
  console.error(`landing-sample-snapshot: run it as  MOCK_CLOCK=1 CLOCK_EPOCH=${EXPECTED_EPOCH} pnpm exec tsx scripts/landing-sample-snapshot.ts`)
  console.error('A sample built on the real date would change every morning; this one is frozen on the seed epoch.')
  process.exit(1)
}

function fail(message: string): never {
  console.error(`landing-sample-snapshot: ${message}`)
  process.exit(1)
}

/* ── citing a seed line, and refusing when the line is not what we copied ────────────────────── */

type Cite = { file: string; line: number; note: string }

const fileLines = new Map<string, string[]>()
function linesOf(file: string): string[] {
  let ls = fileLines.get(file)
  if (!ls) {
    ls = readFileSync(join(ROOT, file), 'utf8').split('\n')
    fileLines.set(file, ls)
  }
  return ls
}

/** The one line of `file` that holds `needle`, checked to hold every `also` too. Zero or two lines → stop. */
function cite(file: string, needle: string, also: readonly string[], note: string): Cite {
  const hits = linesOf(file).flatMap((l, i) => (l.includes(needle) ? [i] : []))
  if (hits.length !== 1) fail(`${file}: expected exactly one line holding ${JSON.stringify(needle)}, found ${hits.length}`)
  const at = hits[0]!
  const text = linesOf(file)[at]!
  for (const a of also) if (!text.includes(a)) fail(`${file}:${at + 1}: the line no longer holds ${JSON.stringify(a)} — the seed moved; re-read it and update this script`)
  return { file, line: at + 1, note }
}

/** The first line holding `needle` within `span` lines after the one unique line that holds `start` (a block's key,
 *  then one of its fields) — for a constant that repeats from block to block. */
function citeBlock(file: string, start: string, span: number, needle: string, note: string): Cite {
  const ls = linesOf(file)
  const at = ls.flatMap((l, i) => (l.includes(start) ? [i] : []))
  if (at.length !== 1) fail(`${file}: expected exactly one line holding ${JSON.stringify(start)}, found ${at.length}`)
  const from = at[0]!
  for (let i = from; i <= Math.min(ls.length - 1, from + span); i++) {
    if (ls[i]!.includes(needle)) return { file, line: i + 1, note }
  }
  return fail(`${file}:${from + 1}: no ${JSON.stringify(needle)} within ${span} lines of ${JSON.stringify(start)} — the seed moved`)
}

/* ── words, read from the product's own messages ─────────────────────────────────────────────── */

type Locale = 'en' | 'tr'
/** A word the product already says: the namespace (messages/<locale>/<ns>.json), the key inside it, and the text
 *  in both locales as the files hold it today. */
type Word = { ns: string; key: string; text: Record<Locale, string> }

const messageCache = new Map<string, unknown>()
function wordAt(locale: Locale, ns: string, key: string): string {
  const file = `messages/${locale}/${ns}.json`
  let json = messageCache.get(file)
  if (json === undefined) {
    json = JSON.parse(readFileSync(join(ROOT, file), 'utf8')) as unknown
    messageCache.set(file, json)
  }
  let node: unknown = json
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object' || !Object.hasOwn(node, part)) fail(`${file}: no key ${key}`)
    node = (node as Record<string, unknown>)[part]
  }
  if (typeof node !== 'string') fail(`${file}: ${key} is not a string`)
  return node as string
}
function word(ns: string, key: string): Word {
  return { ns, key, text: { en: wordAt('en', ns, key), tr: wordAt('tr', ns, key) } }
}

/* ── the series: computed by the seed's own pure functions ───────────────────────────────────── */

/** What a stored `numeric(20,10)` (db/migrations/0008_index.sql:132) holds: the assessment's 40-digit Decimal,
 *  rounded half away from zero at ten places by Postgres, then read back as text — always ten places ("0.6243562500"). */
function stored10(d: Decimal): string {
  return decStr(d.toDecimalPlaces(10, Decimal.ROUND_HALF_UP), 10)
}

/** instrument → provider kind, read from db/seed/reference.ts INSTRUMENTS (not exported): the blocks
 *  `key: …, provider: …, instrument: …`. */
function providerOfInstrument(instrument: string): { provider: string; cite: Cite } {
  const file = 'db/seed/reference.ts'
  const src = readFileSync(join(ROOT, file), 'utf8')
  const re = /key: '(\w+)',\s*provider: '(\w+)',\s*instrument: '(\w+)'/g
  for (const m of src.matchAll(re)) {
    if (m[3] === instrument) {
      const line = src.slice(0, m.index).split('\n').length
      return { provider: m[2]!, cite: { file, line, note: `INSTRUMENTS: ${instrument} is provided by ${m[2]}` } }
    }
  }
  return fail(`${file}: no INSTRUMENTS block for ${instrument}`)
}

type Kind = 'index' | 'assessment'
type HistoryPoint = { day: string; value: string; kind: Kind }

function seriesOut(s: SeriesSeed) {
  const days = assessedDays(s)
  if (days.length === 0) fail(`series ${s.key} publishes no day`)
  const prov = providerOfInstrument(s.instrument)
  const revision = cite(
    'db/seed/index-area.ts',
    "if (s.key === 'B' && day === -1) {",
    [],
    "Series B's last day carries one revision: the latest published revision of a day is what the product reads (lib/queries/index/public.ts v_series_history)",
  )
  const correction = cite('db/seed/index-area.ts', "const corrected = decStr(d.value.sub('0.0010000000'))", [], 'revision 1 value = revision 0 value less 0.001')

  const history: HistoryPoint[] = days.map(({ day, asOf, assessment }) => {
    const d = assessment.draft
    // The latest revision of the day, as lib/queries/index/public.ts reads it.
    const value = s.key === 'B' && day === -1 ? d.value.sub('0.0010000000') : d.value
    return { day: asOf, value: stored10(value), kind: d.flagged ? 'assessment' : 'index' }
  })

  const last = days[days.length - 1]!
  const lastHistory = history[history.length - 1]!
  const revised = s.key === 'B' && last.day === -1
  const unit = seriesUnit(s.unit)
  const seriesLine = cite('db/seed/index-area.ts', `key: '${s.key}', code: '${s.code}'`, [], `SERIES ${s.key}: code, name, and on the next line instrument, region, tenor, unit`)
  const publishedLine = cite('db/seed/index-area.ts', `const publishedAt = fromEpoch(day, 9)`, [], 'a point is published at 09:00 UTC plus nine hours on its as-of day (18:00 UTC)')

  return {
    code: s.code,
    displayName: s.name,
    provider: prov.provider,
    providerName: word('common', `provider.${prov.provider}`),
    instrument: s.instrument,
    instrumentName: word('market-common', `instrument.${s.instrument}`),
    region: s.region,
    dataClass: s.dataClass,
    tenor: s.tenor,
    currency: 'USD',
    /** The fmt-v0 unit the Figure is drawn in (`seriesUnit`), and what one unit of it is called. */
    unit,
    unitLabel: s.refUnit,
    /** The column precision (`decimalsFor`): a property of the column, never the value (fmt-v0 rule 2). */
    decimals: decimalsFor(unit),
    methodologyVersion: 'ref-v0',
    latest: {
      day: last.asOf,
      value: lastHistory.value,
      kind: lastHistory.kind,
      nTx: last.assessment.draft.nTx,
      nPairs: last.assessment.draft.nPairs,
      flagged: last.assessment.draft.flagged,
      publishedAt: fromEpoch(last.day, 9).toISOString(),
      revisionNo: revised ? 1 : 0,
    },
    /** ≥ 6 observations that vary: a house chart draws (lib/ui/observations.ts `chartable`). */
    chartable: enoughObservations(history.length) && varies(history.map((h) => h.value)),
    history,
    provenance: [
      seriesLine,
      prov.cite,
      publishedLine,
      { file: 'db/seed/index-area.ts', line: cite('db/seed/index-area.ts', 'export function assessedDays(', [], '').line, note: 'every day: the value assessWindow (lib/index/assessment.ts) computes over the prints of the thirty days to its end' },
      ...(s.key === 'B' ? [revision, correction] : []),
    ],
  }
}

/* ── the ticket, the quotes, the consent: literal constants of the seed, each checked on its line ─ */

const sellerWord = word('transfers', 'settlement.side.seller')
const buyerWord = word('transfers', 'settlement.side.buyer')

const instrumentName = (code: string) => word('market-common', `instrument.${code}`)

type StateOut = { kind: 'slice' | 'listing'; code: string; gloss: Word; tone: ChipTone }
const sliceState = (code: string): StateOut => ({ kind: 'slice', code, gloss: word('states', `slice.${code}`), tone: sliceTone(code) })
const listingState = (code: string): StateOut => ({ kind: 'listing', code, gloss: word('states', `listing.${code}`), tone: listingTone(code) })

/* azure_ptu is a POSTED instrument (db/seed/reference.ts INSTRUMENTS, priceMode), so a listing of it carries its
   price as the ask (db/seed/market-seller.ts `const ask = rule.price_mode === 'posted' && s.price ? s.price : null`). */
const postedAzure = citeBlock('db/seed/reference.ts', "key: 'azure_ptu',", 12, "priceMode: 'posted',", 'INSTRUMENTS: azure_ptu is a posted instrument')
const askRule = cite('db/seed/market-seller.ts', "const ask = rule.price_mode === 'posted' && s.price ? s.price : null", [], 'a posted listing carries its screened price as the ask')
const settlementRule = cite('db/seed/market-seller.ts', "const settlement = s.domestic ? 'TRY' : 'USD'", [], 'a domestic listing settles in TRY, any other in USD')
const unitRule = cite('db/seed/provider.ts', "azure_ptu: { provider: 'azure_foundry', unit: 'PTU-month'", [], 'azure_ptu is provided by azure_foundry and counted in PTU-month')

function ticketOut() {
  const exhibit = cite(
    'db/seed/provider.ts',
    "key: 'northwind-pending'",
    ["seller: 'northwind'", "buyer: 'anadolu-enerji'", "rule: 'azure_ptu'", 'startDay: -2', "price: '118.0000000000'", "until: 'consent_requested'", 'sentDaysBeforeEpoch: 1'],
    'EXHIBITS: one transfer, Seller to Buyer, matched two days before the epoch, the provider asked the day before, no answer yet',
  )
  const units = cite('db/seed/provider.ts', "100.000000, 100.000000, ${r.unit}, false, 'desk', '{}'::jsonb, 'prepaid',", [], 'the slice is the whole listing (match.ts `!l.divisible` → one slice of l.units): 100 units, not divisible')
  const book = cite('db/seed/provider.ts', "'US-GB', 'usd_cross_border'", [], 'a cross-border trade settles in USD')
  const match = cite('lib/actions/transfers/core/match.ts', 'const units = !l.divisible ? dec(l.units)', [], 'a Mode 1 match of a non-divisible listing reserves all of it')
  return {
    /** The two parties are the product's words for their sides — never a company or a person. */
    seller: sellerWord,
    buyer: buyerWord,
    instrument: 'azure_ptu',
    instrumentName: instrumentName('azure_ptu'),
    provider: 'azure_foundry',
    providerName: word('common', 'provider.azure_foundry'),
    /** A count (fmt-v0 `count`, decimals 0): units of `unitLabel`. */
    units: '100.000000',
    unitLabel: 'PTU-month',
    /** Per unit, in `currency`; draw with <Money v currency decimals>. */
    pricePerUnit: '118.0000000000',
    currency: 'USD',
    decimals: 2,
    state: sliceState('consent_requested'),
    matchedAt: fromEpoch(-2).toISOString(),
    provenance: [exhibit, unitRule, units, book, match],
  }
}

function quotesOut() {
  const northwind = cite(
    'db/seed/market-seller.ts',
    "key: 'northwind:azure-ptu'",
    ["instrument: 'azure_ptu'", "state: 'listed'", "units: '1000.000000'", "price: '95.0000000000'"],
    'SPECS: the seller whose Azure capacity is on offer at a posted price, in USD',
  )
  const anadolu = cite(
    'db/seed/market-seller.ts',
    "key: 'anadolu-enerji:azure-ptu-try'",
    ["instrument: 'azure_ptu'", "state: 'kyb_cleared'", "units: '60.000000'", "price: '4000.0000000000'", 'domestic: true'],
    'SPECS: a Turkish seller, priced in TRY, its company verified and not yet on offer',
  )
  const tryMatch = cite(
    'db/seed/transfers.ts',
    "key: 'try-match'",
    ["rule: 'azure_ptu'", "price: '4100.0000000000'", "until: 'matched'", "pair: 'TR-TR'"],
    'EXHIBITS: a TRY-for-TRY trade, matched and left at matched (a demo settles it live)',
  )
  const tryUnits = cite('db/seed/transfers.ts', "100.000000, 100.000000, ${r.unit}, false, 'desk', '{}'::jsonb, 'prepaid',", [], 'the slice is the whole listing: 100 units')
  const tryCurrency = cite('db/seed/transfers.ts', "${transferBy}, 'T2', ${tr ? 'TRY' : 'USD'},", [], 'a TR-TR trade settles in TRY')
  const pending = cite('db/seed/provider.ts', "key: 'northwind-pending'", ["price: '118.0000000000'", "until: 'consent_requested'"], 'EXHIBITS: the same transfer as the ticket')

  return [
    {
      kind: 'ask' as const,
      instrument: 'azure_ptu',
      instrumentName: instrumentName('azure_ptu'),
      units: '1000.000000',
      unitLabel: 'PTU-month',
      price: '95.0000000000',
      currency: 'USD',
      decimals: 2,
      state: listingState('listed'),
      provenance: [northwind, postedAzure, askRule, settlementRule],
    },
    {
      kind: 'ask' as const,
      instrument: 'azure_ptu',
      instrumentName: instrumentName('azure_ptu'),
      units: '60.000000',
      unitLabel: 'PTU-month',
      price: '4000.0000000000',
      currency: 'TRY',
      decimals: 2,
      state: listingState('kyb_cleared'),
      provenance: [anadolu, postedAzure, askRule, settlementRule],
    },
    {
      /** Not an ask: azure_ptu's desk-arranged listing (price_mode 'desk') has none. It is the price the match was made at. */
      kind: 'matched_price' as const,
      instrument: 'azure_ptu',
      instrumentName: instrumentName('azure_ptu'),
      units: '100.000000',
      unitLabel: 'PTU-month',
      price: '4100.0000000000',
      currency: 'TRY',
      decimals: 2,
      state: sliceState('matched'),
      provenance: [tryMatch, tryUnits, tryCurrency],
    },
    {
      /** The ticket's own transfer, as a row: leave it out of a board that sits beside the ticket. */
      kind: 'matched_price' as const,
      instrument: 'azure_ptu',
      instrumentName: instrumentName('azure_ptu'),
      units: '100.000000',
      unitLabel: 'PTU-month',
      price: '118.0000000000',
      currency: 'USD',
      decimals: 2,
      state: sliceState('consent_requested'),
      provenance: [pending, unitRule],
    },
  ]
}

function consentOut() {
  const carveOut = cite(
    'db/seed/provider.ts',
    "VALUES (${id('carve_out_proposal:provider-azure:intra_group')}, 'azure_foundry', 'azure_ptu',",
    [],
    "the one provider-signed written consent the seed holds: Azure's standing carve-out for azure_ptu",
  )
  const signed = cite('db/seed/provider.ts', '${fromEpoch(-12)}, ${azureOwner?.user_id ?? null}, ${fromEpoch(-10)}, ${carveDoc},', [], 'proposed on day -12, signed by the provider on day -10 (signed_at)')
  const covered = cite('lib/actions/transfers/core/consent.ts', '// A standing carve-out the provider signed for this class (19 §3). When one COVERS the slice', [], 'what a signed carve-out does: a slice it covers is consented in the same transaction (migration 0609). The class it was signed for (intra-group) is not shown')
  return {
    provider: 'azure_foundry',
    providerName: word('common', 'provider.azure_foundry'),
    instrument: 'azure_ptu',
    instrumentName: instrumentName('azure_ptu'),
    state: sliceState('consented'),
    signedOn: dateFromEpoch(-10),
    signedAt: fromEpoch(-10).toISOString(),
    provenance: [carveOut, signed, covered],
  }
}

/* ── write ───────────────────────────────────────────────────────────────────────────────────── */

const snapshot = {
  frozenAt: epoch().toISOString(),
  source: 'db/seed (synthetic) - estimates, never published prices',
  series: seededSeries().map(seriesOut),
  ticket: ticketOut(),
  quotes: quotesOut(),
  consent: consentOut(),
}

const oneLine = (json: string) =>
  json.replace(/\{\s+"day": "([^"]+)",\s+"value": "([^"]+)",\s+"kind": "([^"]+)"\s+\}/g, '{ "day": "$1", "value": "$2", "kind": "$3" }')
writeFileSync(OUT, oneLine(JSON.stringify(snapshot, null, 2)) + '\n')

for (const s of snapshot.series) {
  console.log(`${s.code}  ${s.history.length} days  latest ${s.latest.day} ${s.latest.value} ${s.latest.kind}  chartable ${s.chartable}`)
}
console.log(`ticket ${snapshot.ticket.state.code}  quotes ${snapshot.quotes.length}  consent ${snapshot.consent.signedOn}  → ${OUT}`)
