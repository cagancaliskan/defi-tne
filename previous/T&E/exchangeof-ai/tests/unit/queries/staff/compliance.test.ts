/* Compliance › To do's rows (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §4.4, §9.1, W5-7, W5-11;
   BUILD-SPEC-W3-7 V18).

   `composeComplianceTodo` is pure: each open item becomes one LINK ROW to its sheet over To do; a
   halt leads and is counted only when a restore someone else asked for waits on this reader; a
   two-person request the reader asked for waits on someone else; V18's pager rows are sanctions
   rows and lateness, never an alert kind; concentration and re-verification are info lines, never
   rows (W5-11). `composeComplianceCounts` gives the officers their own rows and counts with NO
   SUBJECT — by type and at run time. Every key a row carries exists in both locales. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { Permission } from '@/lib/auth/roles'
import type { HaltRow } from '@/lib/queries/compliance/halts'
import type { ComplianceFacts } from '@/lib/queries/staff/compliance'
import type { StaffRow } from '@/lib/queries/staff/work-queue'

vi.mock('@/lib/auth/session', () => ({}))
vi.mock('@/lib/auth/access', () => ({ can: () => true, mayOpen: () => true, providerAreaStatus: () => 'denied' }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => Object.assign((k: string) => k, { has: () => false }), getLocale: async () => 'en' }))
for (const m of ['alerts', 'appeals', 'concentration', 'disputes', 'halts', 'holds', 'kyb', 'ladder', 'overview', 'payouts', 'provenance', 'refund-now', 'reverification', 'sanctions', 'terms-check', 'tm', 'waitlist']) {
  vi.doMock(`@/lib/queries/compliance/${m}`, () => ({}))
}
vi.mock('@/lib/queries/desk/reference', () => ({}))
vi.mock('@/lib/queries/staff/desk', () => ({ deskToday: async () => [] }))
vi.mock('@/lib/queries/staff/admin', () => ({ adminHealth: async () => [] }))
vi.mock('@/lib/queries/staff/index-today', () => ({ indexToday: async () => [] }))
vi.mock('@/lib/queries/staff/provider', () => ({ providerRequests: async () => [] }))

const { composeComplianceTodo, composeComplianceCounts, emptyComplianceFacts, infoLines, restoresWaitingOn, TITLE_KEY } = await import('@/lib/queries/staff/compliance')
const { countNeeds, orderStaff } = await import('@/lib/queries/staff/work-queue')
const { routes, withQuery } = await import('@/lib/routes')

const NOW = '2026-09-26T09:00:00.000Z'
const ME = 'user-me'
const OTHER = 'user-other'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const CASE: readonly Permission[] = [
  'compliance.case.read', 'compliance.waitlist.approve', 'compliance.kyb.decide', 'compliance.sanctions.review', 'compliance.provenance.decide',
  'compliance.hold.release', 'compliance.tm.tune', 'compliance.ladder.step', 'compliance.ladder.lift', 'compliance.appeal.decide',
  'compliance.payout_destination.approve', 'register.commitment.verify_assisted', 'desk.authority.confirm', 'halt.restore',
  'compliance.payout.approve',
]
const may = (held: readonly Permission[]) => (p: Permission) => held.includes(p)

const WORDS = {
  kind: (k: string) => `K(${k})`,
  tier: (c: string) => `T(${c})`,
  rule: (c: string) => `R(${c})`,
  step: (c: string) => `S(${c})`,
  scope: (c: string) => `H(${c})`,
  provider: (c: string) => `P(${c})`,
  list: (items: readonly string[]) => items.join(' and '),
}

function facts(over: Partial<ComplianceFacts> = {}): ComplianceFacts {
  return { ...emptyComplianceFacts(ME, WORDS), ...over }
}

function halt(n: number, over: Partial<HaltRow> = {}): HaltRow {
  return {
    id: id(n), scope: 'settlement_run', seen: true, scopeRef: null, haltedByName: 'Leyla Kurtuluş', trigger: 'processor notice',
    haltedAt: '2026-09-12T10:00:00.000Z', restoredAt: null, disclosedToMembersAt: null, restoreFourEyesActionId: null,
    restoreRequestedById: null, restoreRequestedByName: null, restoreApprovedByName: null, ...over,
  }
}

/** Every case kind once, as the reads return them. */
function everything(): ComplianceFacts {
  return facts({
    halts: [halt(1)],
    waitlist: [{
      id: id(2), email: 'ana@buyer.example', company: 'Buyer 1 Ltd', corporateDomain: 'buyer.example', jurisdiction: 'US', requestedAt: '2026-09-01T00:00:00.000Z',
      domainProvenAt: null, sanctionsResult: 'clear', sanctionsScreenedAt: null, note: null, applicantEmailVerified: true, accountKind: 'company',
      admissionBasis: 'domain_proof', registrationNumber: null, applicantName: 'Ana', declaredActsForCompany: true, declaredBusinessUse: false,
      representativeStarted: false, representativeVerified: false, registryLegalName: null, identityMatched: false,
    }],
    kyb: [
      { kybCheckId: id(30), tenantId: id(3), tenantName: 'Buyer 1 Ltd', jurisdiction: 'US', orgType: 'customer', tierRequested: 'T2', currentTier: 'T1', status: 'pending', createdAt: '2026-09-02T00:00:00.000Z', slaDeadline: '2026-09-23', incorporationAgeDays: null, newSellerCollateral: false },
      { kybCheckId: id(31), tenantId: id(3), tenantName: 'Buyer 1 Ltd', jurisdiction: 'US', orgType: 'customer', tierRequested: 'T3', currentTier: 'T1', status: 'pending', createdAt: '2026-09-10T00:00:00.000Z', slaDeadline: '2026-10-01', incorporationAgeDays: null, newSellerCollateral: false },
    ],
    sanctions: [{ id: id(4), tenantId: id(40), tenantName: 'Kızıltepe', subjectType: 'org', subjectRef: id(40), lists: ['OFAC', 'EU'], result: 'near_miss', score: '0.91', screenedAt: '2026-09-20T00:00:00.000Z', disposition: null, disposedByName: null, deltaRun: true }],
    provenance: [{ id: id(5), tenantId: id(50), tenantName: 'Seller 4 Holdings', listingId: id(51), signedAt: '2026-09-20T00:00:00.000Z', promotionalAny: true, grantedAny: false, thirdPartyAcquired: false, fromCreditBroker: false, retainUntil: '2033-09-20', decision: null, reviewedAt: null }],
    holds: [{ reviewId: id(6), listingId: id(61), tenantId: id(60), tenantName: 'Seller 4 Holdings', instrument: 'openai_gc', ratio: '0.55', band: 'amber', openedAt: '2026-09-26T06:00:00.000Z', dueAt: '2026-09-26T11:00:00.000Z', hoursLeft: 2, distressAttested: true, collateralNote: null, amberCapUsagePct: null, screenBasis: {} }],
    tm: [{ id: id(7), rule: 'TM1', tenantId: id(70), tenantName: 'Northwind Systems', openedAt: '2026-09-20T00:00:00.000Z', triageDueAt: '2026-09-22T00:00:00.000Z', ownerName: null, disposition: null, falsePositive: null, caseRef: null }],
    appeals: [{ id: id(8), tenantId: id(80), tenantName: 'Meridian Labs', sanctionEventId: id(81), sanctionStep: 'suspended', filedAt: '2026-09-20T00:00:00.000Z', dueAt: '2026-10-04T00:00:00.000Z', decision: null, decidedAt: null, publishedAt: null, restoredAt: null, feeCreditAmount: null, feeCreditCurrency: null, evidenceDocumentId: null, sanctionLiftedAt: null }],
    counters: [
      { tenantId: id(9), tenantName: 'Red Seller', redCount30d: 4, currentStep: 'observation' },
      { tenantId: id(91), tenantName: 'Quiet Seller', redCount30d: 1, currentStep: null },
      { tenantId: id(92), tenantName: 'Gone Seller', redCount30d: 9, currentStep: 'delisted' },
    ],
    ladder: [{ id: id(10), tenantId: id(100), tenantName: 'Lifted Seller', step: 'suspended', trigger: 'five reds', public: false, authorityName: null, at: '2026-09-15T00:00:00.000Z', liftedAt: null, liftFourEyesActionId: id(101), liftRequestedById: OTHER, liftRequestedByName: 'İpek Doğan', liftApprovedByName: null }],
    payouts: [
      { fourEyesActionId: id(11), accountId: id(110), tenantId: id(111), tenantName: 'Northwind Systems', requestedByUserId: 'owner-1', requestedByName: 'Dana Whitfield', requestedAt: '2026-09-13T14:02:00.000Z', note: null, from: { refTail: '1234', holder: 'Northwind', jurisdiction: 'DE' }, to: { refTail: '9876', holder: 'Northwind', jurisdiction: 'US' }, superseded: false },
      { fourEyesActionId: id(12), accountId: id(120), tenantId: id(121), tenantName: 'Stale Co', requestedByUserId: 'owner-2', requestedByName: 'Old', requestedAt: '2026-09-10T00:00:00.000Z', note: null, from: { refTail: null, holder: 'x', jurisdiction: null }, to: { refTail: null, holder: 'y', jurisdiction: null }, superseded: true },
    ],
    refunds: [
      { sliceId: id(16), settlementId: id(160), payeeTenantId: id(161), payeeName: 'Halted Seller', payerName: 'Buyer 1 Ltd', amount: '60.000000', currency: 'USD', collectedAt: '2026-08-28T10:00:00.000Z', halted: true, fourEyesActionId: null, requestedById: null, requestedByName: null, requestedAt: null, note: null },
      { sliceId: id(17), settlementId: id(170), payeeTenantId: id(171), payeeName: 'Asked Seller', payerName: 'Buyer 2 Ltd', amount: '80.000000', currency: 'USD', collectedAt: '2026-08-27T10:00:00.000Z', halted: true, fourEyesActionId: id(172), requestedById: OTHER, requestedByName: 'İpek Doğan', requestedAt: '2026-09-25T09:00:00.000Z', note: 'day 28' },
    ],
    disputes: [{ sliceId: id(18), settlementId: id(180), payeeName: 'Disputed Seller', payerName: 'Buyer 3 Ltd', amount: '45.000000', currency: 'USD', disputeRef: 'dp_1', openedAt: '2026-09-20T10:00:00.000Z' }],
    terms: [{ requestId: id(13), commitmentId: id(130), commitmentLabel: 'Azure 2026', orgName: 'Pathfinder', requestedAt: '2026-09-24T00:00:00.000Z', provider: 'azure_foundry', kind: 'prepaid' }],
    authorities: [
      { id: id(14), provider: 'azure_foundry', instrument: null, personName: 'Jane Park', role: null, email: null, domainKnown: null, fingerprint: 'f', channelEstablishedIndependently: true, verifiedAt: null, active: true, createdBy: OTHER, verifiedBy: null, hasChannelEvidence: true },
      { id: id(15), provider: 'azure_foundry', instrument: null, personName: 'Done Person', role: null, email: null, domainKnown: null, fingerprint: 'g', channelEstablishedIndependently: true, verifiedAt: '2026-09-01T00:00:00.000Z', active: true, createdBy: OTHER, verifiedBy: ME, hasChannelEvidence: true },
    ],
  })
}

const byKind = (rows: StaffRow[]) => Object.fromEntries(rows.map((r) => [r.kind, r]))
const locale = (l: 'en' | 'tr') => ({
  compliance: JSON.parse(readFileSync(join(process.cwd(), 'messages', l, 'compliance.json'), 'utf8')),
  common: JSON.parse(readFileSync(join(process.cwd(), 'messages', l, 'common.json'), 'utf8')),
})
const has = (tree: Record<string, unknown>, key: string): boolean => {
  const [ns, ...rest] = key.split('.')
  let node: unknown = tree[ns]
  for (const k of rest) node = node && typeof node === 'object' ? (node as Record<string, unknown>)[k] : undefined
  return typeof node === 'string'
}

describe('composeComplianceTodo — one link row per open item', () => {
  const rows = composeComplianceTodo(everything(), may(CASE), NOW)
  const k = byKind(rows)

  it('draws every kind once, each a link row to its sheet over To do (the consent person to the desk page)', () => {
    expect(Object.keys(k).sort()).toEqual(['appeals', 'authority', 'dispute', 'halt', 'holds', 'kyb', 'ladder', 'lift', 'payouts', 'provenance', 'refund', 'sanctions', 'terms', 'tm', 'waitlist'])
    for (const r of rows) {
      expect(r.area).toBe('compliance')
      expect(r.action, `${r.kind} carries no button`).toBeNull()
      if (r.kind === 'authority') expect(r.href).toBe(withQuery(routes.desk.providers, { view: 'people' }))
      // SEAMS item 8: a dispute opens the slice-keyed `refund` sheet (no sheet address of its own).
      else if (r.kind === 'dispute') expect(r.href).toBe(routes.compliance.sheet('refund', r.key.slice('dispute:'.length)))
      else expect(r.href).toBe(routes.compliance.sheet(r.kind, r.key.slice(r.kind.length + 1)))
    }
  })

  it('names the item: the kind’s word and its subject, through the one passthrough title key', () => {
    expect(k.holds.title).toEqual({ key: TITLE_KEY, vars: { target: 'K(holds) · Seller 4 Holdings' } })
    expect(k.kyb.title.vars.target).toBe('K(kyb) · Buyer 1 Ltd')
    expect(k.kyb.sentence).toEqual({ key: 'compliance.todo.row.kyb', vars: { tier: 'T(T2)' } })
    expect(k.sanctions.sentence).toEqual({ key: 'compliance.todo.row.sanctions', vars: { lists: 'OFAC and EU' } })
    expect(k.holds.sentence).toEqual({ key: 'compliance.todo.row.holdsSigned', vars: { ratio: '0.55' } })
    expect(k.tm.sentence.vars).toEqual({ rule: 'R(TM1)' })
    expect(k.ladder.sentence.vars).toEqual({ step: 'S(warning)' })
  })

  it('one business check per organisation, the oldest', () => {
    expect(rows.filter((r) => r.kind === 'kyb')).toHaveLength(1)
    expect(k.kyb.key).toBe(`kyb:${id(3)}`)
  })

  it('a halt leads, carries the chip and is not counted; a hold past its review clock is late', () => {
    expect(k.halt.halt).toBe(true)
    expect(k.halt.counted).toBe(false)
    expect(k.halt.since).toBe('2026-09-12T10:00:00.000Z')
    expect(orderStaff(rows)[0].kind).toBe('halt')
    expect(k.holds.late).toBe(false)
    const late = composeComplianceTodo(everything(), may(CASE), '2026-09-26T12:00:00.000Z')
    expect(byKind(late).holds.late).toBe(true)
    expect(byKind(late).tm.late).toBe(true)
  })

  it('a ladder row only from the re-audit line, never past the last step; a superseded payout change is no row', () => {
    expect(rows.filter((r) => r.kind === 'ladder').map((r) => r.key)).toEqual([`ladder:${id(9)}`])
    expect(rows.filter((r) => r.kind === 'payouts').map((r) => r.key)).toEqual([`payouts:${id(11)}`])
    expect(rows.filter((r) => r.kind === 'authority')).toHaveLength(1)
  })

  it('mine follows the verb: a seat without it reads the row, uncounted', () => {
    const none = composeComplianceTodo(everything(), may(['compliance.case.read']), NOW)
    expect(none.every((r) => !r.mine && !r.counted)).toBe(true)
    expect(countNeeds(none)).toEqual({ n: 0, late: 0 })
    expect(countNeeds(rows).n).toBe(rows.filter((r) => r.kind !== 'halt').length)
  })

  it('a refund now (F7): nobody asked — a holder of the verb asks; someone else asked — the holder approves; the reader\'s own request waits', () => {
    const refunds = rows.filter((r) => r.kind === 'refund')
    expect(refunds.map((r) => r.key)).toEqual([`refund:${id(16)}`, `refund:${id(17)}`])
    const [due, askedRow] = refunds
    expect(due.title.vars.target).toBe('K(refund) · Halted Seller')
    expect(due.sentence.key).toBe('compliance.todo.row.refundDue')
    expect([due.mine, due.counted, due.since]).toEqual([true, true, '2026-08-28T10:00:00.000Z'])
    expect(askedRow.sentence).toEqual({ key: 'compliance.todo.row.refundYou', vars: { name: 'İpek Doğan' } })
    expect([askedRow.mine, askedRow.counted, askedRow.created]).toEqual([true, true, '2026-09-25T09:00:00.000Z'])
    const f = everything()
    const mineAsked = byKind(composeComplianceTodo({ ...f, refunds: [{ ...f.refunds[1], requestedById: ME }] }, may(CASE), NOW)).refund
    expect([mineAsked.mine, mineAsked.counted]).toEqual([false, false])
    expect(mineAsked.sentence.key).toBe('compliance.todo.row.refundAsked')
    const noVerb = composeComplianceTodo(f, may(['compliance.case.read']), NOW).filter((r) => r.kind === 'refund')
    expect(noVerb.every((r) => !r.mine && !r.counted)).toBe(true)
  })

  it('a dispute (SEAMS item 8, F8 pending): a holder of the payout-approval verb records how it closed', () => {
    const d = rows.find((r) => r.kind === 'dispute')!
    expect(d.key).toBe(`dispute:${id(18)}`)
    expect(d.title.vars.target).toBe('K(dispute) · Disputed Seller')
    expect(d.sentence.key).toBe('compliance.todo.row.dispute')
    expect([d.mine, d.counted, d.since]).toEqual([true, true, '2026-09-20T10:00:00.000Z'])
    const noVerb = composeComplianceTodo(everything(), may(['compliance.case.read']), NOW).filter((r) => r.kind === 'dispute')
    expect(noVerb.every((r) => !r.mine && !r.counted)).toBe(true)
  })

  it('a two-person request the reader asked for waits on someone else', () => {
    const f = everything()
    const mineAsked = composeComplianceTodo(
      { ...f, ladder: [{ ...f.ladder[0], liftRequestedById: ME }], payouts: [{ ...f.payouts[0], requestedByUserId: ME }], authorities: [{ ...f.authorities[0], createdBy: ME }] },
      may(CASE),
      NOW,
    )
    const m = byKind(mineAsked)
    expect([m.lift.mine, m.payouts.mine, m.authority.mine]).toEqual([false, false, false])
    expect([m.lift.counted, m.payouts.counted, m.authority.counted]).toEqual([false, false, false])
  })

  it('a restore someone else asked for is counted for a holder of halt.restore; one the reader asked for is not', () => {
    const asked = halt(1, { restoreFourEyesActionId: id(99), restoreRequestedById: OTHER, restoreRequestedByName: 'İpek Doğan' })
    const theirs = byKind(composeComplianceTodo(facts({ halts: [asked] }), may(CASE), NOW)).halt
    expect(theirs.counted).toBe(true)
    expect(theirs.sentence).toEqual({ key: 'compliance.todo.row.restoreYou', vars: { name: 'İpek Doğan' } })
    const mine = byKind(composeComplianceTodo(facts({ halts: [{ ...asked, restoreRequestedById: ME }] }), may(CASE), NOW)).halt
    expect(mine.counted).toBe(false)
    expect(mine.sentence.key).toBe('compliance.todo.row.restoreAsked')
  })

  it('V18: a nightly hit not already a name match is one; an SLA breach is the lateness of its hold; no alert kind', () => {
    const f = everything()
    const withAlerts = composeComplianceTodo(
      {
        ...f,
        alerts: [
          { id: 'a1', severity: 2, title: 'sanctions_hit', body: 'x', subjectRef: `sanctions_screen:${id(4)}`, pagedAt: NOW, acknowledgedAt: null },
          { id: 'a2', severity: 2, title: 'sanctions_hit', body: 'x', subjectRef: `sanctions_screen:${id(44)}`, pagedAt: NOW, acknowledgedAt: null },
          { id: 'a3', severity: 2, title: 'sla_breach', body: 'x', subjectRef: id(6), pagedAt: NOW, acknowledgedAt: null },
          { id: 'a4', severity: 2, title: 'sanctions_hit', body: 'x', subjectRef: `sanctions_screen:${id(45)}`, pagedAt: NOW, acknowledgedAt: NOW },
        ],
      },
      may(CASE),
      NOW,
    )
    expect(withAlerts.filter((r) => r.kind === 'sanctions').map((r) => r.key).sort()).toEqual([`sanctions:${id(4)}`, `sanctions:${id(44)}`].sort())
    expect(byKind(withAlerts).holds.late).toBe(true)
    expect(withAlerts.some((r) => (r.kind as string) === 'alert')).toBe(false)
  })

  it('W5-11: concentration and re-verification are info lines, never rows — and no line at zero', () => {
    expect(rows.some((r) => ['concentration', 'reverification'].includes(r.kind))).toBe(false)
    expect(infoLines({ concentration: 0, reverify: 0, reverifyDays: 30 })).toEqual([])
    const lines = infoLines({ concentration: 1, reverify: 3, reverifyDays: 30 })
    expect(lines.map((l) => l.key)).toEqual(['compliance.todo.info.concentrationOne', 'compliance.todo.info.reverification'])
    expect(lines[1].vars).toEqual({ n: '3', days: '30' })
    // W6-R: a limit breach opens Records › Limits, an expiring verification Members.
    expect(lines.map((l) => l.href)).toEqual([withQuery(routes.compliance.records, { view: 'limits' }), routes.compliance.members])
    expect(lines.map((l) => l.kind)).toEqual(['concentration', 'reverification'])
  })

  it('every key a row carries exists in both locales', () => {
    const asked = halt(2, { restoreFourEyesActionId: id(98), restoreRequestedById: OTHER, restoreRequestedByName: 'X' })
    const all = [...composeComplianceTodo({ ...everything(), halts: [halt(1), asked, halt(3, { scope: 'provider_listings' })] }, may(CASE), NOW)]
    for (const l of ['en', 'tr'] as const) {
      const tree = locale(l)
      for (const r of all) {
        expect(has(tree, r.title.key), `${l} ${r.title.key}`).toBe(true)
        expect(has(tree, r.sentence.key), `${l} ${r.sentence.key}`).toBe(true)
      }
    }
  })
})

describe('composeComplianceCounts — the officers read counts, never names', () => {
  const overview = {
    asOf: NOW,
    queues: [
      { key: 'waitlist', count: { value: '2' }, breachedCount: { value: '0' }, href: '/x' },
      { key: 'kyb', count: { value: '1' }, breachedCount: { value: '1' }, href: '/x' },
      { key: 'tm', count: { value: '0' }, breachedCount: { value: '0' }, href: '/x' },
      { key: 'concentration', count: { value: '4' }, breachedCount: { value: '0' }, href: '/x' },
      { key: 'halts', count: { value: '2' }, breachedCount: { value: '0' }, href: '/x' },
    ],
  } as never

  it('counts carry exactly a kind, open and late: no subject, and nothing at zero or outside the kinds', () => {
    const { counts } = composeComplianceCounts(overview, [], [])
    expect(counts).toEqual([
      { kind: 'waitlist', open: 2, late: 0 },
      { kind: 'kyb', open: 1, late: 1 },
    ])
    for (const c of counts) expect(Object.keys(c).sort()).toEqual(['kind', 'late', 'open'])
  })

  it('a restore waiting on the officer is counted, with Review; the other halts are link rows, uncounted', () => {
    const h1 = halt(1, { scope: 'settlement_run', restoreFourEyesActionId: id(50), restoreRequestedById: OTHER, restoreRequestedByName: 'İpek Doğan', restoreRequestedAt: '2026-09-25T00:00:00.000Z' })
    const h2 = halt(2, { scope: 'provider_listings' })
    const restores = restoresWaitingOn([h1, h2], ME, may(['halt.restore', 'compliance.overview.read']))
    expect(restores).toEqual([{ haltId: id(1), fourEyesActionId: id(50), requestedByName: 'İpek Doğan', requestedAt: '2026-09-25T00:00:00.000Z' }])
    const { rows } = composeComplianceCounts(overview, [h1, h2], restores, WORDS, NOW)
    const first = rows.find((r) => r.key === `halt:${id(1)}`) as StaffRow
    const second = rows.find((r) => r.key === `halt:${id(2)}`) as StaffRow
    expect(first.title.vars.target).toBe('K(restore) · H(settlement_run)')
    expect(first.counted).toBe(true)
    expect(first.action).toEqual({ labelKey: 'common.work.action.review', href: routes.compliance.sheet('halt', id(1)) })
    expect(second.counted).toBe(false)
    expect(second.sentence.key).toBe('compliance.todo.row.haltRecordedOnly')
    expect(countNeeds(rows)).toEqual({ n: 1, late: 0 })
  })

  it('an officer who asked for the restore is not asked to approve it', () => {
    const h = halt(1, { restoreFourEyesActionId: id(50), restoreRequestedById: ME, restoreRequestedByName: 'Me' })
    expect(restoresWaitingOn([h], ME, may(['halt.restore']))).toEqual([])
  })
})
