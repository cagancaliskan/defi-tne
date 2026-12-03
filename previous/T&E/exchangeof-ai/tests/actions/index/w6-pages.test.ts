/* Index › Series, a series, Inputs, Rules and Governance after the Wave 6 merge (W6-L4, 26 Sep 2026;
   w6-staff-merges.md §6.14–6.17; BUILD-SPEC-W3-7 §4.0 W6-L4).

     status      one chip per series, and the right one: ended and suspended win, then a computed day
                 waiting for its decision, then what the last published day was — and no chip at all
                 for a series with nothing computed ("computed but not published" would be false);
     addresses   every sheet and fold the merged pages open is a query over its page, built once
                 (lib/routes.ts `routes.index.sheet.*`, lifted from components/index/hrefs.ts, which is
                 gone — debt register #70): Transfers in is written as no view at all;
     inputs      a pack is waiting exactly when Today counts it (`packPending`), accepted once printed,
                 rejected otherwise;
     proposals   waiting · approved · declined, from the committee's latest decision;
     the pages   no decision from a list (S3: Inputs imports no accept or reject action), no chart on a
                 list page, one filled button on Rules and none on Governance, every sheet file marked
                 for W7 (`data-template`, and a record sheet's next-step sentence). */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// The pure pieces only: the queue module's reads and the session are never reached here.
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

import { intakeState } from '@/components/index/inputs'
import { proposalState, proposedVersion } from '@/components/index/method-params'
import { draftOf, latestPublished, seriesStatus } from '@/components/index/series-rows'
import type { IntakeRow, PointRow } from '@/lib/queries/index/read'
import { GOVERNANCE_SHEETS, isGovernanceSheet, routes } from '@/lib/routes'

const ROOT = join(__dirname, '..', '..', '..')
const INDEX = 'app/[locale]/(index)/index'
const code = (p: string) =>
  readFileSync(join(ROOT, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const point = (over: Partial<PointRow>): PointRow => ({
  id: 'p', seriesId: 's', asOf: '2026-09-13', revisionNo: 0, value: '0.62', currency: 'USD', nTx: 7, nPairs: 5, maxPairShare: null,
  maxContributorShare: null, basisComposition: {}, flagged: false, flagReason: null, attribution: {}, methodologyVersion: 'ref-v0',
  publishedAt: '2026-09-13T18:00:00.000Z', revisedAt: null, revisionReason: null, lockedAt: null, createdAt: '2026-09-13T17:00:00.000Z', counterparties: 4,
  ...over,
})
const live = { suspendedAt: null, delistedAt: null }

describe('a series says one thing about itself', () => {
  it('ended and suspended win over anything published', () => {
    expect(seriesStatus({ suspendedAt: '2026-09-01T00:00:00.000Z', delistedAt: '2026-09-20T00:00:00.000Z' }, [point({})])?.code).toBe('delisted')
    expect(seriesStatus({ suspendedAt: '2026-09-01T00:00:00.000Z', delistedAt: null }, [point({})])).toEqual({ code: 'suspended', tone: 'refused' })
  })

  it('a computed day nobody has published is the draft; otherwise the last published day decides', () => {
    const draft = point({ id: 'd', asOf: '2026-09-14', publishedAt: null })
    expect(seriesStatus(live, [draft, point({})])?.code).toBe('draft')
    expect(draftOf([draft, point({})])?.id).toBe('d')
    expect(latestPublished([draft, point({ id: 'x' })])?.id).toBe('x')
    expect(seriesStatus(live, [point({ flagged: true })])?.code).toBe('assessment')
    expect(seriesStatus(live, [point({})])?.code).toBe('index')
  })

  it('nothing computed, no chip — never "computed but not published"', () => {
    expect(seriesStatus(live, [])).toBeNull()
  })
})

describe('the merged pages\' addresses', () => {
  it('the builders live in lib/routes.ts alone (#70): components/index/hrefs.ts is gone and nothing imports it', () => {
    expect(existsSync(join(ROOT, 'components/index/hrefs.ts'))).toBe(false)
    for (const f of ['series/[id]/page.tsx', 'governance/page.tsx', 'rules/page.tsx', 'inputs/page.tsx', '_sheets/day.tsx', '_sheets/intake.tsx', '_sheets/proposal.tsx']) {
      expect(code(`${INDEX}/${f}`), f).not.toMatch(/components\/index\/hrefs|indexHref/)
    }
  })

  it('a sheet or a fold is a query over its page', () => {
    expect(routes.index.sheet.day('abc', '2026-09-13')).toBe('/index/series/abc?sheet=day&date=2026-09-13')
    expect(routes.index.sheet.intake('slice-1')).toBe('/index/inputs?sheet=intake&id=slice-1')
    expect(routes.index.sheet.proposal('doc-1')).toBe('/index/rules?sheet=proposal&id=doc-1')
    expect(routes.index.sheet.propose()).toBe('/index/rules?sheet=propose')
    expect(routes.index.sheet.rulesOpen('api')).toBe('/index/rules?open=api')
    expect(routes.index.sheet.governanceOpen('oversight')).toBe('/index/governance?open=oversight')
    expect(routes.index.sheet.governanceSheet('barrier-test')).toBe('/index/governance?sheet=barrier-test')
  })

  it('Transfers in is written as no view at all', () => {
    expect(routes.index.sheet.inputs('intake')).toBe('/index/inputs')
    expect(routes.index.sheet.inputs('reference')).toBe('/index/inputs?view=reference')
  })

  it('every Governance sheet kind has its file, and nothing else is one', () => {
    for (const kind of GOVERNANCE_SHEETS) expect(code(`${INDEX}/_sheets/${kind}.tsx`)).toMatch(/data-template="flow"/)
    expect(isGovernanceSheet('entity')).toBe(true)
    expect(isGovernanceSheet('pack')).toBe(false)
  })
})

describe('Inputs and proposals, in words', () => {
  const pack = (over: Partial<IntakeRow>) => ({ referenceId: null, decision: null, decisionSha: null, packSha256: 'h1', ...over }) as IntakeRow

  it('a pack waits until it is printed or returned against its current hash', () => {
    expect(intakeState(pack({}))).toBe('waiting')
    expect(intakeState(pack({ referenceId: 'ref' }))).toBe('accepted')
    expect(intakeState(pack({ decision: 'rejected', decisionSha: 'h1' }))).toBe('rejected')
    // Returned against an older hash, and the pack has changed since: it waits again.
    expect(intakeState(pack({ decision: 'rejected', decisionSha: 'h0' }))).toBe('waiting')
  })

  it('a proposal is waiting, approved or declined; its version is read from the document', () => {
    expect(proposalState(null).code).toBe('waiting')
    expect(proposalState('accepted').code).toBe('approved')
    expect(proposalState('rejected').code).toBe('declined')
    expect(proposedVersion('{"version":"ref-v1"}')).toBe('ref-v1')
    expect(proposedVersion('not json')).toBeNull()
    expect(proposedVersion(null)).toBeNull()
  })
})

describe('the pages themselves', () => {
  it('Inputs decides nothing from a list (S3): no accept or reject action is imported', () => {
    const s = code(`${INDEX}/inputs/page.tsx`)
    expect(s).not.toMatch(/acceptIntakeAction|rejectIntakeAction/)
    expect(code(`${INDEX}/_sheets/intake.tsx`)).toMatch(/acceptIntakeAction/)
  })

  it.each(['series/page.tsx', 'inputs/page.tsx', 'rules/page.tsx', 'governance/page.tsx'])('%s draws no chart and no number box', (file) => {
    expect(code(`${INDEX}/${file}`)).not.toMatch(/@\/components\/charts\/|<StatTile|<StatStrip/)
  })

  it('Rules has one filled button (Propose a change…); Governance has none — each fold\'s action is outline', () => {
    /* A filled button is a <Button> with no `variant` (the stock default). Its size is not the
       question: Part 1's size audit made a page's own act default size (`<Button asChild>`), and a
       fold's action stays `sm`. */
    const filled = /<Button\b(?![^>]*\bvariant=)[^>]*>/g
    const rules = code(`${INDEX}/rules/page.tsx`)
    expect(rules.match(filled)?.length).toBe(1)
    expect(rules).toMatch(/<Button asChild>/)
    const gov = code(`${INDEX}/governance/page.tsx`)
    expect(gov.match(filled) ?? []).toEqual([])
    expect(gov).toMatch(/<Button asChild variant="outline" size="sm">/)
  })

  it('the record sheets carry a next-step sentence or say there is nothing to do', () => {
    for (const f of ['day', 'intake', 'proposal']) {
      const s = code(`${INDEX}/_sheets/${f}.tsx`)
      expect(s, f).toMatch(/data-template="record"/)
      expect(s, f).toMatch(/data-sheet-next=""/)
      expect(s, f).toMatch(/data-sheet-nothing=""/)
    }
  })

  it('the series page keeps its one full figure, and the day sheet has none', () => {
    expect(code(`${INDEX}/series/[id]/page.tsx`).match(/density="full"/g)?.length).toBe(1)
    expect(code(`${INDEX}/_sheets/day.tsx`)).not.toMatch(/density="full"/)
  })
})
