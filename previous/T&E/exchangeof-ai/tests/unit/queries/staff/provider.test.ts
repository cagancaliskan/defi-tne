/* Provider › Requests' rows (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §4.7, §5.9, §9.1).

   `composeProviderRequests` is pure: a request waiting for an answer is the NAMED AUTHORITY's
   alone (an account owner who is not the named person waits, and the row names who can
   answer); a delivery is an engineer's, and the owner's row names the engineers; nobody who can
   act reads "Nobody in your company can do this yet."; every row is a link row to the request
   sheet (a carve-out to Carve-outs), never a button; a seller or buyer is never on a row. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { Permission } from '@/lib/auth/roles'
import { PERMS } from '@/lib/auth/roles'
import type { ProviderFacts } from '@/lib/queries/staff/provider'

vi.mock('@/lib/auth/session', () => ({}))
vi.mock('@/lib/auth/access', () => ({ can: () => true, mayOpen: () => true, providerAreaStatus: () => 'ok' }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => Object.assign((k: string) => k, { has: () => false }), getLocale: async () => 'en' }))
vi.mock('@/lib/queries/provider/carve-outs', () => ({ carveOutsPage: async () => ({ proposals: [] }) }))
vi.mock('@/lib/queries/provider/requests', () => ({ requestRows: async () => [], colleaguesOf: async () => [], carveOutRequestIds: async () => new Set<string>() }))
vi.mock('@/lib/queries/staff/desk', () => ({ deskToday: async () => [] }))
vi.mock('@/lib/queries/staff/compliance', () => ({ complianceTodo: async () => [] }))
vi.mock('@/lib/queries/staff/admin', () => ({ adminHealth: async () => [] }))
vi.mock('@/lib/queries/staff/index-today', () => ({ indexToday: async () => [] }))

const { composeProviderRequests, NO_PROVIDER_FACTS } = await import('@/lib/queries/staff/provider')
const { countNeeds } = await import('@/lib/queries/staff/work-queue')
const { routes, withQuery } = await import('@/lib/routes')

const NOW = '2026-09-26T09:00:00.000Z'
const as = (role: 'account_owner' | 'provider_engineer' | 'provider_viewer') => (p: Permission) => PERMS[role].includes(p)

type Req = ProviderFacts['requests'][number]
const consent = (over: Partial<Req> = {}): Req => ({
  id: 'cr-1', title: 'Azure PTU · West Europe · 100 PTU-months', kind: 'consent', sentAt: '2026-09-24T09:00:00.000Z', daysSinceSent: 2,
  transferBy: '11 Feb 2027', windowEnds: null, authorityIsMe: true, authority: 'Jane Park', carveOut: false, ...over,
})
const delivery = (over: Partial<Req> = {}): Req => ({
  id: 'cr-2', title: 'Azure PTU · West Europe · 1,000 PTU-months', kind: 'delivery', sentAt: '2026-09-10T09:00:00.000Z', daysSinceSent: 16,
  transferBy: '—', windowEnds: '2026-09-29T23:59:59.000Z', authorityIsMe: false, authority: 'Jane Park', carveOut: false, ...over,
})
const facts = (over: Partial<ProviderFacts> = {}): ProviderFacts => ({ ...NO_PROVIDER_FACTS, requests: [consent(), delivery()], deliverers: 'Sam Ito', ...over })

describe('composeProviderRequests — whose request is whose', () => {
  it('the named authority answers; the delivery waits and names who records it', () => {
    const rows = composeProviderRequests(facts(), as('account_owner'), NOW)
    const [c, d] = rows
    expect(c!.mine).toBe(true)
    expect(c!.sentence).toEqual({ key: 'provider.requests.row.consent', vars: { date: '11 Feb 2027' } })
    expect(c!.waitingDays).toBe(2)
    expect(d!.mine).toBe(false)
    expect(d!.sentence).toEqual({ key: 'provider.requests.row.deliveryOther', vars: { names: 'Sam Ito' } })
    expect(countNeeds(rows)).toEqual({ n: 1, late: 0 })
  })

  it('an account owner who is not the named authority waits, and the row names the person who can answer', () => {
    const rows = composeProviderRequests(facts({ requests: [consent({ authorityIsMe: false })] }), as('account_owner'), NOW)
    expect(rows[0]!.mine).toBe(false)
    expect(rows[0]!.sentence).toEqual({ key: 'provider.requests.row.consentOther', vars: { names: 'Jane Park' } })
  })

  it('the engineer records deliveries and waits on consents', () => {
    const rows = composeProviderRequests(facts({ requests: [consent({ authorityIsMe: false }), delivery()] }), as('provider_engineer'), NOW)
    expect(rows.find((r) => r.kind === 'consent')!.mine).toBe(false)
    const d = rows.find((r) => r.kind === 'delivery')!
    expect(d.mine).toBe(true)
    expect(d.sentence).toEqual({ key: 'provider.requests.row.delivery', vars: {} })
    expect(d.due).toBe('2026-09-29T23:59:59.000Z')
  })

  it('the viewer holds nothing: every row waits; nobody who can act reads the nobody sentence', () => {
    const rows = composeProviderRequests(facts({ requests: [consent({ authorityIsMe: false, authority: null }), delivery()], deliverers: '' }), as('provider_viewer'), NOW)
    expect(countNeeds(rows).n).toBe(0)
    expect(rows.map((r) => r.sentence.key)).toEqual(['common.work.nobody', 'common.work.nobody'])
  })

  it('a delivery past its window is late', () => {
    const rows = composeProviderRequests(facts({ requests: [delivery({ windowEnds: '2026-09-20T23:59:59.000Z' })] }), as('provider_engineer'), NOW)
    expect(rows[0]!.late).toBe(true)
    expect(countNeeds(rows)).toEqual({ n: 1, late: 1 })
  })
})

describe('composeProviderRequests — a consent recorded under the standing carve-out (0609)', () => {
  it('the row still says what to do, and the engineer\'s delivery is still counted and due', () => {
    const owner = composeProviderRequests(facts({ requests: [delivery({ carveOut: true })] }), as('account_owner'), NOW)
    expect(owner[0]!.sentence.key).toBe('provider.requests.row.deliveryOther')
    expect(owner[0]!.mine).toBe(false)
    const engineer = composeProviderRequests(facts({ requests: [delivery({ carveOut: true })] }), as('provider_engineer'), NOW)
    expect(engineer[0]!.sentence).toEqual({ key: 'provider.requests.row.delivery', vars: {} })
    expect(engineer[0]!.mine).toBe(true)
    expect(engineer[0]!.due).toBe('2026-09-29T23:59:59.000Z')
    expect(countNeeds(engineer)).toEqual({ n: 1, late: 0 })
  })

  it('nobody who can record it still reads the nobody sentence', () => {
    const rows = composeProviderRequests(facts({ requests: [delivery({ carveOut: true })], deliverers: '' }), as('provider_viewer'), NOW)
    expect(rows[0]!.sentence.key).toBe('common.work.nobody')
  })

  it('a delivery under a carve-out and one under none read alike; the title and the link do not change', () => {
    const rows = composeProviderRequests(facts({ requests: [delivery(), delivery({ id: 'cr-3', carveOut: true })] }), as('provider_engineer'), NOW)
    expect(rows[0]!.sentence).toEqual(rows[1]!.sentence)
    expect(rows[1]!.title).toEqual(rows[0]!.title)
    expect(rows[1]!.href).toBe(routes.provider.sheet('request', 'cr-3'))
  })

  it.each(['en', 'tr'])('%s carries the row sentence and the sheet sentence', (locale) => {
    const m = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', '..', 'messages', locale, 'provider.json'), 'utf8')) as { requests: { row: Record<string, string>; sheet: Record<string, string> } }
    expect(m.requests.row.carveOutRecorded).toBeTruthy()
    expect(m.requests.sheet.recordedByCarveOut).toBeTruthy()
  })
})

describe('composeProviderRequests — link rows, and no party on a row', () => {
  it('every row opens the request sheet (a carve-out opens Carve-outs), and none carries a button', () => {
    const rows = composeProviderRequests(facts({ carveOuts: [{ id: 'co-1', instrument: 'Azure PTU', proposedAt: '2026-09-01T00:00:00.000Z' }] }), as('account_owner'), NOW)
    expect(rows.map((r) => r.href)).toEqual([routes.provider.sheet('request', 'cr-1'), routes.provider.sheet('request', 'cr-2'), withQuery(routes.provider.record, { open: 'carve-outs' })])
    for (const r of rows) {
      expect(r.action).toBeNull()
      expect(r.area).toBe('provider')
    }
    const co = rows.find((r) => r.kind === 'carve_out')!
    expect(co.mine).toBe(true)
    expect(co.title).toEqual({ key: 'provider.requests.row.carveOutTitle', vars: { instrument: 'Azure PTU' } })
  })

  it('no row names a seller or a buyer — the title is the transfer, the sentence the colleague', () => {
    const rows = composeProviderRequests(facts(), as('account_owner'), NOW)
    const words = rows.flatMap((r) => [...Object.keys(r.title.vars), ...Object.keys(r.sentence.vars)])
    expect(words.filter((k) => /seller|buyer|party|tier/i.test(k))).toEqual([])
  })
})
