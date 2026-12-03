/* The staff work lists' one order, one count and one stepper (W5-C contract, 26 Sep 2026;
   w5-staff-lists.md §4.1, §9.1).

   `orderStaff`: halts (since) → late (due) → due → no deadline (created), deterministic.
   `countNeeds`: the counted rows only, and the late among them.
   `stepOf`:     neighbours among the rows that open a sheet over the same page, never across pages.
   `staffWorkFor`: every list the seat may read, each in the order, and nothing for a list it may
                   not read — the bell's count is the sum of the lists' counted rows (R14). The
                   area composers are mocked here; each lane's own test holds its rows. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppSession } from '@/lib/auth/session'
import type { StaffArea, StaffRow } from '@/lib/queries/staff/work-queue'

const state = vi.hoisted(() => ({
  open: new Set<string>(),
  provider: 'denied' as 'ok' | 'denied' | 'held' | 'signed_out',
  rows: {} as Record<string, StaffRow[]>,
  calls: [] as string[],
}))

vi.mock('@/lib/auth/session', () => ({}))
vi.mock('@/lib/auth/access', () => ({
  can: () => true,
  mayOpen: (_s: unknown, href: string) => state.open.has(href),
  providerAreaStatus: () => state.provider,
}))
const area = (name: string, fn: string) => ({
  [fn]: async () => {
    state.calls.push(name)
    return state.rows[name] ?? []
  },
})
vi.mock('@/lib/queries/staff/desk', () => area('desk', 'deskToday'))
vi.mock('@/lib/queries/staff/compliance', () => area('compliance', 'complianceTodo'))
vi.mock('@/lib/queries/staff/admin', () => area('admin', 'adminHealth'))
vi.mock('@/lib/queries/staff/index-today', () => area('index', 'indexToday'))
vi.mock('@/lib/queries/staff/provider', () => area('provider', 'providerRequests'))

const { countNeeds, isLate, orderStaff, stepOf, staffWorkFor, STAFF_AREAS, STAFF_LIST_HREF } = await import('@/lib/queries/staff/work-queue')

const NOW = '2026-09-26T09:00:00.000Z'

function row(key: string, over: Partial<StaffRow> = {}): StaffRow {
  const [kind = 'x', id = key] = key.split(':')
  return {
    area: 'desk',
    kind,
    key,
    mine: true,
    counted: true,
    halt: false,
    due: null,
    since: null,
    until: null,
    waitingDays: null,
    late: false,
    created: '2026-09-01T00:00:00.000Z',
    title: { key: 'desk.today.row.check', vars: {} },
    sentence: { key: 'desk.today.row.check', vars: {} },
    href: `/desk?sheet=transfer&id=${id}`,
    action: null,
    ...over,
  }
}

describe('isLate', () => {
  it('is true only for a readable deadline strictly before now', () => {
    expect(isLate('2026-09-25T09:00:00.000Z', NOW)).toBe(true)
    expect(isLate(NOW, NOW)).toBe(false)
    expect(isLate('2026-09-27T09:00:00.000Z', NOW)).toBe(false)
    expect(isLate(null, NOW)).toBe(false)
    expect(isLate('not a date', NOW)).toBe(false)
  })
})

describe('orderStaff', () => {
  it('halts first (oldest first), then late (most overdue first), then due (soonest first), then no deadline (oldest first)', () => {
    const rows = [
      row('none:new', { created: '2026-09-20T00:00:00.000Z' }),
      row('due:later', { due: '2026-09-30T00:00:00.000Z' }),
      row('halt:young', { halt: true, counted: false, since: '2026-09-13T00:00:00.000Z' }),
      row('late:little', { due: '2026-09-25T00:00:00.000Z', late: true }),
      row('none:old', { created: '2026-09-02T00:00:00.000Z' }),
      row('due:sooner', { due: '2026-09-27T00:00:00.000Z' }),
      row('late:much', { due: '2026-09-10T00:00:00.000Z', late: true }),
      row('halt:old', { halt: true, counted: false, since: '2026-09-12T00:00:00.000Z' }),
    ]
    expect(orderStaff(rows).map((r) => r.key)).toEqual(['halt:old', 'halt:young', 'late:much', 'late:little', 'due:sooner', 'due:later', 'none:old', 'none:new'])
  })

  it('is deterministic: equal facts fall back to created, then the key; the input is not touched', () => {
    const a = row('x:b')
    const b = row('x:a')
    const c = row('x:c', { created: '2026-08-01T00:00:00.000Z' })
    const input = [a, b, c]
    expect(orderStaff(input).map((r) => r.key)).toEqual(['x:c', 'x:a', 'x:b'])
    expect(orderStaff([...input].reverse()).map((r) => r.key)).toEqual(['x:c', 'x:a', 'x:b'])
    expect(input.map((r) => r.key)).toEqual(['x:b', 'x:a', 'x:c'])
  })
})

describe('countNeeds', () => {
  it('counts the counted rows only, and the late among them', () => {
    const rows = [
      row('a:1', { late: true }),
      row('a:2'),
      row('halt:1', { halt: true, counted: false, mine: false }),
      row('wait:1', { mine: false, counted: false, late: true }),
    ]
    expect(countNeeds(rows)).toEqual({ n: 2, late: 1 })
    expect(countNeeds([])).toEqual({ n: 0, late: 0 })
  })
})

describe('stepOf', () => {
  const rows = [
    row('ask:1'),
    row('deal:9', { href: '/desk/rates' }), // a page, not a sheet: never a step
    row('match:2'),
    row('proof:3', { href: '/desk/transfers?sheet=transfer&id=3' }), // another page's sheet
    row('payout:4'),
  ]

  it('steps over the rows that open a sheet of the same page, in the order given', () => {
    expect(stepOf(rows, 'ask:1')).toEqual({ prev: null, next: rows[2] })
    expect(stepOf(rows, 'match:2')).toEqual({ prev: rows[0], next: rows[4] })
    expect(stepOf(rows, 'payout:4')).toEqual({ prev: rows[2], next: null })
  })

  it('a row that opens a page, a sheet alone on its page, or an unknown key has no neighbours', () => {
    expect(stepOf(rows, 'deal:9')).toEqual({ prev: null, next: null })
    expect(stepOf(rows, 'proof:3')).toEqual({ prev: null, next: null })
    expect(stepOf(rows, 'nope:0')).toEqual({ prev: null, next: null })
  })
})

describe('staffWorkFor', () => {
  const session = { userId: 'u', role: 'desk' } as unknown as AppSession

  beforeEach(() => {
    state.open.clear()
    state.provider = 'denied'
    state.rows = {}
    state.calls = []
  })

  it('reads every list the seat may read, ordered, and no other', async () => {
    state.open.add(STAFF_LIST_HREF.desk)
    state.rows.desk = [row('none:1'), row('late:2', { due: '2026-09-01T00:00:00.000Z', late: true })]
    state.rows.compliance = [row('kyb:1', { area: 'compliance' })]
    const lists = await staffWorkFor(session)
    expect(lists.desk.map((r) => r.key)).toEqual(['late:2', 'none:1'])
    expect(lists.compliance).toEqual([])
    expect(state.calls).toEqual(['desk'])
    expect(Object.keys(lists).sort()).toEqual([...STAFF_AREAS].sort())
  })

  it('the provider list follows the provider predicate (the hold included), not the page rules', async () => {
    state.rows.provider = [row('consent:1', { area: 'provider' })]
    state.provider = 'held'
    expect((await staffWorkFor({ ...session, userId: 'held' } as AppSession)).provider).toEqual([])
    state.provider = 'ok'
    expect((await staffWorkFor({ ...session, userId: 'ok' } as AppSession)).provider).toHaveLength(1)
  })

  it('the bell count is the sum of the lists’ counted rows (R14)', async () => {
    for (const a of ['desk', 'compliance'] as StaffArea[]) state.open.add(STAFF_LIST_HREF[a])
    state.rows.desk = [row('a:1'), row('a:2', { mine: false, counted: false })]
    state.rows.compliance = [row('b:1', { area: 'compliance' }), row('b:2', { area: 'compliance', late: true })]
    const lists = await staffWorkFor({ ...session, userId: 'bell' } as AppSession)
    const bell = Object.values(lists).reduce((sum, rows) => sum + countNeeds(rows).n, 0)
    expect(bell).toBe(3)
  })
})
