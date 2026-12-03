/* The index administration exhibits (plan "Seed": Index exhibits; ADR-20).

   Run order: `index-area` in SEED_ORDER (registry.ts). This file is `index_area.ts` because
   the seed runner resolves names from the directory; see the P5-F report for the naming note.

   What it leaves, and why each one exists:
     · Series A — Azure PTU · westeurope · D2 · 6-12 — PUBLISHED since Stage 3 (plan Part 1: "so
       the demo seller's capacity has a chart"): ten prints from ten unrelated pairs in four
       batches (three, three, two, two — never one, F-3a), published every day from epoch −10 to
       −1, every day an index day (≥ 5 prints, every party once). The demo's own print joins the
       window when it lands.
     · Series B — OpenAI GC · us-east · D2 · 6-12 — published every calendar day for 120 days
       (CHARTS-SPEC §0.1 S-1: a history a chart can be drawn from), with Pricing / Mix /
       Composition attribution, one revision inside the revision window on the last day, and one
       outlier-held print excluded from the trail. Two of those days are assessments: day −88
       (the window holds four prints — flagged by COUNT) and day −15 (six prints, two of them
       one seller's — flagged by CONCENTRATION). Prints arrive in batches of two or three, never
       one: a day whose print set differs from the day before by exactly one print lets anyone
       holding both values difference that print's price out (p = n·V(t) − (n−1)·V(t−1), F-3a).
       The last day is still seven prints from twelve counterparties (e2e/journeys/index.spec.ts).
     · Series C — neocloud · us-east · D2 · 0-3 — published FLAGGED on two consecutive days
       (the third would suspend it; Invariant 20).
     · observed_bilateral rows (verified committed rates) and one expired quote at venue_quote.
     · methodology ref-v0 (from 0014), one PENDING proposal and one REJECTED proposal with minutes.
     · the oversight committee (the independent chair — the demo set's one oversight seat), the
       entity record, contributors (Northwind; Anadolu Enerji with its attestation due), the annual
       barrier test, licences for two tenants (Anadolu Enerji feed, Bosphorus terminal), the
       cessation policy and per-series fallbacks. Under SEED_SCENARIO=gate only, a declared
       conflict of interest on the coverage index analyst (the demo set has no analyst).

   The prints' counterparties are uuid v5 names (`tenant:seller-01`, …) with no tenant row:
   index.market_reference has no foreign key to core.tenant (plan Part 4b: "B and C prints
   unchanged — counterparty v5 ids need no account"), so the history survives the demo set.

   Every rate here is a synthetic fixture value tagged [EST] in the P5-F report — never a
   corpus figure. Every point value is COMPUTED by lib/index/assessment.ts from the seeded
   prints (`assessedDays` below), so the page, the nightly recompute and the seed agree by
   construction; no value, count, flag or share is typed in. Idempotent: every row has a uuid v5
   id and ON CONFLICT DO NOTHING — which also means a database seeded before Series B's history
   keeps its old rows for the same ids: re-seed with `pnpm db:reset`. */
import { createHash } from 'node:crypto'

import { assessWindow, attributionJson, compositionJson, decStr, share4, type Assessment, type ReferenceRow } from '@/lib/index/assessment'
import { DEFAULT_CAPS } from '@/domain/index'
import type { SeedContext } from './index'
import { id } from './ids'
import { dateFromEpoch, fromEpoch } from './scenario'

export const SEED_NAME = 'index-area'

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex')
const iso = (d: Date) => d.toISOString()

export type Print = { key: string; seller: string; buyer: string; rate: string; day: number; hour?: number; tenorDays: number; held?: boolean }

export type SeriesSeed = {
  key: 'A' | 'B' | 'C'
  code: string
  name: string
  instrument: 'azure_ptu' | 'openai_gc' | 'neocloud_top'
  region: string
  dataClass: string
  tenor: '0-3' | '3-6' | '6-12' | '12+'
  unit: string
  refUnit: string
  state: 'draft' | 'published'
  prints: Print[]
  /** Published days (offset from the epoch), each assessed over prints observed on or before it. */
  published: number[]
}

/** Cross-package ids (coordinate with P5-E / P6): the four Series A prints are evidence
 *  packs `evidence_pack:index-seed:A<n>` — no FK exists from market_reference to the pack. */
const SERIES: SeriesSeed[] = [
  {
    key: 'A', code: 'TE.azure_ptu.westeurope.D2.6-12', name: 'Azure PTU · West Europe · D2 · 6-12 months',
    instrument: 'azure_ptu', region: 'westeurope', dataClass: 'D2', tenor: '6-12', unit: '$/PTU-mo', refUnit: 'PTU-month', state: 'published',
    prints: [
      // Four batches, never one print alone (F-3a): the window on day −10 holds six prints, on
      // day −7 eight, on day −3 ten. Twenty different parties, each once, so every published day
      // is an index day (DEFAULT_CAPS: 5 prints, 3 pairs, 40% pair, 30% party).
      { key: 'A1', seller: 'seller-01', buyer: 'buyer-01', rate: '96.4000000000', day: -28, tenorDays: 270 },
      { key: 'A2', seller: 'seller-02', buyer: 'buyer-02', rate: '98.1000000000', day: -28, hour: 1, tenorDays: 250 },
      { key: 'A3', seller: 'seller-03', buyer: 'buyer-03', rate: '95.7500000000', day: -28, hour: 2, tenorDays: 300 },
      { key: 'A4', seller: 'seller-04', buyer: 'buyer-04', rate: '97.2000000000', day: -22, tenorDays: 280 },
      { key: 'A5', seller: 'seller-05', buyer: 'buyer-05', rate: '96.9000000000', day: -22, hour: 1, tenorDays: 260 },
      { key: 'A6', seller: 'seller-06', buyer: 'buyer-06', rate: '97.6000000000', day: -22, hour: 2, tenorDays: 290 },
      { key: 'A7', seller: 'seller-07', buyer: 'buyer-07', rate: '95.3000000000', day: -7, tenorDays: 240 },
      { key: 'A8', seller: 'seller-08', buyer: 'buyer-08', rate: '96.1000000000', day: -7, hour: 1, tenorDays: 275 },
      { key: 'A9', seller: 'seller-09', buyer: 'buyer-09', rate: '97.8000000000', day: -3, tenorDays: 255 },
      { key: 'A10', seller: 'seller-10', buyer: 'buyer-10', rate: '98.4000000000', day: -3, hour: 1, tenorDays: 285 },
    ],
    published: daysBetween(-10, -1),
  },
  {
    key: 'B', code: 'TE.openai_gc.us-east.D2.6-12', name: 'OpenAI GC · US-East · D2 · 6-12 months',
    instrument: 'openai_gc', region: 'us-east', dataClass: 'D2', tenor: '6-12', unit: 'per_unit', refUnit: 'USD', state: 'published',
    prints: [
      // The history (S-1). Batches of two a week, sellers and buyers in rotation so that any three
      // consecutive batches name twelve different parties; the gaps at −118 → −108 → −98 → −87 thin
      // the window to four prints on day −88 (flagged by count), and −35 → −31 → −24 leave six
      // prints on day −15 with two sellers and two buyers twice each (flagged by concentration).
      { key: 'BH01', seller: 'seller-01', buyer: 'buyer-02', rate: '0.5980000000', day: -143, tenorDays: 200 },
      { key: 'BH02', seller: 'seller-02', buyer: 'buyer-03', rate: '0.6040000000', day: -143, tenorDays: 237 },
      { key: 'BH03', seller: 'seller-03', buyer: 'buyer-04', rate: '0.6070000000', day: -136, tenorDays: 274 },
      { key: 'BH04', seller: 'seller-04', buyer: 'buyer-05', rate: '0.6020000000', day: -136, tenorDays: 311 },
      { key: 'BH05', seller: 'seller-05', buyer: 'bosphorus', rate: '0.6110000000', day: -129, tenorDays: 218 },
      { key: 'BH06', seller: 'harbourline', buyer: 'lakeshore', rate: '0.6060000000', day: -129, tenorDays: 255 },
      { key: 'BH07', seller: 'seller-01', buyer: 'buyer-01', rate: '0.6090000000', day: -122, tenorDays: 292 },
      { key: 'BH08', seller: 'seller-02', buyer: 'buyer-02', rate: '0.6140000000', day: -122, tenorDays: 329 },
      { key: 'BH09', seller: 'seller-03', buyer: 'buyer-03', rate: '0.6130000000', day: -118, tenorDays: 236 },
      { key: 'BH10', seller: 'seller-04', buyer: 'buyer-04', rate: '0.6080000000', day: -118, tenorDays: 273 },
      { key: 'BH11', seller: 'seller-05', buyer: 'buyer-05', rate: '0.6050000000', day: -108, tenorDays: 310 },
      { key: 'BH12', seller: 'harbourline', buyer: 'bosphorus', rate: '0.6000000000', day: -108, tenorDays: 217 },
      { key: 'BH13', seller: 'seller-01', buyer: 'lakeshore', rate: '0.5970000000', day: -98, tenorDays: 254 },
      { key: 'BH14', seller: 'seller-02', buyer: 'buyer-01', rate: '0.6010000000', day: -98, tenorDays: 291 },
      { key: 'BH15', seller: 'seller-03', buyer: 'buyer-02', rate: '0.5920000000', day: -87, tenorDays: 328 },
      { key: 'BH16', seller: 'seller-04', buyer: 'buyer-03', rate: '0.5960000000', day: -87, tenorDays: 235 },
      { key: 'BH17', seller: 'seller-05', buyer: 'buyer-04', rate: '0.5900000000', day: -80, tenorDays: 272 },
      { key: 'BH18', seller: 'harbourline', buyer: 'buyer-05', rate: '0.5950000000', day: -80, tenorDays: 309 },
      { key: 'BH19', seller: 'seller-01', buyer: 'bosphorus', rate: '0.5940000000', day: -73, tenorDays: 216 },
      { key: 'BH20', seller: 'seller-02', buyer: 'lakeshore', rate: '0.5890000000', day: -73, tenorDays: 253 },
      { key: 'BH21', seller: 'seller-03', buyer: 'buyer-01', rate: '0.5980000000', day: -66, tenorDays: 290 },
      { key: 'BH22', seller: 'seller-04', buyer: 'buyer-02', rate: '0.6030000000', day: -66, tenorDays: 327 },
      { key: 'BH23', seller: 'seller-05', buyer: 'buyer-03', rate: '0.6060000000', day: -59, tenorDays: 234 },
      { key: 'BH24', seller: 'harbourline', buyer: 'buyer-04', rate: '0.6010000000', day: -59, tenorDays: 271 },
      { key: 'BH25', seller: 'seller-01', buyer: 'buyer-05', rate: '0.6090000000', day: -52, tenorDays: 308 },
      { key: 'BH26', seller: 'seller-02', buyer: 'bosphorus', rate: '0.6140000000', day: -52, tenorDays: 215 },
      { key: 'BH27', seller: 'seller-03', buyer: 'lakeshore', rate: '0.6120000000', day: -45, tenorDays: 252 },
      { key: 'BH28', seller: 'seller-04', buyer: 'buyer-01', rate: '0.6170000000', day: -45, tenorDays: 289 },
      { key: 'BH29', seller: 'seller-05', buyer: 'buyer-02', rate: '0.6150000000', day: -35, tenorDays: 326 },
      { key: 'BH30', seller: 'harbourline', buyer: 'buyer-03', rate: '0.6100000000', day: -35, tenorDays: 233 },
      { key: 'BH31', seller: 'seller-01', buyer: 'buyer-04', rate: '0.6130000000', day: -31, tenorDays: 270 },
      { key: 'BH32', seller: 'seller-02', buyer: 'buyer-05', rate: '0.6180000000', day: -31, tenorDays: 307 },
      // The last thirty days: the seven prints of the last day's window, in three batches.
      { key: 'B1', seller: 'seller-01', buyer: 'buyer-02', rate: '0.6200000000', day: -24, tenorDays: 240 },
      { key: 'B2', seller: 'seller-02', buyer: 'buyer-03', rate: '0.6350000000', day: -24, hour: 1, tenorDays: 260 },
      { key: 'B3', seller: 'seller-03', buyer: 'buyer-04', rate: '0.6100000000', day: -14, tenorDays: 220 },
      { key: 'B4', seller: 'seller-04', buyer: 'buyer-05', rate: '0.6275000000', day: -14, hour: 1, tenorDays: 300 },
      { key: 'B5', seller: 'seller-05', buyer: 'buyer-01', rate: '0.6150000000', day: -14, hour: 2, tenorDays: 280 },
      { key: 'B6', seller: 'meridian', buyer: 'bosphorus', rate: '0.6400000000', day: -1, hour: 3, tenorDays: 250 },
      { key: 'B7', seller: 'seller-01', buyer: 'buyer-01', rate: '0.6300000000', day: -1, hour: 2, tenorDays: 230 },
      // The outlier hold (20 §5 (ii)): outside the band of the last unflagged point; still settled.
      { key: 'B8', seller: 'harbourline', buyer: 'lakeshore', rate: '0.9100000000', day: -1, hour: 5, tenorDays: 240, held: true },
    ],
    published: daysBetween(-120, -1),
  },
  {
    key: 'C', code: 'TE.neocloud_top.us-east.D2.0-3', name: 'Neocloud GPU-hour · US-East · D2 · 0-3 months',
    instrument: 'neocloud_top', region: 'us-east', dataClass: 'D2', tenor: '0-3', unit: '$/GPU-hr', refUnit: 'GPU-hour', state: 'published',
    prints: [
      { key: 'C1', seller: 'seller-05', buyer: 'buyer-02', rate: '2.4100000000', day: -9, tenorDays: 60 },
      { key: 'C2', seller: 'seller-02', buyer: 'buyer-05', rate: '2.3500000000', day: -6, tenorDays: 45 },
    ],
    published: [-2, -1],
  },
]

const WINDOW_DAYS = 30

/** Every offset from `from` to `to`, inclusive, ascending. */
function daysBetween(from: number, to: number): number[] {
  const out: number[] = []
  for (let d = from; d <= to; d++) out.push(d)
  return out
}

export type SeedRow = ReferenceRow & { print: Print }

/** The candidate rows of a series' prints, as lib/index/assessment.ts reads them. */
export function referenceRows(s: SeriesSeed): SeedRow[] {
  return s.prints.map((p) => {
    const observed = fromEpoch(p.day, p.hour ?? 0)
    return {
      id: id(`index:ref:${p.key}`), basis: 'desk_brokered', rate: p.rate, observedAt: iso(observed), tenorEnd: iso(fromEpoch(p.day + p.tenorDays)),
      sellerTenantId: id(`tenant:${p.seller}`), buyerTenantId: id(`tenant:${p.buyer}`), isPrint: true, deskPrincipal: false, heldForReview: p.held ?? false, units: null, print: p,
    }
  })
}

export type AssessedDay = { day: number; asOf: string; window: SeedRow[]; assessment: Assessment }

/** Each published day of a series, assessed over the prints observed in the thirty days up to
 *  the end of that day (UTC) — the value, counts, flags and weights the seed then stores. Pure:
 *  the S-1 tests read the same function the seed writes from. */
export function assessedDays(s: SeriesSeed): AssessedDay[] {
  const rows = referenceRows(s)
  return s.published.map((day) => {
    const endOfDay = fromEpoch(day + 1).getTime() - (fromEpoch(0).getTime() % 86_400_000)
    const startOfWindow = endOfDay - WINDOW_DAYS * 86_400_000
    const window = rows.filter((r) => {
      const t = Date.parse(r.observedAt)
      return t < endOfDay && t >= startOfWindow
    })
    return { day, asOf: dateFromEpoch(day), window, assessment: assessWindow(window, DEFAULT_CAPS) }
  })
}

/** The seeded series, for the S-1 tests. */
export function seededSeries(): readonly SeriesSeed[] {
  return SERIES
}

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const user = (k: string) => id(`user:${k}`)
  const tenant = (k: string) => id(`tenant:${k}`)
  const chair = user('oversight-chair')
  const admin = user('index-admin')

  const doc = async (key: string, kind: string, body: string, uploadedBy: string, daysAgo: number, mime = 'text/plain; charset=utf-8') => {
    const hash = sha(body)
    const storageKey = `index/${kind.slice('index.'.length)}/${hash}`
    await sql`INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size, created_at)
              VALUES (${storageKey}, ${Buffer.from(body, 'utf8')}, ${mime}, ${hash}, ${Buffer.byteLength(body, 'utf8')}, ${fromEpoch(daysAgo)})
              ON CONFLICT (storage_key) DO NOTHING`
    await sql`INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
              VALUES (${id(`index:doc:${key}`)}, NULL, ${kind}, ${storageKey}, ${hash}, ${Buffer.byteLength(body, 'utf8')}, ${mime}, ${uploadedBy}, ${fromEpoch(daysAgo)})
              ON CONFLICT (id) DO NOTHING`
    return { id: id(`index:doc:${key}`), sha256: hash }
  }

  // ── the committee (04 §8.4.1 (2); ADR-16) — before any decision ──────────────────────
  // The demo set's one oversight seat (plan Part 4b: "restore-a-series needs two; accepted").
  const members: { key: string; name: string; independent: boolean; clean: boolean; provider: string | null }[] = [
    { key: 'oversight-chair', name: 'Independent Chair', independent: true, clean: true, provider: null },
  ]
  for (const m of members) {
    await sql`INSERT INTO index.oversight_member (id, user_id, display_name, independent, no_venue_volume_interest, provider_tenant_id, appointed_at)
              VALUES (${id(`index:member:${m.key}`)}, ${user(m.key)}, ${m.name}, ${m.independent}, ${m.clean}, ${m.provider ? tenant(m.provider) : null}, ${fromEpoch(-300)})
              ON CONFLICT (id) DO NOTHING`
  }

  // ── GOV1 — before the first unflagged point (the guard reads it) ─────────────────────
  const entityDoc = await doc('entity-record', 'index.entity_record', 'Certificate of incorporation (fixture): Exchange of AI Index Administration, a separate legal entity with its own accounts, staff, systems and independent chair.', admin, -400)
  await sql`INSERT INTO index.entity_record (id, legal_name, registration_number, jurisdiction, incorporated_at, independent_chair_user_id, document_id, created_at)
            VALUES (${id('index:entity')}, 'Exchange of AI Index Administration', 'TR-SEED-IDX-001', 'TR', ${dateFromEpoch(-400)}, ${chair}, ${entityDoc.id}, ${fromEpoch(-399)})
            ON CONFLICT (id) DO NOTHING`

  // ── series, prints, points ───────────────────────────────────────────────────────────
  let printCount = 0
  let pointCount = 0
  for (const s of SERIES) {
    const seriesId = id(`index:series:${s.key}`)
    await sql`INSERT INTO index.series (id, code, display_name, instrument, region, data_class, tenor_bucket, unit, currency, methodology_id, state, cessation_fallback, created_at)
              VALUES (${seriesId}, ${s.code}, ${s.name}, ${s.instrument}::market.instrument_kind, ${s.region}, ${s.dataClass}, ${s.tenor}, ${s.unit}, 'USD',
                      (SELECT id FROM index.methodology WHERE version = 'ref-v0'), ${s.state}::index.series_state,
                      'cash-settles at the last unflagged point (04 §8.3)', ${fromEpoch(-120)})
              ON CONFLICT (id) DO NOTHING`

    for (const p of s.prints) {
      const observed = fromEpoch(p.day, p.hour ?? 0)
      const refId = id(`index:ref:${p.key}`)
      const seller = tenant(p.seller)
      const buyer = tenant(p.buyer)
      const [a, b] = [seller, buyer].sort()
      const pack = id(`evidence_pack:index-seed:${p.key}`)
      await sql`INSERT INTO index.market_reference (
                  id, instrument, region, data_class, tenor_start, tenor_end, basis, unit, rate, currency, n_inputs, methodology_version,
                  effective_from, observed_at, consent_instrument_ref, countersignature_ref, desk_principal, evidence_pack_id,
                  seller_tenant_id, buyer_tenant_id, pair_key, contributor_tenant_id, is_print, held_for_review, hold_reason, created_at)
                VALUES (${refId}, ${s.instrument}::market.instrument_kind, ${s.region}, ${s.dataClass}, ${observed}, ${fromEpoch(p.day + p.tenorDays)},
                  'desk_brokered', ${s.refUnit}, ${p.rate}, 'USD', 1, 'ref-v0', ${observed}, ${observed},
                  ${`${id(`consent_instrument:index-seed:${p.key}`)}:${sha(`consent:${p.key}`)}`}, ${`${pack}:${sha(`pack:${p.key}`)}`}, false, ${pack},
                  ${seller}, ${buyer}, ${sha(`${a}|${b}`)}, ${seller}, true, ${p.held ?? false}, ${p.held ? 'outlier_band' : null}, ${observed})
                ON CONFLICT (id) DO NOTHING`
      printCount++
    }

    let prevBasket: Assessment['basket'] | null = null
    let prevAsOf: string | null = null
    for (const { day, asOf, assessment: a } of assessedDays(s)) {
      const d = a.draft
      const pointId = id(`index:point:${s.key}:${day}:r0`)
      const publishedAt = fromEpoch(day, 9) // 18:00 UTC on the as-of day (epoch is 09:00)
      await sql`INSERT INTO index.series_point (
                  id, series_id, as_of, revision_no, value, value_p10, value_p90, currency, n_tx, n_pairs, max_pair_share, max_contributor_share,
                  basis_composition, flagged, flag_reason, attribution, methodology_version, published_at, created_at)
                VALUES (${pointId}, ${seriesId}, ${asOf}, 0, ${decStr(d.value)}, ${decStr(d.p10)}, ${decStr(d.p90)}, 'USD', ${d.nTx}, ${d.nPairs},
                  ${share4(d.maxPairShare)}, ${share4(d.maxContributorShare)}, ${sql.json(compositionJson(d))}, ${d.flagged},
                  ${d.flagged ? d.flagReason.join(',') : null}, ${sql.json(attributionJson(prevBasket, a.basket, prevAsOf))}, 'ref-v0', ${publishedAt}, ${fromEpoch(day, 8)})
                ON CONFLICT (id) DO NOTHING`
      for (const c of a.decisions) {
        await sql`INSERT INTO index.series_point_input (id, series_point_id, market_reference_id, weight, included, exclusion_reason, decided_by, at)
                  VALUES (${id(`index:input:${s.key}:${day}:${c.referenceId}`)}, ${pointId}, ${c.referenceId}, ${c.weight}, ${c.included}, ${c.exclusionReason}, ${admin}, ${fromEpoch(day, 8)})
                  ON CONFLICT (id) DO NOTHING`
      }
      prevBasket = a.basket
      prevAsOf = asOf
      pointCount++

      // One revision inside the window (04 §8.5): Series B's last day, corrected two hours
      // before the epoch, reason published.
      if (s.key === 'B' && day === -1) {
        const revId = id(`index:point:${s.key}:${day}:r1`)
        const corrected = decStr(d.value.sub('0.0010000000'))
        await sql`INSERT INTO index.series_point (
                    id, series_id, as_of, revision_no, value, value_p10, value_p90, currency, n_tx, n_pairs, max_pair_share, max_contributor_share,
                    basis_composition, flagged, flag_reason, attribution, methodology_version, published_at, revised_at, revision_reason, created_at)
                  VALUES (${revId}, ${seriesId}, ${asOf}, 1, ${corrected}, ${decStr(d.p10)}, ${decStr(d.p90)}, 'USD', ${d.nTx}, ${d.nPairs},
                    ${share4(d.maxPairShare)}, ${share4(d.maxContributorShare)}, ${sql.json(compositionJson(d))}, ${d.flagged}, null,
                    ${sql.json(attributionJson(null, a.basket, null))}, 'ref-v0', ${publishedAt}, ${fromEpoch(0, -2)},
                    'data error: one print was keyed against the wrong settlement date and entered the window twice; corrected from the evidence pack', ${fromEpoch(0, -2)})
                  ON CONFLICT (id) DO NOTHING`
        for (const c of a.decisions) {
          await sql`INSERT INTO index.series_point_input (id, series_point_id, market_reference_id, weight, included, exclusion_reason, decided_by, at)
                    VALUES (${id(`index:input:${s.key}:${day}:r1:${c.referenceId}`)}, ${revId}, ${c.referenceId}, ${c.weight}, ${c.included}, ${c.exclusionReason}, ${admin}, ${fromEpoch(0, -2)})
                    ON CONFLICT (id) DO NOTHING`
        }
        await sql`INSERT INTO index.revision (id, series_point_id, old_value, new_value, currency, reason, published_at)
                  VALUES (${id('index:revision:B:-1')}, ${revId}, ${decStr(d.value)}, ${corrected}, 'USD',
                    'data error: one print was keyed against the wrong settlement date and entered the window twice; corrected from the evidence pack', ${fromEpoch(0, -2)})
                  ON CONFLICT (id) DO NOTHING`
      }
    }
  }
  // The revision's attribution: recomputed against day -2's basket is identical to r0's, so r1
  // carries r0's attribution instead of a zero one.
  await sql`UPDATE index.series_point r1 SET attribution = r0.attribution
              FROM index.series_point r0
             WHERE r1.id = ${id('index:point:B:-1:r1')} AND r0.id = ${id('index:point:B:-1:r0')} AND r1.attribution <> r0.attribution`

  // ── lower ranks: verified committed rates and an expired quote ────────────────────────
  const lower = [
    { key: 'observed_bilateral:seed:northwind:azure-ptu', basis: 'observed_bilateral', instrument: 'azure_ptu', region: 'westeurope', unit: 'PTU-month', rate: '118.0000000000', day: -60, contributor: 'northwind' },
    { key: 'observed_bilateral:seed:anadolu-enerji:azure-ptu', basis: 'observed_bilateral', instrument: 'azure_ptu', region: 'westeurope', unit: 'PTU-month', rate: '121.5000000000', day: -45, contributor: 'anadolu-enerji' },
    { key: 'venue_quote:seed:quote:expired-openai-gc', basis: 'venue_quote', instrument: 'openai_gc', region: 'us-east', unit: 'USD', rate: '0.6600000000', day: -3, contributor: 'seller-04' },
  ]
  for (const r of lower) {
    await sql`INSERT INTO index.market_reference (id, instrument, region, data_class, basis, unit, rate, currency, n_inputs, methodology_version,
                effective_from, observed_at, contributor_tenant_id, is_print, created_at)
              VALUES (${id(`index:ref:${r.key}`)}, ${r.instrument}::market.instrument_kind, ${r.region}, 'D2', ${r.basis}::index.reference_basis, ${r.unit}, ${r.rate},
                'USD', 1, 'ref-v0', ${fromEpoch(r.day)}, ${fromEpoch(r.day)}, ${tenant(r.contributor)}, false, ${fromEpoch(r.day)})
              ON CONFLICT (id) DO NOTHING`
  }

  // ── methodology proposals: one rejected with minutes, one pending ────────────────────
  const rejectedBody = JSON.stringify({
    version: 'ref-v0-outlier-wide', base_version: 'ref-v0', material: true, proposed_by: admin,
    rationale: 'Widen the outlier band so fewer prints are held for review while the sample is small.',
    params: { outlier_band: 0.5 },
  })
  const rejected = await doc('proposal-rejected', 'index.methodology_proposal', rejectedBody, admin, -40, 'application/json')
  const minutes = await doc('minutes-rejected', 'index.minutes', 'Minutes (fixture): the committee rejects the proposal to widen the outlier band. A wider band would let a wash print into the reference while the window is thin, which is the manipulation the hold exists to catch. Rejection recorded; management disagreed in writing.', chair, -35)
  await sql`INSERT INTO index.oversight_decision (id, kind, subject_ref, decided_at, outcome, minutes_document_id, rejected_by, note)
            VALUES (${id('index:decision:rejected-outlier-wide')}, 'methodology_change', ${`methodology_proposal:${rejected.id}`}, ${fromEpoch(-35)}, 'rejected', ${minutes.id},
                    ${sql.array([chair], 2950)}, 'documented rejection (04 §8.4.1 (2))')
            ON CONFLICT (id) DO NOTHING`
  const pendingBody = JSON.stringify({
    version: 'ref-v0.1', base_version: 'ref-v0', material: true, proposed_by: admin,
    rationale: 'State the assessment window in the signed record instead of relying on the default.',
    params: { assessment_window_days: 30 },
  })
  await doc('proposal-pending', 'index.methodology_proposal', pendingBody, admin, -2, 'application/json')

  // ── contributors (04 §8.4) ───────────────────────────────────────────────────────────
  const code = await doc('contributor-code', 'index.contributor_code', 'Contributor code of conduct (fixture): submission standards, record retention, internal challenge, a named accountable submitter, disclosure of positions that would benefit from a submission.', admin, -500)
  const contributors = [
    { key: 'northwind', signed: -400, quarterly: -120, disclosure: { azure_ptu: 'long committed capacity, westeurope' } },
    { key: 'anadolu-enerji', signed: -100, quarterly: -30, disclosure: {} },
  ]
  for (const c of contributors) {
    await sql`INSERT INTO index.contributor (id, tenant_id, accountable_submitter_user_id, code_of_conduct_document_id, signed_at, quarterly_attested_at, position_disclosure, active)
              VALUES (${id(`index:contributor:${c.key}`)}, ${tenant(c.key)},
                      (SELECT m.user_id FROM auth.member m WHERE m.organization_id = ${tenant(c.key)} AND m.role = 'owner' ORDER BY m.created_at LIMIT 1),
                      ${code.id}, ${fromEpoch(c.signed)}, ${fromEpoch(c.quarterly)}, ${sql.json(c.disclosure)}, true)
              ON CONFLICT (id) DO NOTHING`
  }

  // ── the conflicts register (04 §8.4.1 (3)) — SEED_SCENARIO=gate only ─────────────────
  //    The demo set holds no index analyst, so the walkthrough has no declared conflict; the
  //    gate's coverage seat for the role (demo-set.ts COVERAGE_SEATS) declares one, reviewed by
  //    the independent chair, for Invariant 12's perimeter file. Never in the founder's demo.
  if (ctx.scenario === 'gate') {
    await sql`INSERT INTO index.coi_register (id, user_id, nature, declared_at, mitigation, reviewed_by, reviewed_at)
              VALUES (${id('index:coi:coverage-index_analyst')}, ${user('coverage-index_analyst')}, 'Spouse employed by a GPU rental provider outside the published series', ${fromEpoch(-200)},
                      'Recused from any expert-judgment input on neocloud series', ${chair}, ${fromEpoch(-199)})
              ON CONFLICT (id) DO NOTHING`
  }

  // ── the barrier test (04 §8.4.1 (4)) ───────────────────────────────────────────────
  const test = await doc('barrier-test', 'index.barrier_test', 'Annual information-barrier test (fixture): attempted reads of desk and market tables as app_index were refused; a desk seat opening /index was refused and recorded as barrier_crossing_attempt; no shared personnel found.', admin, -60)
  await sql`INSERT INTO index.barrier_test_log (id, tested_at, tester_user_id, findings, document_id)
            VALUES (${id('index:barrier-test:annual')}, ${fromEpoch(-60)}, ${admin}, ${sql.json({ result: 'held', document_sha256: test.sha256 })}, ${test.id})
            ON CONFLICT (id) DO NOTHING`

  // ── licences for two tenants (05 §5) ─────────────────────────────────────────────────
  const licences = [
    { key: 'anadolu-enerji', kind: 'feed', from: -30, to: 335 },
    { key: 'bosphorus', kind: 'terminal', from: -10, to: 355 },
  ]
  for (const l of licences) {
    await sql`INSERT INTO index.licence (id, tenant_id, kind, price_amount, currency, period, per_contract_amount, seats, starts_on, ends_on, active)
              SELECT ${id(`index:licence:${l.key}`)}, ${tenant(l.key)}, t.kind, t.price_amount, t.currency, t.period, t.per_contract_amount, 1,
                     ${dateFromEpoch(l.from)}, ${dateFromEpoch(l.to)}, true
                FROM index.licence t WHERE t.tenant_id IS NULL AND t.kind = ${l.kind}::index.licence_tier
              ON CONFLICT (id) DO NOTHING`
  }

  // ── cessation policy (P13) ───────────────────────────────────────────────────────────
  await doc('cessation-v1', 'index.cessation_policy', 'Cessation and transition policy (fixture), version one. A series flagged on three consecutive days is suspended. A series suspended for twenty business days is de-listed, and any contract referencing it settles at the last unflagged point. The fallback for each series is named on the series record.', admin, -90)

  log(`  index-area: ${SERIES.length} series, ${printCount} prints, ${pointCount} published points, ${lower.length} lower-rank rows, committee, entity, contributors, licences`)
}
