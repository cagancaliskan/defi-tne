/* <StaffBell> and <HaltLink> — the staff header's two controls (Wave 5, W5-L1, 26 Sep 2026;
   w5-staff-lists.md §3.5, §3.6; founder question Q10).

   The bell: the COUNTED rows of every list the seat reads, in THE order across the areas, in the
   customer bell's sheet with no "What changed" fold — so its count is the sum of the landings'
   "N things need you" (R14). A list that cannot be read makes the bell partial, never the page an
   error. A customer seat has its own bell and gets none here.
   Halt…: a link (never a button that halts) to the Halt… sheet, only for a seat holding a halt
   scope that may open the halts page. `halt.restore` alone is not a halt.

   Server components, awaited and inspected: the bell's body is found inside its Suspense boundary
   and awaited; the client sheet it returns is read by its props, not rendered. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { StaffArea, StaffRow } from '@/lib/queries/staff/work-queue'

const state = vi.hoisted(() => ({
  work: null as Record<string, StaffRow[]> | null,
  fail: false,
  verbs: new Set<string>(),
  open: new Set<string>(),
}))

const ROOT = join(__dirname, '..', '..', '..', '..')
const COMMON = JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'common.json'), 'utf8')) as Record<string, unknown>

vi.mock('@/lib/auth/session', () => ({}))
vi.mock('@/lib/auth/access', () => ({
  can: (_s: unknown, p: string) => state.verbs.has(p),
  mayOpen: (_s: unknown, href: string) => state.open.has(href),
  providerAreaStatus: () => 'denied',
}))
vi.mock('@/lib/queries/staff/desk', () => ({ deskToday: async () => [] }))
vi.mock('@/lib/queries/staff/compliance', () => ({ complianceTodo: async () => [] }))
vi.mock('@/lib/queries/staff/admin', () => ({ adminHealth: async () => [] }))
vi.mock('@/lib/queries/staff/index-today', () => ({ indexToday: async () => [] }))
vi.mock('@/lib/queries/staff/provider', () => ({ providerRequests: async () => [] }))
vi.mock('@/lib/queries/staff/work-queue', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/queries/staff/work-queue')>()
  return {
    ...real,
    staffWorkFor: async () => {
      if (state.fail) throw new Error('relation "ops.four_eyes_action" is not readable')
      return state.work
    },
  }
})
vi.mock('@/lib/clock', () => ({ clock: () => ({ iso: () => '2026-09-26T09:00:00.000Z' }) }))
vi.mock('next/navigation', () => ({
  unstable_rethrow: (e: unknown) => {
    if (e && typeof e === 'object' && 'digest' in e) throw e
  },
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  usePathname: () => '/desk',
}))
vi.mock('next-intl/server', () => ({
  getTranslations: async (ns?: string) => {
    const t = (key: string, values?: Record<string, string>) => {
      const path = ns ? `${ns}.${key}` : key
      const [head, ...rest] = path.split('.')
      const raw = head === 'common' ? rest.reduce<unknown>((n, k) => (n as Record<string, unknown>)?.[k], COMMON) : undefined
      return (typeof raw === 'string' ? raw : path).replace(/\{(\w+)\}/g, (_m, v: string) => values?.[v] ?? `{${v}}`)
    }
    t.raw = (key: string) => t(key)
    return t
  },
}))

const { StaffBell } = await import('@/components/staff/staff-bell')
const { HaltLink, mayHalt } = await import('@/components/staff/halt-link')
const { InboxSheet } = await import('@/components/app/inbox-sheet')
const { routes } = await import('@/lib/routes')

const STAFF = { orgType: 'te_staff', role: 'head_compliance' } as never
const CUSTOMER = { orgType: 'customer', role: 'owner' } as never

function row(area: StaffArea, key: string, over: Partial<StaffRow> = {}): StaffRow {
  const [kind = 'x', id = key] = key.split(':')
  return {
    area, kind, key, mine: true, counted: true, halt: false, due: null, since: null, until: null, waitingDays: null, late: false,
    created: '2026-09-01T00:00:00.000Z',
    title: { key: `${area}.row.${kind}`, vars: {} },
    sentence: { key: `${area}.row.${kind}`, vars: {} },
    href: `/${area}?sheet=${kind}&id=${id}`,
    action: null,
    ...over,
  }
}

/** The sheet the bell resolves to: StaffBell → Suspense → the body, awaited. */
async function sheetOf(session: never): Promise<ReactElement<Record<string, unknown>> | null> {
  const outer = await StaffBell({ session, locale: 'en' })
  if (!isValidElement(outer)) return null
  const body = (outer.props as { children: ReactElement<Record<string, unknown>> }).children
  const run = body.type as (p: unknown) => Promise<ReactElement<Record<string, unknown>>>
  return run(body.props)
}

beforeEach(() => {
  state.fail = false
  state.verbs = new Set()
  state.open = new Set()
  state.work = { desk: [], compliance: [], admin: [], index: [], provider: [] }
})

describe('<StaffBell>', () => {
  it('lists the counted rows of every list, in THE order across areas, with no What changed fold', async () => {
    state.work = {
      desk: [row('desk', 'check:c1', { due: '2026-09-28T00:00:00.000Z' }), row('desk', 'confirm_wait:w1', { mine: false, counted: false })],
      compliance: [
        row('compliance', 'halt:h1', { halt: true, mine: false, counted: false, since: '2026-09-12T00:00:00.000Z' }),
        row('compliance', 'payouts:p1', { late: true, due: '2026-09-24T00:00:00.000Z' }),
      ],
      admin: [], index: [], provider: [],
    }
    const sheet = await sheetOf(STAFF)
    expect(sheet?.type).toBe(InboxSheet)
    const needs = sheet!.props.needs as { key: string }[]
    expect(needs.map((n) => n.key), 'counted only; late before due, across areas').toEqual(['payouts:p1', 'check:c1'])
    expect(sheet!.props.changes).toBeNull()
    expect(sheet!.props.partial).toBe(false)
  })

  it('every button in the bell is outline (the sheet’s primary is none of them)', async () => {
    state.work!.desk = [row('desk', 'check:c1', { action: { labelKey: 'desk.act.check', href: '/desk?sheet=transfer&id=c1' } })]
    const sheet = await sheetOf(STAFF)
    const markup = renderToStaticMarkup(h('div', null, ...(sheet!.props.needs as { node: ReactNode }[]).map((n) => n.node)))
    expect(markup).toContain('data-work-action="check"')
    expect(markup).toContain('data-slot="button" data-variant="outline"')
    expect(markup).not.toContain('data-slot="button" data-variant="default"')
  })

  it('a list that cannot be read makes the bell partial and empty — never the page an error', async () => {
    state.fail = true
    const sheet = await sheetOf(STAFF)
    expect(sheet!.props.partial).toBe(true)
    expect(sheet!.props.needs).toEqual([])
  })

  it('a customer seat gets no staff bell (its frames mount the customer one)', async () => {
    expect(await StaffBell({ session: CUSTOMER, locale: 'en' })).toBeNull()
  })
})

describe('<HaltLink>', () => {
  it('a halt scope and the form\'s address (Records › Halts, W6-R): a link to the Halt… sheet, named "Halt…"', async () => {
    state.verbs = new Set(['halt.settlement_run'])
    state.open = new Set([routes.compliance.haltNew()])
    expect(mayHalt(STAFF)).toBe(true)
    const markup = renderToStaticMarkup(h('div', null, await HaltLink({ session: STAFF })))
    expect(markup).toContain(`href="${routes.compliance.haltNew().replace(/&/g, '&amp;')}"`)
    expect(markup).toContain('data-halt-link')
    expect(markup).toContain('>Halt…<')
    expect(markup).not.toMatch(/<button|<form|type="submit"/)
  })

  it('halt.restore alone is not a halt; no scope, no link', async () => {
    state.verbs = new Set(['halt.restore'])
    state.open = new Set([routes.compliance.haltNew()])
    expect(mayHalt(STAFF)).toBe(false)
    expect(await HaltLink({ session: STAFF })).toBeNull()
  })

  it('a scope without the halts page (a seat that cannot open where the sheet lives): no link', async () => {
    state.verbs = new Set(['halt.index_publication'])
    expect(mayHalt(STAFF)).toBe(false)
  })
})
