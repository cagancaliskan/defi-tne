/* Invariant 5 — ADR-02; 08 §2.4; 20 §5.
   SOURCE  `domain/screen`: while the comparator is list_rate_equivalent only the 60%-below
           floor and the own-rate limb apply (no amber band); index bands 0.45/0.65 apply only
           with an index comparator; the red counter re-audits at 3 in 30 days and suspends at 5.
   DATA    every seeded red rejection and amber hold carries its screen_basis. */
import { afterAll, describe, expect, it } from 'vitest'

import { redCounter, screen } from '@/domain/screen'
import { catalog, closePerimeterDb, describeDb } from '../helpers/perimeter'

const TITLE = 'Inv 5 · Screening per ADR-02; three red attempts in 30 days → provenance re-audit task, five → suspended'
const at = '2026-09-14T09:00:00Z'
const list = (value: string) => ({ kind: 'list_rate_equivalent' as const, value, ref: 'pp', observedAt: at })
const index = (value: string) => ({ kind: 'index' as const, value, ref: 'TE.x', observedAt: at })

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('list comparator: red below 0.40 of list, green at 0.40 — and never amber (the index bands are not applied to list)', () => {
    expect(screen('39.99', list('100'), '10').band).toBe('red')
    expect(screen('40', list('100'), '10').band).toBe('green')
    expect(screen('50', list('100'), '10').band).toBe('green') // 0.50 would be amber against an index; not against list
  })

  it('the second red limb: below 0.45 × the seller\'s own attested rate', () => {
    expect(screen('44', list('50'), '100').band).toBe('red')
    expect(screen('45', list('50'), '100').band).toBe('green')
  })

  it('index comparator: red < 0.45, amber 0.45–0.65 with a distress attestation and a 4-business-hour review, green ≥ 0.65', () => {
    expect(screen('44', index('100'), '10').band).toBe('red')
    const amber = screen('50', index('100'), '10')
    expect(amber.band).toBe('amber')
    expect(amber.requiresDistressAttestation).toBe(true)
    expect(amber.reviewDueHours).toBe(4)
    expect(screen('65', index('100'), '10').band).toBe('green')
  })

  it('a rejection or hold always carries the basis it was decided on', () => {
    const r = screen('10', list('100'), '10')
    expect(r.screenBasis).toMatchObject({ comparatorKind: 'list_rate_equivalent', comparatorRef: 'pp' })
  })

  it('three red attempts in thirty days re-audit; five suspend; old attempts fall out', () => {
    const now = new Date(at)
    const day = (d: number) => ({ at: new Date(now.getTime() - d * 86_400_000) })
    expect(redCounter([day(1), day(2)], now).action).toBeNull()
    expect(redCounter([day(1), day(2), day(3)], now).action).toBe('reaudit')
    expect(redCounter([day(1), day(2), day(3), day(4), day(5)], now).action).toBe('suspend')
    expect(redCounter([day(1), day(2), day(31), day(40), day(50)], now).action).toBeNull()
  })
})

describeDb(`${TITLE} — the seeded rejections and holds`, () => {
  it('every red rejection and every amber hold in the walkthrough seed stores its screen_basis', async () => {
    const bad = await catalog((sql) => sql<{ id: string }[]>`
      SELECT id::text FROM market.listing WHERE screen_band IN ('red','amber') AND screen_basis IS NULL`)
    expect(bad).toEqual([])
    const [n] = await catalog((sql) => sql<{ n: number }[]>`SELECT count(*)::int AS n FROM market.listing WHERE screen_band IN ('red','amber')`)
    expect(n.n).toBeGreaterThan(0)
  })
})
