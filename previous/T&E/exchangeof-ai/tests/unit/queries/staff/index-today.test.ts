/* Index › Today's rows (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §4.5, §5.7, §9.1).

   `composeIndexToday` is pure: each fact that needs someone becomes one row; the oversight rows
   are an oversight member's and wait for the administrator; the pack and publish rows are the
   administrator's and wait for oversight; the analyst holds no verb, so nothing is counted for
   it; a two-person step the reader asked for waits on someone else; the publication halt leads,
   is never counted, and carries the chip; a row's one button is a LINK, and a proof pack's opens
   its sheet over the list. */
import { describe, expect, it, vi } from 'vitest'

import type { Permission } from '@/lib/auth/roles'
import { PERMS } from '@/lib/auth/roles'
import type { IndexFacts } from '@/lib/queries/staff/index-today'
import type { IntakeRow } from '@/lib/queries/index/read'

vi.mock('@/lib/auth/session', () => ({}))
vi.mock('@/lib/auth/access', () => ({ can: () => true, mayOpen: () => true, providerAreaStatus: () => 'denied' }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => Object.assign((k: string) => k, { has: () => false }), getLocale: async () => 'en' }))
vi.mock('@/lib/queries/index/read', () => ({}))
vi.mock('@/lib/queries/index/sql', () => ({ asReader: async () => null }))
vi.mock('@/lib/queries/index/write', () => ({ readDocumentText: async () => null }))
vi.mock('@/lib/queries/staff/desk', () => ({ deskToday: async () => [] }))
vi.mock('@/lib/queries/staff/compliance', () => ({ complianceTodo: async () => [] }))
vi.mock('@/lib/queries/staff/admin', () => ({ adminHealth: async () => [] }))
vi.mock('@/lib/queries/staff/provider', () => ({ providerRequests: async () => [] }))

const { composeIndexToday, packItems, packPending, NO_INDEX_FACTS } = await import('@/lib/queries/staff/index-today')
const { countNeeds, orderStaff } = await import('@/lib/queries/staff/work-queue')
const { routes, withQuery } = await import('@/lib/routes')

const NOW = '2026-09-26T09:00:00.000Z'
const as = (role: keyof typeof PERMS) => (p: Permission) => PERMS[role].includes(p)
const ME = 'u-me'

function facts(over: Partial<IndexFacts> = {}): IndexFacts {
  return {
    ...NO_INDEX_FACTS,
    userId: ME,
    asOf: NOW,
    packs: [
      { sliceId: 's-complete', series: 'Vertex GSU · us-central1', complete: true, missing: '', settledAt: '2026-09-20T10:00:00.000Z' },
      { sliceId: 's-missing', series: 'Azure PTU · West Europe', complete: false, missing: 'Pack hash', settledAt: '2026-09-21T10:00:00.000Z' },
    ],
    unpublished: [{ seriesId: 'series-a', name: 'OpenAI capacity · US East', computedAt: '2026-09-26T06:00:00.000Z' }],
    holds: [{ id: 'ref-1', instrument: 'OpenAI', region: 'US East', observedAt: '2026-09-25T10:00:00.000Z' }],
    proposals: [{ documentId: 'doc-1', version: 'ref-v1', uploadedBy: 'u-admin', uploadedAt: '2026-09-24T10:00:00.000Z' }],
    overrides: [{ id: 'fe-1', seriesId: 'series-b', series: 'Azure PTU · West Europe', requestedById: 'u-chair', requestedBy: 'Ada Chair', requestedAt: '2026-09-25T12:00:00.000Z' }],
    noFallback: [{ seriesId: 'series-c', name: 'Vertex GSU · us-central1', createdAt: '2026-09-01T00:00:00.000Z' }],
    ...over,
  }
}

const kinds = (rows: { kind: string }[]) => rows.map((r) => r.kind)
const mineKinds = (rows: { kind: string; mine: boolean }[]) => rows.filter((r) => r.mine).map((r) => r.kind).sort()

describe('composeIndexToday — whose row is whose', () => {
  it('the administrator owns the pack and publish rows; the oversight rows wait on the committee', () => {
    const rows = composeIndexToday(facts(), as('index_admin'), NOW)
    expect(mineKinds(rows)).toEqual(['pack', 'publish'])
    expect(countNeeds(rows)).toEqual({ n: 2, late: 0 })
    for (const k of ['hold', 'proposal', 'override', 'fallback']) expect(rows.find((r) => r.kind === k)?.mine, k).toBe(false)
  })

  it('an oversight member owns the hold, the rule change, the restore and the fallback; the pack and publish rows wait', () => {
    const rows = composeIndexToday(facts(), as('oversight_member'), NOW)
    expect(mineKinds(rows)).toEqual(['fallback', 'hold', 'override', 'proposal'])
    expect(rows.find((r) => r.kind === 'pack')?.mine).toBe(false)
    expect(rows.find((r) => r.kind === 'publish')?.mine).toBe(false)
  })

  it('the analyst holds no verb: nothing needs it, every row waits on someone else', () => {
    const rows = composeIndexToday(facts(), as('index_analyst'), NOW)
    expect(rows.length).toBeGreaterThan(0)
    expect(countNeeds(rows)).toEqual({ n: 0, late: 0 })
    expect(rows.every((r) => !r.mine && !r.counted)).toBe(true)
  })

  it('a two-person step the reader asked for waits on someone else', () => {
    const rows = composeIndexToday(
      facts({
        proposals: [{ documentId: 'doc-1', version: 'ref-v1', uploadedBy: ME, uploadedAt: NOW }],
        overrides: [{ id: 'fe-1', seriesId: 'series-b', series: 'B', requestedById: ME, requestedBy: 'Me', requestedAt: NOW }],
      }),
      as('oversight_member'),
      NOW,
    )
    expect(rows.find((r) => r.kind === 'proposal')?.mine).toBe(false)
    expect(rows.find((r) => r.kind === 'override')?.mine).toBe(false)
    // The other two oversight rows are still the member's.
    expect(mineKinds(rows)).toEqual(['fallback', 'hold'])
  })
})

describe('composeIndexToday — the rows themselves', () => {
  it('a complete pack links to its sheet at "Accept and print"; an incomplete one waits on the desk and names what is missing', () => {
    const rows = composeIndexToday(facts(), as('index_admin'), NOW)
    const pack = rows.find((r) => r.kind === 'pack')!
    expect(pack.href).toBe(routes.index.sheet('pack', 's-complete'))
    expect(pack.action).toEqual({ labelKey: 'index.today.action.acceptPrint', href: routes.index.sheet('pack', 's-complete') })
    expect(pack.title).toEqual({ key: 'index.today.row.packTitle', vars: { series: 'Vertex GSU · us-central1' } })
    const missing = rows.find((r) => r.kind === 'pack_missing')!
    expect(missing.mine).toBe(false)
    expect(missing.action).toBeNull()
    expect(missing.href).toBe(routes.index.sheet('pack', 's-missing'))
    expect(missing.sentence).toEqual({ key: 'index.today.row.packMissing', vars: { items: 'Pack hash' } })
  })

  it('every action is a link to a page or the pack sheet — never a form, never an action id', () => {
    const rows = composeIndexToday(facts({ entityComplete: false, openAlerts: 2 }), as('index_admin'), NOW)
    const hrefs = rows.flatMap((r) => (r.action ? [r.action.href] : []))
    expect(hrefs.length).toBeGreaterThan(0)
    for (const h of hrefs) expect(h.startsWith('/index')).toBe(true)
    // W6-R: the entity record is a Governance fold; the method's alerts are Rules'.
    expect(rows.find((r) => r.kind === 'entity')?.action?.href).toBe(withQuery(routes.index.governance, { open: 'entity' }))
    expect(rows.find((r) => r.kind === 'alert')?.action?.href).toBe(routes.index.rules)
  })

  it('the publication halt leads, carries the halt flag, and is never counted', () => {
    const rows = orderStaff(composeIndexToday(facts({ pubHalt: { id: 'h-1', since: '2026-09-13T08:00:00.000Z' } }), as('index_admin'), NOW))
    expect(rows[0]?.kind).toBe('pub_halt')
    expect(rows[0]?.halt).toBe(true)
    expect(rows[0]?.counted).toBe(false)
    expect(rows[0]?.since).toBe('2026-09-13T08:00:00.000Z')
    expect(countNeeds(rows).n).toBe(2)
  })

  it('a quiet index draws nothing: no halt, a complete entity record, no pack, no point, no alert', () => {
    expect(composeIndexToday({ ...NO_INDEX_FACTS, userId: ME, asOf: NOW }, as('index_admin'), NOW)).toEqual([])
  })

  it('keys are unique and every title and sentence is a key, never a finished sentence', () => {
    const rows = composeIndexToday(facts({ entityComplete: false, openAlerts: 1, pubHalt: { id: 'h', since: NOW } }), as('index_admin'), NOW)
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length)
    expect(kinds(rows).sort()).toEqual(['alert', 'entity', 'fallback', 'hold', 'override', 'pack', 'pack_missing', 'proposal', 'pub_halt', 'publish'])
    for (const r of rows) {
      expect(r.area).toBe('index')
      expect(r.title.key).toMatch(/^[a-z-]+(\.[A-Za-z]+)+$/)
      expect(r.sentence.key).toMatch(/^[a-z-]+(\.[A-Za-z]+)+$/)
    }
  })
})

describe('the proof pack checklist', () => {
  const row = (over: Partial<IntakeRow> = {}): IntakeRow =>
    ({
      sliceId: 's', state: 'settled', instrument: 'gcp_vertex', region: 'us-central1', dataClass: 'D2', units: '10', unit: 'gpu_hour', pricePerUnit: '2.38',
      priceCurrency: 'USD', effectiveAllInPerUnit: null, isPrint: true, settledAt: NOW, printedAt: null, evidencePackId: 'p', complete: true, packSha256: 'abc',
      sellerSchedule: true, buyerSchedule: true, consentInstrument: true, executionConfirmation: true, settlement: true, settledPriceDocument: true,
      uboOverlapResult: false, brokerAttestedAt: NOW, hoursToClose: null, remainingTermBucket: null, deskPrincipal: false, referenceId: null,
      decision: null, decisionReason: null, decisionSha: null, decidedAt: null, ...over,
    }) as IntakeRow

  it('lists the ten items, and a missing one fails', () => {
    expect(packItems(row()).map((i) => i.pass)).toEqual(Array(10).fill(true))
    const items = packItems(row({ packSha256: null, uboOverlapResult: true }))
    expect(items.filter((i) => !i.pass).map((i) => i.key).sort()).toEqual(['pack_hash', 'ubo_overlap'])
    expect(items.find((i) => i.key === 'ubo_overlap')?.ubo).toBe('found')
  })

  it('a pack is pending until it is printed, or returned on this very hash', () => {
    expect(packPending(row())).toBe(true)
    expect(packPending(row({ referenceId: 'ref' }))).toBe(false)
    expect(packPending(row({ decision: 'rejected', decisionSha: 'abc' }))).toBe(false)
    // Returned, then re-sealed by the desk under a new hash: pending again.
    expect(packPending(row({ decision: 'rejected', decisionSha: 'old' }))).toBe(true)
  })
})
