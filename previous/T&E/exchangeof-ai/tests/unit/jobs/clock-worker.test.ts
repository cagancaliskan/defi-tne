/* ops/clock-worker/src/schedule.js · what the clock Worker calls each minute (free stack P2, 19 Oct 2026). The pure
   half only: no fetch, no env, no Worker globals. MEETING_WINDOWS parsing (UTC pairs ending in Z, comma separated,
   empty = none, a bad entry counted and ignored), the half-open window, the 30-minute /api/jobs/due, and the order —
   the four meeting kinds first, in JOB_ORDER, then due. */
import { describe, expect, it, vi } from 'vitest'

import { callsAt, inWindow, MEETING_KINDS, parseWindows } from '@/ops/clock-worker/src/schedule.js'
import { JOB_ORDER } from '@/lib/jobs/registry'

/* JOB_ORDER lives in lib/jobs/registry.ts, which imports every area's job module and, through them, lib/db/client.ts,
   which builds its pool at import and throws without DATABASE_URL (unset in this suite). Mocked away, as
   tests/unit/jobs/registry.test.ts does: nothing here reaches a database. */
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const at = (iso: string) => Date.parse(iso)
const WALK = ['/api/jobs/settlement_run', '/api/jobs/invoice_issue', '/api/jobs/evidence_assembly', '/api/jobs/outbox_dispatch']
const MEETING = '2026-10-21T09:00Z/2026-10-21T11:00Z'

describe('parseWindows', () => {
  it('empty, blank or unset: no window', () => {
    for (const text of ['', '   ', undefined, null]) expect(parseWindows(text)).toEqual({ windows: [], bad: 0 })
  })

  it('one pair', () => {
    expect(parseWindows(MEETING)).toEqual({ windows: [{ start: at('2026-10-21T09:00:00Z'), end: at('2026-10-21T11:00:00Z') }], bad: 0 })
  })

  it('several, with spaces and seconds', () => {
    const { windows, bad } = parseWindows(` ${MEETING} , 2026-10-22T13:30:00Z/2026-10-22T14:45:00Z,`)
    expect(bad).toBe(0)
    expect(windows).toEqual([
      { start: at('2026-10-21T09:00:00Z'), end: at('2026-10-21T11:00:00Z') },
      { start: at('2026-10-22T13:30:00Z'), end: at('2026-10-22T14:45:00Z') },
    ])
  })

  it.each([
    ['no end', '2026-10-21T09:00Z'],
    ['an end before the start', '2026-10-21T11:00Z/2026-10-21T09:00Z'],
    ['an empty window', '2026-10-21T09:00Z/2026-10-21T09:00Z'],
    ['no Z (local time)', '2026-10-21T09:00/2026-10-21T11:00'],
    ['an offset instead of Z', '2026-10-21T09:00+03:00/2026-10-21T11:00+03:00'],
    ['a date alone', '2026-10-21/2026-10-22'],
    ['three parts', '2026-10-21T09:00Z/2026-10-21T10:00Z/2026-10-21T11:00Z'],
    ['not a date', 'tomorrow/later'],
    ['an impossible month', '2026-13-01T09:00Z/2026-13-01T11:00Z'],
  ])('%s is counted and ignored', (_why, entry) => {
    expect(parseWindows(entry)).toEqual({ windows: [], bad: 1 })
  })

  it('a bad entry does not spoil a good one', () => {
    const { windows, bad } = parseWindows(`nonsense,${MEETING}`)
    expect(bad).toBe(1)
    expect(windows).toHaveLength(1)
  })
})

describe('inWindow', () => {
  const { windows } = parseWindows(MEETING)
  it('from the start, up to but not including the end', () => {
    expect(inWindow(at('2026-10-21T08:59:00Z'), windows)).toBe(false)
    expect(inWindow(at('2026-10-21T09:00:00Z'), windows)).toBe(true)
    expect(inWindow(at('2026-10-21T10:59:00Z'), windows)).toBe(true)
    expect(inWindow(at('2026-10-21T11:00:00Z'), windows)).toBe(false)
  })
})

describe('callsAt', () => {
  const { windows } = parseWindows(MEETING)

  it('idle: /api/jobs/due on minutes 0 and 30, nothing in between', () => {
    expect(callsAt(at('2026-10-20T14:00:00Z'), [])).toEqual(['/api/jobs/due'])
    expect(callsAt(at('2026-10-20T14:30:00Z'), [])).toEqual(['/api/jobs/due'])
    for (const minute of ['01', '15', '29', '31', '59']) expect(callsAt(at(`2026-10-20T14:${minute}:00Z`), []), minute).toEqual([])
  })

  it('1,440 runs a day call /api/jobs/due 48 times', () => {
    const DAY0 = at('2026-10-20T00:00:00Z')
    let due = 0
    for (let m = 0; m < 1440; m++) due += callsAt(DAY0 + m * 60_000, []).filter((p) => p === '/api/jobs/due').length
    expect(due).toBe(48)
  })

  it('inside a meeting window: the four, every minute', () => {
    expect(callsAt(at('2026-10-21T09:01:00Z'), windows)).toEqual(WALK)
    expect(callsAt(at('2026-10-21T10:59:00Z'), windows)).toEqual(WALK)
  })

  it('on minute 0 or 30 inside a window: the four first, then due', () => {
    expect(callsAt(at('2026-10-21T09:00:00Z'), windows)).toEqual([...WALK, '/api/jobs/due'])
    expect(callsAt(at('2026-10-21T10:30:00Z'), windows)).toEqual([...WALK, '/api/jobs/due'])
  })

  it('outside the window again: back to idle', () => {
    expect(callsAt(at('2026-10-21T11:00:00Z'), windows)).toEqual(['/api/jobs/due'])
    expect(callsAt(at('2026-10-21T11:01:00Z'), windows)).toEqual([])
  })

  it('the four are real job kinds, in the app\'s JOB_ORDER', () => {
    for (const k of MEETING_KINDS) expect(JOB_ORDER as readonly string[], k).toContain(k)
    const positions = MEETING_KINDS.map((k) => (JOB_ORDER as readonly string[]).indexOf(k))
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })
})
