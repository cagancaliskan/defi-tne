/* renderStaffRows and staffHeading — the only place a staff row's words resolve (Wave 5, W5-L1,
   26 Sep 2026; w5-staff-lists.md §3.2, §9.1).

     · exactly one filled button on a page — on the first COUNTED row that has one — every other
       `outline`, and none in the bell;
     · a row that waits on someone else draws no button: the whole row is the link to its record;
     · a halt row leads with its one chip ("Halt in force"), in the foreground, and out of the
       count: `[data-work-mine]` counts exactly `countNeeds(rows).n` (R14, Home's rule);
     · the `when` words: late by hours and days, hours left, calendar days ahead, since, until,
       sent — every number through lib/fmt, no digit in a message;
     · no `<form>`, no submit, no server action: no decision from a list (A5 W5-3).
   The translator is a stand-in that resolves messages/en/common.json and echoes any other key, so
   the area namespaces' keys (filled by their lanes) need not exist yet. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import type { StaffRow } from '@/lib/queries/staff/work-queue'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { renderStaffRows, staffHeading, whenAt, whenNode, whenOf } = await import('@/components/staff/staff-rows')

const ROOT = join(__dirname, '..', '..', '..', '..')
const COMMON = JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'common.json'), 'utf8')) as Record<string, unknown>
const t = ((key: string, values?: Record<string, string>) => {
  const [ns, ...rest] = key.split('.')
  const raw = ns === 'common' ? rest.reduce<unknown>((n, k) => (n as Record<string, unknown>)?.[k], COMMON) : undefined
  const text = typeof raw === 'string' ? raw : key
  return text.replace(/\{(\w+)\}/g, (_m, v: string) => values?.[v] ?? `{${v}}`)
}) as unknown as Parameters<typeof renderStaffRows>[1]['t']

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
    title: { key: `desk.today.title.${kind}`, vars: {} },
    sentence: { key: `desk.today.row.${kind}`, vars: {} },
    href: `/desk?sheet=transfer&id=${id}`,
    action: { labelKey: `desk.today.action.${kind}`, href: `/desk?sheet=transfer&id=${id}` },
    ...over,
  }
}

const html = (rows: StaffRow[], surface: 'page' | 'sheet' = 'page') =>
  renderToStaticMarkup(h(Fragment, null, ...renderStaffRows(rows, { t, locale: 'en', now: NOW, surface }).map((e) => e.node)))

const buttons = (markup: string) => [...markup.matchAll(/<a[^>]*data-work-action="[^"]*"[^>]*>/g)].map((m) => m[0])
const filled = (markup: string) => buttons(markup).filter((b) => /data-variant="default"/.test(b))

describe('renderStaffRows: the row, its button and its count', () => {
  const rows = [
    row('halt:h1', { area: 'compliance', mine: false, counted: false, halt: true, since: '2026-09-12T08:00:00.000Z', action: null, href: '/compliance?sheet=halt&id=h1' }),
    row('ask:a1', { mine: true, counted: false }), // mine but uncounted: never the filled one
    row('check:c1'),
    row('match:m1'),
    row('confirm_wait:w1', { mine: false, counted: false }),
  ]

  it('exactly one filled button on a page, on the first counted row that has one', () => {
    const out = html(rows)
    expect(filled(out)).toHaveLength(1)
    expect(filled(out)[0]).toContain('data-work-action="check"')
    expect(buttons(out).filter((b) => /data-variant="outline"/.test(b))).toHaveLength(2)
  })

  it('in the bell (surface sheet) no button is filled', () => {
    expect(filled(html(rows, 'sheet'))).toEqual([])
  })

  it('a row that waits on someone else has no button, and the whole row opens its record', () => {
    const out = html([row('confirm_wait:w1', { mine: false, counted: false })])
    expect(buttons(out)).toEqual([])
    expect(out).toMatch(/<a href="\/desk\?sheet=transfer&amp;id=w1"/)
    expect(out).not.toContain('data-work-mine')
  })

  it('a link row (no action) is the record link; a row with a button is not a link itself', () => {
    const link = html([row('holds:x1', { area: 'compliance', action: null, href: '/compliance?sheet=holds&id=x1' })])
    expect(link).toMatch(/<a href="\/compliance\?sheet=holds&amp;id=x1"/)
    const withButton = html([row('check:c1')])
    expect((withButton.match(/<a /g) ?? []).length).toBe(1)
  })

  it('a halt leads in the foreground with its one chip, and is not counted', () => {
    const entries = renderStaffRows([rows[0]!], { t, locale: 'en', now: NOW, surface: 'page' })
    expect(entries[0]?.mine, 'grouped with the reader’s rows, not under "Waiting on someone else"').toBe(true)
    const out = html([rows[0]!])
    expect(out).toContain('data-code="halt_in_force"')
    expect(out).toContain('Halt in force')
    expect(out).not.toContain('data-work-mine')
    expect(out).toContain('since 12 Sep 2026')
  })

  it('[data-work-mine] counts exactly the counted rows (R14)', () => {
    const out = html(rows)
    expect((out.match(/data-work-mine=""/g) ?? []).length).toBe(rows.filter((r) => r.counted).length)
  })

  it('no form, no submit, no server action — no decision from a list', () => {
    const out = html(rows)
    expect(out).not.toMatch(/<form|type="submit"/)
    const src = readFileSync(join(ROOT, 'components', 'staff', 'staff-rows.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(src).not.toMatch(/<form|type="submit"|'use server'|@\/lib\/actions/)
  })
})

describe('whenOf: the `when` words', () => {
  const w = (over: Partial<StaffRow>) => whenOf(row('x:1', over), { t, now: NOW })

  it('late: hours under a day, then days — at 500 foreground (late)', () => {
    expect(w({ due: '2026-09-26T08:30:00.000Z', late: true })).toEqual({ text: 'One hour late', late: true })
    expect(w({ due: '2026-09-26T04:00:00.000Z', late: true })).toEqual({ text: '5 hours late', late: true })
    expect(w({ due: '2026-09-25T08:00:00.000Z', late: true })).toEqual({ text: 'One day late', late: true })
    expect(w({ due: '2026-09-22T09:00:00.000Z', late: true })).toEqual({ text: '4 days late', late: true })
  })

  it('due: hours left under a day, then the calendar words', () => {
    expect(w({ due: '2026-09-26T10:00:00.000Z' })).toEqual({ text: 'One hour left', late: false })
    expect(w({ due: '2026-09-26T15:00:00.000Z' })).toEqual({ text: '6 hours left', late: false })
    expect(w({ due: '2026-09-27T12:00:00.000Z' })?.text).toBe('tomorrow')
    expect(w({ due: '2026-09-30T12:00:00.000Z' })?.text).toBe('in 4 days')
  })

  it('a halt says since when; a payout hold until when (a time the same day, a date after)', () => {
    expect(w({ halt: true, since: '2026-09-12T08:00:00.000Z' })?.text).toBe('since 12 Sep 2026')
    expect(w({ until: '2026-09-26T15:00:00.000Z' })?.text).toBe('until 15:00 UTC')
    expect(w({ until: '2026-09-28T15:00:00.000Z' })?.text).toBe('until 28 Sep 2026')
  })

  it('a consent answer is a wait, not a deadline: sent today, yesterday, n days ago', () => {
    expect(w({ waitingDays: 0 })?.text).toBe('sent today')
    expect(w({ waitingDays: 1 })?.text).toBe('sent yesterday')
    expect(w({ waitingDays: 3 })?.text).toBe('sent 3 days ago')
  })

  it('a row with no deadline has no when', () => {
    expect(w({})).toBeNull()
  })
})

describe('staffHeading: "N things need you. M are late."', () => {
  it('none, one, many, and the late sentence only when some are late', () => {
    expect(staffHeading(t, 'en', { n: 0, late: 0 })).toBe('Nothing needs you.')
    expect(staffHeading(t, 'en', { n: 1, late: 0 })).toBe('One thing needs you.')
    expect(staffHeading(t, 'en', { n: 5, late: 1 })).toBe('5 things need you. One is late.')
    expect(staffHeading(t, 'en', { n: 12, late: 3 })).toBe('12 things need you. 3 are late.')
  })
})

/* The smoke sweep's rule (e2e/fixtures/figures.ts `relativeStrings`): a relative date is always
   inside `<time datetime>`. Desk › Transfers drew "sent yesterday" as bare text in its When column
   and its stacked line (Wave 1 regression, fixed 11 Oct 2026, Round 4 · Part 1 Wave 2). */
describe('whenNode / whenAt: the words always have their absolute behind them', () => {
  it('whenAt is the instant the words are said against, in whenOf order', () => {
    expect(whenAt(row('x:1', { waitingDays: 1, sentAt: '2026-09-25T10:00:00.000Z' }))).toBe('2026-09-25T10:00:00.000Z')
    expect(whenAt(row('x:2', { due: '2026-09-27T12:00:00.000Z' }))).toBe('2026-09-27T12:00:00.000Z')
    expect(whenAt(row('x:3', { halt: true, since: '2026-09-12T08:00:00.000Z' }))).toBe('2026-09-12T08:00:00.000Z')
  })

  it('whenNode wraps the words in <time datetime>', () => {
    const html = renderToStaticMarkup(h(Fragment, null, whenNode('sent yesterday', '2026-09-25T10:00:00.000Z')))
    expect(html).toMatch(/^<time date[tT]ime="2026-09-25T10:00:00.000Z" title="[^"]+">sent yesterday<\/time>$/)
  })

  it('Desk › Transfers draws its When through whenNode, in the table and in the stacked line', () => {
    const src = readFileSync(join(ROOT, 'app', '[locale]', '(staff)', 'desk', '_views', 'transfers.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(src.match(/whenNode\(r\.when\.text, r\.when\.at\)/g)?.length).toBe(2)
    expect(src).not.toMatch(/\{r\.when\.text\}/)
  })
})
