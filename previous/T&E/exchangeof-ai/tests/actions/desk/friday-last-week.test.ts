/* The Weekly review's "Last week" (W6-C0, lease L-reads; w6-staff-merges.md §0.3 item 3, §6.5,
   §9.1): `fridaySheet().roadmap.lastWeek` carries the four hand-entered figures of the week before —
   the only figures on the review that really are per week. With no row entered that week it is
   null, so the page draws no "Last week" column at all (never a column of em dashes); a figure
   missing from a week that has others is unmeasurable, never a zero (CLAUDE.md rule 2).

   THE SAVED SNAPSHOT (Round 4 · Part 2, debt #66). The transfer and consent figures and the fill rate
   have no week of their own; the Monday `desk_weekly_snapshot` job saves them into
   desk.weekly_figure and `fridaySheet().lastWeekFigures` carries the week before's saved rows, one
   observation per snapshot figure. Nothing saved that week is null (no column, "Last week: not
   saved"); a figure with no row in a week that has others is the em dash, never a zero.

   The database module is replaced wholesale, as in friday-monthly.test.ts: each read is answered
   by what its SQL asks for, and the week a manual-metric read asks for is its parameter. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppSession } from '@/lib/auth/session'

const dialect = new PgDialect()
const h: { lastWeek: unknown[]; thisWeek: unknown[]; asked: unknown[][]; snapshot: unknown[]; snapshotAsked: unknown[][] } = { lastWeek: [], thisWeek: [], asked: [], snapshot: [], snapshotAsked: [] }

vi.mock('@/lib/queries/desk/sql', async () => {
  const { sql } = await import('drizzle-orm')
  return {
    raw: sql,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    toIsoDate: (v: unknown) => (v == null ? null : String(v)),
    asDesk: async (_session: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
    readAsDesk: async (session: never, need: readonly never[], fn: (tx: unknown) => Promise<unknown>) => {
      const { requireRead } = await import('@/lib/queries/read-refused')
      requireRead(session, need)
      return fn({})
    },
    rows: async (_tx: unknown, q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      const { sql: text, params } = dialect.sqlToQuery(q)
      if (text.includes('desk.manual_metric')) {
        h.asked.push(params)
        // This week's read also selects the note; last week's does not.
        return text.includes(', note from') ? h.thisWeek : h.lastWeek
      }
      if (text.includes('desk.weekly_figure')) {
        h.snapshotAsked.push(params)
        return h.snapshot
      }
      if (text.includes('market.consent_request')) return [{ sent: 0, received: 0, median_days: null, closed_slices: 0, providers_with_closed: 0 }]
      if (text.includes('as ever_listed')) return [{ ever_listed: 0, matched: 0 }]
      return []
    },
    readOrNull: async <T,>(_what: string, fn: () => Promise<T>): Promise<T | null> => fn(),
  }
})

const { fridaySheet, mondayOf } = await import('@/lib/queries/desk/friday')
const { addCalendarDays } = await import('@/domain/clock')
const { clock } = await import('@/lib/clock')
const SESSION = { userId: 'u', role: 'desk', orgType: 'te_staff', hold: null, impersonatedBy: null } as unknown as AppSession

describe('Weekly review — last week', () => {
  beforeEach(() => {
    h.lastWeek = []
    h.thisWeek = []
    h.asked = []
    h.snapshot = []
    h.snapshotAsked = []
  })

  it('is null when nobody entered a figure last week: no column, never a column of em dashes', async () => {
    const sheet = await fridaySheet(SESSION)
    expect(sheet.roadmap.lastWeek).toBeNull()
  })

  it('reads the Monday seven days before this one, and carries each figure entered that week', async () => {
    h.lastWeek = [
      { metric_code: 'roadmap.emails_sent', reading: '38', updated_at: '2026-09-18T16:00:00.000Z' },
      { metric_code: 'roadmap.calls_held', reading: '7', updated_at: '2026-09-18T16:00:00.000Z' },
    ]
    const sheet = await fridaySheet(SESSION)
    const monday = mondayOf(clock().iso())
    const before = addCalendarDays(monday as never, -7)
    expect(h.asked).toContainEqual([monday])
    expect(h.asked).toContainEqual([before])
    const last = sheet.roadmap.lastWeek
    expect(last?.weekStart).toBe(before)
    expect(last?.emailsSent).toMatchObject({ value: '38', quality: 'measured', unit: 'count' })
    expect(last?.callsHeld.value).toBe('7')
    // Entered for the week, but not this figure: the em dash, not a zero.
    expect(last?.tenantsConnected).toMatchObject({ value: null, quality: 'unmeasurable' })
    expect(last?.reportsDelivered.value).toBeNull()
  })

  it('this week is untouched by last week\'s rows', async () => {
    h.thisWeek = [{ metric_code: 'roadmap.emails_sent', reading: '42', updated_at: '2026-09-25T16:00:00.000Z', note: null }]
    h.lastWeek = [{ metric_code: 'roadmap.emails_sent', reading: '38', updated_at: '2026-09-18T16:00:00.000Z' }]
    const sheet = await fridaySheet(SESSION)
    expect(sheet.roadmap.emailsSent.value).toBe('42')
    expect(sheet.roadmap.lastWeek?.emailsSent.value).toBe('38')
  })
})

describe('Weekly review — the saved snapshot', () => {
  beforeEach(() => {
    h.lastWeek = []
    h.thisWeek = []
    h.asked = []
    h.snapshot = []
    h.snapshotAsked = []
  })

  it('is null when nothing was saved for last week: no column, and the page says "not saved"', async () => {
    const sheet = await fridaySheet(SESSION)
    expect(sheet.lastWeekFigures).toBeNull()
  })

  it('reads the Monday seven days before this one and draws each saved figure the way this week\'s is drawn', async () => {
    h.snapshot = [
      { figure_code: 'market.slices_matched', reading: '7.000000', recorded_at: '2026-09-21T00:05:00.000Z' },
      { figure_code: 'provider.median_days_to_consent', reading: '4.500000', recorded_at: '2026-09-21T00:05:00.000Z' },
      { figure_code: 'monthly.fill_rate', reading: '62.50', recorded_at: '2026-09-21T00:05:00.000Z' },
    ]
    const sheet = await fridaySheet(SESSION)
    const before = addCalendarDays(mondayOf(clock().iso()) as never, -7)
    expect(h.snapshotAsked).toEqual([[before]])
    const last = sheet.lastWeekFigures
    expect(last?.weekStart).toBe(before)
    expect(last?.figures['market.slices_matched']).toMatchObject({ value: '7', unit: 'count', quality: 'measured', observedAt: '2026-09-21T00:05:00.000Z' })
    // The median was an estimate when it was read, and stays one.
    expect(last?.figures['provider.median_days_to_consent']).toMatchObject({ value: '4.5', quality: 'estimated' })
    expect(last?.figures['monthly.fill_rate']).toMatchObject({ value: '62.50', unit: '%', quality: 'estimated' })
  })

  it('a figure the saved week has no row for is the em dash, never a zero', async () => {
    h.snapshot = [{ figure_code: 'market.slices_matched', reading: '0.000000', recorded_at: '2026-09-21T00:05:00.000Z' }]
    const last = (await fridaySheet(SESSION)).lastWeekFigures
    // A saved zero is a measured zero ...
    expect(last?.figures['market.slices_matched']).toMatchObject({ value: '0', quality: 'measured' })
    // ... and a figure nobody saved is not.
    for (const code of ['market.listings_attested', 'provider.consents_sent', 'provider.median_days_to_consent', 'monthly.fill_rate'] as const) {
      expect(last?.figures[code], code).toMatchObject({ value: null, quality: 'unmeasurable' })
    }
  })

  it('a code the build does not know is ignored, not drawn', async () => {
    h.snapshot = [{ figure_code: 'market.slices_invented', reading: '9.000000', recorded_at: '2026-09-21T00:05:00.000Z' }]
    const last = (await fridaySheet(SESSION)).lastWeekFigures
    expect(Object.values(last!.figures).every((o) => o.value === null)).toBe(true)
  })
})
