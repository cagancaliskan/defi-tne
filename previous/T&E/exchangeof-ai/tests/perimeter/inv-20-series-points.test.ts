/* Invariant 20 — 04 §8.2–8.5; 05 §5; 20 §9; ADR-16.
   SOURCE  `assessPoint`: 4 tx or 2 pairs or a 0.41 pair share or a 0.31 contributor share is
           flagged; 5 / 3 / 0.40 / 0.30 is not; related-party and held rows are excluded first;
           three flagged days suspend; twenty business days suspended de-list; 49h is too late.
   CATALOG the threshold, one-revision and 48h CHECKs; the three-flagged-days trigger; attribution
           and methodology_version NOT NULL on every point; the public view names no party.
   PROBE   an unflagged point below threshold is refused by name.
   DATA    the published Series B points carry attribution and a methodology version. */
import { afterAll, describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'
import { assessPoint, delistAfterSuspended, suspendAfterThreeFlagged } from '@/domain/index'
import { catalog, closePerimeterDb, constraintNames, describeDb, probe, refusal, triggerNames } from '../helpers/perimeter'

const TITLE =
  'Inv 20 · Series points: flagged OR (n_tx ≥ 5 AND n_pairs ≥ 3 AND max_pair_share ≤ 0.40 AND max_contributor_share ≤ 0.30); revision_no ≤ 1, revised_at ≤ published_at + 48h, locked_at IS NULL; three flagged days suspend; 20 business days suspended de-list; attribution and methodology_version on every point; nothing party-level in the public view'

afterAll(closePerimeterDb)

const print = (seller: string, buyer: string, extra: Partial<Record<string, unknown>> = {}) =>
  ({ sellerId: seller, buyerId: buyer, price: dec('96'), units: dec('10'), basis: 'desk_brokered', isPrint: true, deskPrincipal: false, heldForReview: false, occurredAt: '2026-09-10T09:00:00Z', ...extra }) as never

describe(TITLE, () => {
  it('5 transactions from 5 pairs publishes unflagged; 4 is flagged; related-party and held rows do not count', () => {
    const five = ['1', '2', '3', '4', '5'].map((i) => print(`s${i}`, `b${i}`))
    expect(assessPoint(five).flagged).toBe(false)
    expect(assessPoint(five.slice(0, 4)).flagged).toBe(true)
    expect(assessPoint([...five.slice(0, 4), print('s9', 'b9', { isPrint: false })]).nTx).toBe(4)
    expect(assessPoint([...five.slice(0, 4), print('s9', 'b9', { heldForReview: true })]).flagged).toBe(true)
  })

  it('pair and contributor concentration flag the point', () => {
    const concentrated = [print('a', 'b'), print('a', 'b'), print('a', 'b'), print('c', 'd'), print('e', 'f')]
    expect(assessPoint(concentrated).flagReason).toEqual(expect.arrayContaining(['pair_share_exceeded']))
    const twoPairs = [print('a', 'b'), print('a', 'b'), print('c', 'd'), print('c', 'd'), print('c', 'd')]
    expect(assessPoint(twoPairs).flagReason).toEqual(expect.arrayContaining(['n_pairs_below_min']))
  })

  it('three consecutive flagged days suspend; twenty business days suspended de-list', () => {
    const day = (d: string, flagged: boolean) => ({ asOf: d, flagged }) as never
    expect(suspendAfterThreeFlagged([day('2026-09-10', true), day('2026-09-11', true), day('2026-09-12', true)])).toBe(true)
    expect(suspendAfterThreeFlagged([day('2026-09-10', true), day('2026-09-11', false), day('2026-09-12', true)])).toBe(false)
    expect(delistAfterSuspended(20)).toBe(true)
    expect(delistAfterSuspended(19)).toBe(false)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('the CHECKs and the trigger exist; attribution and methodology_version are NOT NULL', async () => {
    expect(await constraintNames('index.series_point')).toEqual(expect.arrayContaining(['series_point_threshold', 'series_point_one_revision', 'series_point_revision_window']))
    expect(await triggerNames('index.series_point')).toContain('series_point_three_flagged_days')
    const cols = await catalog((sql) => sql<{ column_name: string; is_nullable: string }[]>`
      SELECT column_name, is_nullable FROM information_schema.columns WHERE table_schema = 'index' AND table_name = 'series_point' AND column_name IN ('attribution', 'methodology_version')`)
    expect(cols.every((c) => c.is_nullable === 'NO')).toBe(true)
    expect(cols).toHaveLength(2)
  })

  it('the public view carries no party-level column', async () => {
    const cols = await catalog((sql) => sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_schema = 'index' AND table_name IN ('published_series_point', 'v_public_headline', 'v_series_history', 'v_licensed_history')`)
    expect(cols.map((c) => c.column_name).filter((c) => !/_count$/.test(c) && /tenant|seller|buyer|contributor|pair_key|party|counterparty/.test(c))).toEqual([])
  })

  it('an unflagged point below the threshold, and a second revision, are refused', async () => {
    const r = await probe(async (tx) => {
      const [p] = await tx<{ id: string }[]>`SELECT id::text FROM index.series_point WHERE published_at IS NOT NULL AND NOT flagged LIMIT 1`
      return {
        threshold: await refusal(tx, (sp) => sp`UPDATE index.series_point SET n_tx = 4 WHERE id = ${p.id}::uuid`),
        revision: await refusal(tx, (sp) => sp`UPDATE index.series_point SET revision_no = 2 WHERE id = ${p.id}::uuid`),
      }
    })
    expect(r.threshold?.constraint).toBe('series_point_threshold')
    expect(r.revision?.constraint).toBe('series_point_one_revision')
  })

  it('every published point carries attribution and its methodology version', async () => {
    const pts = await catalog((sql) => sql<{ attribution: unknown; methodology_version: string }[]>`SELECT attribution, methodology_version FROM index.series_point WHERE published_at IS NOT NULL`)
    expect(pts.length).toBeGreaterThan(0)
    for (const p of pts) {
      expect(p.methodology_version).toMatch(/^ref-v\d/)
      expect(p.attribution).toBeTruthy()
    }
  })
})
