/* Reports › Weekly review as one table in three groups (Wave 6, W6-L1, 26 Sep 2026;
   w6-staff-merges.md §0.3 item 3, §6.5, §9.1; BUILD-SPEC-W3-7 V34).

   `weeklyGroups` is pure. It holds three things:
     · "Last week" is drawn per group, and only when that group's last week exists: the hand-entered
       group from `roadmap.lastWeek`, the transfer and consent groups from the saved snapshot
       (`lastWeekFigures`, debt #66; the Monday `desk_weekly_snapshot` job) — never a column of em
       dashes, and a figure the week has no saved row for is the em dash, never a zero (rule 2);
     · every row carries one figure per column of its group, in column order;
     · no label a person reads is "Friday" (V34, founder Q-F1) — neither a key nor a value. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { weeklyGroups, type WeeklyData } from '@/components/desk/weekly-review'
import type { AppObservation } from '@/lib/fmt/figure'
import type { LastWeekSnapshot, SnapshotCode } from '@/lib/queries/desk/friday'

const AT = '2026-09-26T09:00:00.000Z'
const n = (v: number | null): AppObservation => ({
  value: v === null ? null : String(v),
  unit: 'count',
  decimals: 0,
  observedAt: AT,
  quality: v === null ? 'unmeasurable' : 'measured',
  sourceKind: 'assessment',
  method: '#desk-manual-input',
})

/** The snapshot's codes in SNAPSHOT_FIGURES order (type-only import: the query module opens a pool). */
const CODES: readonly SnapshotCode[] = [
  'market.listings_attested', 'market.slices_matched', 'market.slices_consented', 'market.slices_executed', 'market.slices_printed',
  'provider.consents_sent', 'provider.consents_received', 'provider.median_days_to_consent', 'provider.closed_slices', 'provider.providers_with_closed_slice',
  'monthly.fill_rate',
]

/** A saved week: every snapshot figure but the median days (the week had no answered request). */
function saved(): LastWeekSnapshot {
  const figures = {} as Record<SnapshotCode, AppObservation>
  CODES.forEach((code, i) => {
    figures[code] = code === 'provider.median_days_to_consent' ? n(null) : n(100 + i)
  })
  return { weekStart: '2026-09-14', figures }
}

function data(lastWeek: boolean, snapshot = false): WeeklyData {
  return {
    lastWeekFigures: snapshot ? saved() : null,
    roadmap: {
      weekStart: '2026-09-21',
      emailsSent: n(42),
      callsHeld: n(9),
      tenantsConnected: n(3),
      reportsDelivered: n(5),
      daysToFiling: n(29),
      rows: [],
      lastWeek: lastWeek
        ? { weekStart: '2026-09-14', emailsSent: n(38), callsHeld: n(7), tenantsConnected: n(3), reportsDelivered: n(null) }
        : null,
    },
    market: { listingsAttested: n(21), slicesMatched: n(3), slicesConsented: n(2), slicesExecuted: n(4), slicesPrinted: n(1) },
    provider: { consentsSent: n(15), consentsReceived: n(11), medianDaysToConsent: n(6), closedSlices: n(4), providersWithClosedSlice: n(2) },
  }
}

describe('the Weekly review (A6 §6.5)', () => {
  it('draws three groups, in order: the filing, transfers now, provider consent to date', () => {
    expect(weeklyGroups(data(true)).map((g) => g.id)).toEqual(['filing', 'transfers', 'consent'])
  })

  it('draws "Last week" for the hand-entered figures when last week was entered, and for the others only when a snapshot was saved', () => {
    const [filing, transfers, consent] = weeklyGroups(data(true))
    expect(filing.columnKeys).toEqual(['desk.reports.weekly.col.thisWeek', 'desk.reports.weekly.col.lastWeek'])
    expect(transfers.columnKeys).toEqual(['desk.reports.weekly.col.now'])
    expect(consent.columnKeys).toEqual(['desk.reports.weekly.col.toDate'])
    for (const row of filing.rows) expect(row.values).toHaveLength(2)
    // A figure missing from a week that has others is the em dash (unmeasurable), never a zero.
    expect(filing.rows.find((r) => r.id === 'reports')?.values[1].quality).toBe('unmeasurable')
  })

  it('draws "Last week" beside the transfer and consent figures when the Monday snapshot was saved', () => {
    const [filing, transfers, consent] = weeklyGroups(data(true, true))
    expect(filing.columnKeys).toEqual(['desk.reports.weekly.col.thisWeek', 'desk.reports.weekly.col.lastWeek'])
    expect(transfers.columnKeys).toEqual(['desk.reports.weekly.col.now', 'desk.reports.weekly.col.lastWeek'])
    expect(consent.columnKeys).toEqual(['desk.reports.weekly.col.toDate', 'desk.reports.weekly.col.lastWeek'])
    // Each row carries the figure saved under its own code, after this week's.
    const byRow = (g: typeof transfers, id: string) => g.rows.find((r) => r.id === id)!.values
    expect(byRow(transfers, 'on-offer').map((o) => o.value)).toEqual(['21', '100'])
    expect(byRow(transfers, 'buyer-found')[1].value).toBe('101')
    expect(byRow(transfers, 'complete')[1].value).toBe('104')
    expect(byRow(consent, 'requests')[1].value).toBe('105')
    expect(byRow(consent, 'providers-paid')[1].value).toBe('109')
    // The median had no saved row: the em dash beside this week's number, never a zero.
    expect(byRow(consent, 'median').map((o) => o.value)).toEqual(['6', null])
    expect(byRow(consent, 'median')[1].quality).toBe('unmeasurable')
  })

  it('a snapshot saved with the hand-entered week missing still draws the snapshot columns, and not the filing one', () => {
    const [filing, transfers] = weeklyGroups(data(false, true))
    expect(filing.columnKeys).toEqual(['desk.reports.weekly.col.thisWeek'])
    expect(transfers.columnKeys).toEqual(['desk.reports.weekly.col.now', 'desk.reports.weekly.col.lastWeek'])
  })

  it('draws no "Last week" column at all when nobody entered last week', () => {
    const [filing] = weeklyGroups(data(false))
    expect(filing.columnKeys).toEqual(['desk.reports.weekly.col.thisWeek'])
    for (const row of filing.rows) expect(row.values).toHaveLength(1)
    expect(weeklyGroups(data(false)).flatMap((g) => g.columnKeys)).not.toContain('desk.reports.weekly.col.lastWeek')
  })

  it('gives every row one figure per column of its group', () => {
    for (const lw of [true, false]) {
      for (const snap of [true, false]) {
        for (const g of weeklyGroups(data(lw, snap))) for (const r of g.rows) expect(r.values, `${g.id}:${r.id}`).toHaveLength(g.columnKeys.length)
      }
    }
  })

  it('reads the transfer states in the words the customer reads them (states.json)', () => {
    const transfers = weeklyGroups(data(true))[1]
    expect(transfers.rows.map((r) => r.labelKey)).toEqual([
      'states.listing.listed',
      'states.slice.matched',
      'states.slice.consented',
      'desk.reports.weekly.deliveredOrLater',
      'states.slice.printed',
    ])
  })

  it('names nothing "Friday" — no key, and no value that exists yet in either locale', () => {
    const keys = weeklyGroups(data(true, true)).flatMap((g) => [g.nameKey, ...g.columnKeys, ...g.rows.map((r) => r.labelKey)])
    for (const k of keys) expect(k.toLowerCase()).not.toContain('friday')
    for (const locale of ['en', 'tr'] as const) {
      const messages = JSON.parse(readFileSync(join(process.cwd(), '.generated', 'messages', `${locale}.json`), 'utf8')) as Record<string, unknown>
      const value = (key: string): unknown => key.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), messages)
      for (const k of keys) {
        const v = value(k)
        if (typeof v === 'string') expect(v, `${locale} ${k}`).not.toMatch(/friday|cuma/i)
      }
    }
  })
})
