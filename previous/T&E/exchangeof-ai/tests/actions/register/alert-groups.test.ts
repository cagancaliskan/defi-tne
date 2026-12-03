/* The alerts inbox's grouping (components/register/alert-groups.ts, 24 Sep 2026): one row
   per commitment or subject, the most serious alert as its headline, urgent first, and a
   "Got it" whose ids are only ever the group's OPEN alerts. Pure — no database, no JSX. */
import { describe, expect, it } from 'vitest'

import { ACK_CAP, TYPE_RANK, cooldownPhrase, groupOpen, isOpen, openKindOf, partition, subjectOf, targetOf } from '@/components/register/alert-groups'
import { ALERT_TYPE } from '@/domain/enums'
import type { AlertRow } from '@/lib/queries/register/governance'
import { routes } from '@/lib/routes'

let seq = 0
/** A uuid-shaped id that sorts with its creation order, and an instant `h` hours into the day. */
const idOf = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const at = (h: number) => `2026-09-${String(10 + Math.floor(h / 24)).padStart(2, '0')}T${String(h % 24).padStart(2, '0')}:00:00.000Z`

function alert(over: Partial<AlertRow> & { h?: number } = {}): AlertRow {
  const { h = 0, ...rest } = over
  seq += 1
  return {
    id: idOf(seq),
    alertType: 'strand_risk_opened',
    commitmentId: 'c-1',
    commitmentLabel: 'Northwind credits',
    bucket: `b-${seq}`,
    severity: 'info',
    firedAt: at(h),
    suppressedReason: null,
    acknowledgedAt: null,
    ...rest,
  }
}

describe('partition', () => {
  it('open is neither acknowledged nor suppressed; earlier is the rest, newest first', () => {
    const open = alert({ h: 1 })
    const seen = alert({ h: 2, acknowledgedAt: at(3) })
    const muted = alert({ h: 5, suppressedReason: 'cooldown' })
    const both = alert({ h: 4, acknowledgedAt: at(6), suppressedReason: 'open_desk_engagement' })
    const r = partition([seen, open, muted, both])
    expect(r.open.map((a) => a.id)).toEqual([open.id])
    expect(r.earlier.map((a) => a.id)).toEqual([muted.id, both.id, seen.id])
    expect(isOpen(open)).toBe(true)
    expect(isOpen(seen)).toBe(false)
    expect(isOpen(muted)).toBe(false)
  })
})

describe('groupOpen', () => {
  it('groups by commitment, and by subject when an alert names no commitment', () => {
    const groups = groupOpen([
      alert({ commitmentId: 'c-1', alertType: 'strand_risk_opened', h: 1 }),
      alert({ commitmentId: 'c-1', alertType: 'commitment_expiring', h: 2 }),
      alert({ commitmentId: 'c-2', commitmentLabel: 'Azure PTU East', alertType: 'run_rate_break', h: 3 }),
      alert({ commitmentId: null, commitmentLabel: null, alertType: 'ingest_stale', h: 4 }),
      alert({ commitmentId: null, commitmentLabel: null, alertType: 'price_change_detected', h: 5 }),
      alert({ commitmentId: null, commitmentLabel: null, alertType: 'substitution_signal', h: 6 }),
      alert({ commitmentId: null, commitmentLabel: null, alertType: 'ingest_stale', h: 7 }),
    ])
    const keys = groups.map((g) => g.key).sort()
    expect(keys).toEqual(['c-1', 'c-2', 'subject:models', 'subject:prices', 'subject:sources'])
    expect(groups.find((g) => g.key === 'c-1')?.ids).toHaveLength(2)
    expect(groups.find((g) => g.key === 'subject:sources')?.ids).toHaveLength(2)
    expect(groups.find((g) => g.key === 'c-2')?.label).toBe('Azure PTU East')
    expect(groups.find((g) => g.key === 'subject:sources')?.label).toBeNull()
  })

  it('the headline is the lowest rank, ties broken by the newest; `also` is the other types once each, in rank order', () => {
    const older = alert({ alertType: 'strand_risk_critical', h: 1 })
    const newer = alert({ alertType: 'strand_risk_critical', h: 9 })
    const [g] = groupOpen([
      alert({ alertType: 'commitment_expiring', h: 20 }),
      older,
      alert({ alertType: 'strand_risk_opened', h: 12 }),
      newer,
      alert({ alertType: 'commitment_expiring', h: 21 }),
    ])
    expect(g.head.id).toBe(newer.id)
    expect(g.head.alertType).toBe('strand_risk_critical')
    expect(g.also).toEqual(['strand_risk_opened', 'commitment_expiring'])
    expect(g.latest).toBe(at(21))
  })

  it('is urgent only when an OPEN alert in it is critical', () => {
    const groups = groupOpen([
      alert({ commitmentId: 'c-1', severity: 'critical', acknowledgedAt: at(2) }),
      alert({ commitmentId: 'c-1', severity: 'warning' }),
      alert({ commitmentId: 'c-2', severity: 'critical', suppressedReason: 'cooldown' }),
      alert({ commitmentId: 'c-2', severity: 'info' }),
      alert({ commitmentId: 'c-3', severity: 'critical' }),
    ])
    expect(Object.fromEntries(groups.map((g) => [g.key, g.urgent]))).toEqual({ 'c-1': false, 'c-2': false, 'c-3': true })
  })

  it('orders urgent first, then the headline rank, then the newest', () => {
    const groups = groupOpen([
      alert({ commitmentId: 'a', alertType: 'strand_lock_imminent', h: 1 }),
      alert({ commitmentId: 'b', alertType: 'commitment_expiring', severity: 'critical', h: 2 }),
      alert({ commitmentId: 'c', alertType: 'strand_risk_opened', h: 3 }),
      alert({ commitmentId: 'd', alertType: 'strand_risk_opened', h: 8 }),
      alert({ commitmentId: 'e', alertType: 'strand_risk_critical', severity: 'critical', h: 4 }),
    ])
    expect(groups.map((g) => g.key)).toEqual(['e', 'b', 'a', 'd', 'c'])
  })

  it("a group's ids never include a suppressed or acknowledged alert, whatever it is handed", () => {
    const open = alert({ h: 3 })
    const seen = alert({ h: 4, acknowledgedAt: at(5) })
    const muted = alert({ h: 6, suppressedReason: 'forecast_low_quality' })
    const [g] = groupOpen([open, seen, muted])
    expect(g.ids).toEqual([open.id])
    expect(g.latest).toBe(open.firedAt)
    expect(groupOpen([seen, muted])).toEqual([])
  })

  it("caps a group's ids at fifty — the action's own limit — keeping the newest", () => {
    const many = Array.from({ length: ACK_CAP + 7 }, (_, i) => alert({ h: i }))
    const [g] = groupOpen(many)
    expect(ACK_CAP).toBe(50)
    expect(g.ids).toHaveLength(50)
    expect(g.ids[0]).toBe(many[many.length - 1].id)
    expect(g.ids).not.toContain(many[0].id)
  })
})

describe('subjects and targets', () => {
  it('every alert type has a subject, a target and an Open button, with or without a commitment', () => {
    expect(Object.keys(TYPE_RANK).sort()).toEqual([...ALERT_TYPE].sort())
    for (const alertType of ALERT_TYPE) {
      for (const commitmentId of ['c-9', null]) {
        const subject = subjectOf({ alertType, commitmentId })
        expect(['commitment', 'sources', 'prices', 'models', 'usage'], `${alertType}/${commitmentId}`).toContain(subject)
        // A billing source is Settings › Connections since B1-R (W4); everything else is the register's.
        expect(targetOf(subject, commitmentId), `${alertType}/${commitmentId}`).toMatch(subject === 'sources' ? /^\/settings\?section=connections$/ : /^\/register\//)
        expect(['commitment', 'sources', 'prices', 'usage']).toContain(openKindOf(subject))
      }
    }
  })

  it('a commitment wins; without one, the type names the subject', () => {
    expect(subjectOf({ alertType: 'ingest_stale', commitmentId: 'c-1' })).toBe('commitment')
    expect(subjectOf({ alertType: 'ingest_stale', commitmentId: null })).toBe('sources')
    expect(subjectOf({ alertType: 'price_change_detected', commitmentId: null })).toBe('prices')
    expect(subjectOf({ alertType: 'substitution_signal', commitmentId: null })).toBe('models')
    expect(subjectOf({ alertType: 'strand_risk_opened', commitmentId: null })).toBe('commitment')
    expect(targetOf('commitment', 'c-1')).toBe(routes.register.commitment('c-1'))
    expect(targetOf('commitment', null)).toBe(routes.register.commitments)
    expect(targetOf('sources', null)).toBe(routes.settings.section('connections'))
    expect(targetOf('prices', null)).toBe(routes.register.spend)
    expect(targetOf('models', null)).toBe(routes.register.spend)
    expect(openKindOf('models')).toBe('prices')
  })

  /* W3 (w3-register.md §4.8): /register/consumption and /register/price retire into Spend, so
     usage and list-price alerts open Spend directly — never a 308 hop. */
  it('run_rate_break without a commitment goes to Spend; with one, to its record', () => {
    const subject = subjectOf({ alertType: 'run_rate_break', commitmentId: null })
    expect(subject).toBe('usage')
    expect(targetOf(subject, null)).toBe(routes.register.spend)
    expect(targetOf(subjectOf({ alertType: 'run_rate_break', commitmentId: 'c-2' }), 'c-2')).toBe(routes.register.commitment('c-2'))
    const [g] = groupOpen([alert({ alertType: 'run_rate_break', commitmentId: null, commitmentLabel: null })])
    expect(g.key).toBe('subject:usage')
    expect(g.target).toBe(routes.register.spend)
    expect(g.openKind).toBe('usage')
  })
})

/* The "How alerts work" fold says how often a type may repeat. The seeded rules
   (db/migrations/0014_views_rules.sql) carry 0, 24, 72, 168, 336 and 8,760 hours; read raw they
   said "once every 0 hours" and "once every 8,760 hours". */
describe('cooldownPhrase', () => {
  it('no window is "once per event", never "every 0 hours"', () => {
    expect(cooldownPhrase(0)).toEqual({ key: 'cooldownEach', n: null })
  })

  it('a day is "once a day", never "every 1 days"', () => {
    expect(cooldownPhrase(24)).toEqual({ key: 'cooldownDaily', n: null })
  })

  it('any other whole number of days is said in days', () => {
    expect(cooldownPhrase(72)).toEqual({ key: 'cooldownDays', n: 3 })
    expect(cooldownPhrase(168)).toEqual({ key: 'cooldownDays', n: 7 })
    expect(cooldownPhrase(336)).toEqual({ key: 'cooldownDays', n: 14 })
  })

  it('a year or more is "sent once", never "every 365 days"', () => {
    expect(cooldownPhrase(8760)).toEqual({ key: 'cooldownOnce', n: null })
    expect(cooldownPhrase(9000)).toEqual({ key: 'cooldownOnce', n: null })
  })

  it('only what is not whole days is said in hours', () => {
    expect(cooldownPhrase(6)).toEqual({ key: 'cooldown', n: 6 })
    expect(cooldownPhrase(36)).toEqual({ key: 'cooldown', n: 36 })
  })
})
