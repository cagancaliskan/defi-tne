/* Desk › Today's rows (Wave 5, W5-L2, 26 Sep 2026; w5-staff-lists.md §4.3, §4.3.1, §9.1).

   `composeDeskToday` is pure: every step the data is at becomes one row kind; a blocked payout is
   a waiting row with the §4.3.1 key and no action; no row carries a halt's scope, trigger or
   caller; `no_person` when nobody at the provider can consent; `mine` follows the step's verb. */
import { describe, expect, it, vi } from 'vitest'

import type { DeskFacts } from '@/lib/queries/staff/desk'
import type { TodayListing, TodaySlice } from '@/lib/queries/desk/transfer'
import type { Permission } from '@/lib/auth/roles'

vi.mock('@/lib/auth/session', () => ({}))
vi.mock('@/lib/auth/access', () => ({ can: () => true, mayOpen: () => true, providerAreaStatus: () => 'denied' }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => Object.assign((k: string) => k, { has: () => false }) }))
vi.mock('@/lib/queries/desk/transfer', () => ({ deskTodayFacts: async () => null, payoutBlockers: async () => ({}) }))
vi.mock('@/lib/queries/staff/compliance', () => ({ complianceTodo: async () => [] }))
vi.mock('@/lib/queries/staff/admin', () => ({ adminHealth: async () => [] }))
vi.mock('@/lib/queries/staff/index-today', () => ({ indexToday: async () => [] }))
vi.mock('@/lib/queries/staff/provider', () => ({ providerRequests: async () => [] }))

const { composeDeskToday, heldSentence } = await import('@/lib/queries/staff/desk')

const NOW = '2026-09-26T09:00:00.000Z'
const DESK: readonly Permission[] = [
  'desk.read', 'desk.listing.attest', 'desk.listing.precheck', 'desk.match.create', 'desk.consent_request.create', 'desk.authority.write',
  'slice.transition.consented', 'slice.transition.executed', 'settlement.payout', 'evidence_pack.write', 'desk.deal.write', 'desk.reconciliation.read',
]
const may = (held: readonly Permission[]) => (p: Permission) => held.includes(p)

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function listing(n: number, over: Partial<TodayListing> = {}): TodayListing {
  return {
    id: id(n), state: 'intake', sellerName: 'Northwind Systems', instrument: 'azure_ptu', provider: 'azure_foundry',
    priceMode: 'desk', unitsLeft: true, created: '2026-09-01T00:00:00.000Z', due: null, ...over,
  }
}

function slice(n: number, over: Partial<TodaySlice> = {}): TodaySlice {
  return {
    id: id(n), listingId: id(900 + n), state: 'matched', sellerName: 'Meridian Labs', buyerName: 'Buyer 1 Ltd', instrument: 'azure_ptu',
    provider: 'azure_foundry', created: '2026-09-02T00:00:00.000Z', buyerConfirmsBy: null, consentRequest: null, personOnFile: true,
    packComplete: false, priceMode: 'desk', payoutFailed: false, assemblyRefused: false, due: null, ...over,
  }
}

function facts(over: Partial<DeskFacts> = {}): DeskFacts {
  return {
    listings: [], slices: [], deals: [], unconfirmed: [], newSellerLeads: 0, openBreaks: 0, blocks: {}, userId: 'u-me',
    // Round 3 · Stage 5: a statement in force far ahead, so no statement row unless a test asks.
    statement: { validUntil: '2099-01-01T00:00:00.000Z', waiting: 0 }, deskLead: false,
    words: { provider: (c) => `P(${c})`, instrument: (c) => `I(${c})`, stage: (c) => `S(${c})` },
    ...over,
  }
}

const byKind = (rows: ReturnType<typeof composeDeskToday>) => Object.fromEntries(rows.map((r) => [r.kind, r]))

describe('composeDeskToday — one row per step the data is at', () => {
  it('turns every listing step into its row, with the sheet as the record and the step as the link', () => {
    const rows = composeDeskToday(
      facts({
        listings: [
          listing(1, { state: 'intake' }),
          listing(2, { state: 'kyb_cleared', due: '2026-09-25T23:59:59.999Z' }),
          listing(3, { state: 'listed' }),
          listing(4, { state: 'listed', priceMode: 'posted' }),
          listing(5, { state: 'listed', unitsLeft: false }),
          listing(6, { state: 'attested' }),
        ],
      }),
      may(DESK),
      NOW,
    )
    expect(rows.map((r) => r.key).sort()).toEqual([`ask:${id(2)}`, `check:${id(1)}`, `match:${id(3)}`])
    const k = byKind(rows)
    expect(k.check!.href).toBe(`/desk?sheet=transfer&id=${id(1)}`)
    expect(k.check!.action).toEqual({ labelKey: 'desk.today.action.check', href: `/desk?sheet=transfer&id=${id(1)}` })
    expect(k.ask!.sentence).toEqual({ key: 'desk.today.row.ask', vars: { provider: 'P(azure_foundry)' } })
    expect(k.ask!.late).toBe(true)
    expect(k.match!.href).toBe(`/desk?sheet=transfer&id=${id(3)}&step=match`)
    expect(k.match!.action?.href).toBe(`/desk?sheet=transfer&id=${id(3)}&step=match`)
    expect(k.check!.title).toEqual({ key: 'desk.today.row.title', vars: { seller: 'Northwind Systems', instrument: 'I(azure_ptu)' } })
  })

  it('turns every slice step into its row', () => {
    const rows = composeDeskToday(
      facts({
        slices: [
          slice(1, { buyerConfirmsBy: '2026-09-29T21:00:00.000Z' }),
          slice(2),
          slice(3, { personOnFile: false }),
          slice(4, { state: 'consent_requested', consentRequest: { state: 'sent', sentAt: '2026-09-23T08:00:00.000Z' } }),
          slice(5, { state: 'consented', due: '2026-10-07T23:59:59.999Z' }),
          slice(6, { state: 'executed', due: '2026-10-20T09:00:00.000Z', payoutFailed: true }),
          slice(7, { state: 'settled' }),
          slice(8, { state: 'settled', packComplete: true }),
          slice(9, { state: 'printed' }),
        ],
      }),
      may(DESK),
      NOW,
    )
    const k = byKind(rows)
    expect(Object.keys(k).sort()).toEqual(['answer', 'confirm_wait', 'deliver', 'letter', 'no_person', 'payout', 'print_wait', 'proof'])
    expect(k.confirm_wait!.mine).toBe(false)
    expect(k.confirm_wait!.action).toBeNull()
    expect(k.confirm_wait!.due).toBe('2026-09-29T21:00:00.000Z')
    expect(k.letter!.sentence).toEqual({ key: 'desk.today.row.letter', vars: { provider: 'P(azure_foundry)' } })
    expect(k.no_person!.action).toEqual({ labelKey: 'desk.today.action.addPerson', href: '/desk/providers?sheet=provider&id=azure_foundry' })
    expect(k.no_person!.href).toBe(`/desk?sheet=transfer&id=${id(3)}`)
    expect(k.answer!.waitingDays).toBe(3)
    expect(k.answer!.due).toBeNull()
    expect(k.deliver!.due).toBe('2026-10-07T23:59:59.999Z')
    expect(k.payout!.action?.labelKey).toBe('desk.today.action.payout')
    expect(k.print_wait!.mine).toBe(false)
    expect(k.proof!.counted).toBe(true)
    expect(k.letter!.title).toEqual({ key: 'desk.today.row.titleSlice', vars: { seller: 'Meridian Labs', buyer: 'Buyer 1 Ltd', instrument: 'I(azure_ptu)' } })
  })

  it('a letter already sent is not a letter row, and an answered request is not an answer row', () => {
    const rows = composeDeskToday(
      facts({
        slices: [
          slice(1, { consentRequest: { state: 'sent', sentAt: NOW } }),
          slice(2, { state: 'consent_requested', consentRequest: { state: 'responded', sentAt: NOW } }),
        ],
      }),
      may(DESK),
      NOW,
    )
    expect(rows).toEqual([])
  })
})

describe('a blocked payout waits, in its own words, and says nothing about a halt', () => {
  it('is a waiting row with the §4.3.1 sentence and no action', () => {
    const rows = composeDeskToday(
      facts({ slices: [slice(1, { state: 'executed' })], blocks: { [id(1)]: { codes: ['halt_open', 'payout_held'], until: '2026-09-26T15:00:00.000Z' } } }),
      may(DESK),
      NOW,
    )
    expect(rows).toHaveLength(1)
    const [r] = rows
    expect(r!.kind).toBe('payout_held')
    expect(r!.mine).toBe(false)
    expect(r!.counted).toBe(false)
    expect(r!.action).toBeNull()
    expect(r!.sentence).toEqual({ key: 'desk.today.row.held.halt_open', vars: {} })
    expect(r!.until).toBe('2026-09-26T15:00:00.000Z')
  })

  it('no row carries a halt scope, reason, trigger or caller', () => {
    const rows = composeDeskToday(
      facts({ slices: [slice(1, { state: 'executed' })], blocks: { [id(1)]: { codes: ['halt_open'], until: null } } }),
      may(DESK),
      NOW,
    )
    const json = JSON.stringify(rows)
    for (const word of ['scope', 'reason', 'trigger', 'caller', 'secret_reads', 'settlement_run']) expect(json).not.toContain(word)
  })

  it('names the hold by when it ends, and never which hold it is', () => {
    expect(heldSentence({ codes: ['payout_held'], until: '2026-09-26T15:00:00.000Z' })?.key).toBe('desk.today.row.held.payout_held')
    expect(heldSentence({ codes: ['payout_held'], until: '2026-09-26T15:00:00.000Z' })?.vars.time).toMatch(/15:00/)
    expect(heldSentence({ codes: ['payout_held'], until: null })).toEqual({ key: 'desk.today.row.held.payout_heldNoTime', vars: {} })
    expect(heldSentence({ codes: ['recon_break_open', 'payee_account_missing'], until: null })?.key).toBe('desk.today.row.held.recon_break_open')
    // Round 4 · Part 3 (0610): the processor's own blockers, each with its sentence; a dispute outranks a break.
    expect(heldSentence({ codes: ['recon_break_open', 'dispute_open'], until: null })?.key).toBe('desk.today.row.held.dispute_open')
    expect(heldSentence({ codes: ['payee_payouts_disabled', 'payee_account_missing'], until: null })?.key).toBe('desk.today.row.held.payee_payouts_disabled')
    expect(heldSentence({ codes: ['settlement_check_failed'], until: null })?.key).toBe('desk.today.row.held.other')
    expect(heldSentence({ codes: ['payout_past_deadline'], until: null })).toBeNull()
    expect(heldSentence(undefined)).toBeNull()
  })

  it('a payout past its deadline and otherwise clear is a late payout row', () => {
    const rows = composeDeskToday(
      facts({ slices: [slice(1, { state: 'executed', due: '2026-10-20T09:00:00.000Z' })], blocks: { [id(1)]: { codes: ['payout_past_deadline'], until: null } } }),
      may(DESK),
      NOW,
    )
    expect(rows[0]!.kind).toBe('payout')
    expect(rows[0]!.late).toBe(true)
  })
})

describe('mine follows the verb, and information rows only reach the seat that acts on them', () => {
  it('a seat without the verb gets the step as a waiting row with no action', () => {
    const rows = composeDeskToday(facts({ slices: [slice(1, { state: 'executed', payoutFailed: true })] }), may(DESK.filter((p) => p !== 'settlement.payout')), NOW)
    expect(rows[0]!.kind).toBe('payout')
    expect(rows[0]!.mine).toBe(false)
    expect(rows[0]!.action).toBeNull()
  })

  it('deals, leads and breaks', () => {
    const f = facts({
      deals: [
        { id: id(1), customer: 'Northwind', provider: 'anthropic', stage: 'qualified', created: NOW },
        { id: id(2), customer: 'Lakeshore', provider: null, stage: 'qualified', created: NOW },
      ],
      newSellerLeads: 3,
      openBreaks: 1,
    })
    const k = byKind(composeDeskToday(f, may(DESK), NOW))
    expect(k.deal!.title).toEqual({ key: 'desk.today.row.dealTitle', vars: { customer: 'Northwind', provider: 'P(anthropic)' } })
    expect(k.deal!.sentence).toEqual({ key: 'desk.today.row.deal', vars: { step: 'S(baseline_frozen)' } })
    expect(k.deal!.href).toBe(`/desk/deals?sheet=deal&id=${id(1)}`)
    expect(k.leads!.sentence.key).toBe('desk.today.row.leads')
    expect(k.leads!.sentence.vars.n).toBe('3')
    expect(k.breaks!.sentence).toEqual({ key: 'desk.today.row.breaksOne', vars: {} })
    expect(composeDeskToday(f, may([]), NOW)).toEqual([])
  })

  it('a consent person someone else added is the confirmer\'s; one the reader added waits', () => {
    const unconfirmed = [
      { id: id(1), provider: 'openai', personName: 'Ada', addedBy: 'u-other', addedByName: 'İpek Doğan', created: NOW },
      { id: id(2), provider: 'openai', personName: 'Bo', addedBy: 'u-me', addedByName: 'Me', created: NOW },
      { id: id(3), provider: 'openai', personName: 'Cy', addedBy: null, addedByName: null, created: NOW },
    ]
    const lead = composeDeskToday(facts({ unconfirmed }), may([...DESK, 'desk.authority.confirm']), NOW)
    expect(lead.map((r) => [r.key, r.mine])).toEqual([
      [`authority:${id(1)}`, true],
      [`authority:${id(2)}`, false],
    ])
    expect(lead[0]!.sentence).toEqual({ key: 'desk.today.row.authority', vars: { name: 'İpek Doğan' } })
    const desk = composeDeskToday(facts({ unconfirmed }), may(DESK), NOW)
    expect(desk.map((r) => r.key)).toEqual([`authority:${id(2)}`])
  })

  it('no row is a form: every action is a link into the record', () => {
    const rows = composeDeskToday(
      facts({ listings: [listing(1), listing(2, { state: 'listed' })], slices: [slice(3), slice(4, { state: 'executed' })] }),
      may(DESK),
      NOW,
    )
    for (const r of rows) if (r.action) expect(r.action.href).toMatch(/^\/desk(\/providers)?\?/)
  })
})

/* Round 3 · Stage 5 (plan 3d): the desk sees a transfer only where a person is needed. */
describe('the automatic path: posted offers ask the desk only when something did not happen on its own', () => {
  it('an executed slice the run can pay is no row; one the run could not pay is a payout row', () => {
    expect(composeDeskToday(facts({ slices: [slice(1, { state: 'executed' })] }), may(DESK), NOW)).toEqual([])
    const rows = composeDeskToday(facts({ slices: [slice(1, { state: 'executed', payoutFailed: true })] }), may(DESK), NOW)
    expect(rows[0]!.kind).toBe('payout')
  })

  it('a posted offer: no proof row while the job seals it; a refused assembly is the desk lead’s proof row', () => {
    expect(composeDeskToday(facts({ slices: [slice(1, { state: 'settled', priceMode: 'posted' })] }), may(DESK), NOW)).toEqual([])
    const rows = composeDeskToday(facts({ slices: [slice(1, { state: 'settled', priceMode: 'posted', assemblyRefused: true })] }), may(DESK), NOW)
    expect(rows[0]!.kind).toBe('proof')
    expect(rows[0]!.sentence.key).toBe('desk.today.row.proofRefused')
    // A desk deal keeps its press.
    expect(composeDeskToday(facts({ slices: [slice(2, { state: 'settled' })] }), may(DESK), NOW)[0]!.sentence.key).toBe('desk.today.row.proof')
  })

  it('a posted offer still at matched with a person on file is a failed automatic letter', () => {
    const rows = composeDeskToday(facts({ slices: [slice(1, { priceMode: 'posted' })] }), may(DESK), NOW)
    expect(rows[0]!.kind).toBe('letter')
    expect(rows[0]!.sentence).toEqual({ key: 'desk.today.row.letterRetry', vars: { provider: 'P(azure_foundry)' } })
  })

  it('no standing statement in force: one row, the desk lead’s to sign, counting the proofs that wait', () => {
    const f = facts({ statement: { validUntil: null, waiting: 3 }, deskLead: true })
    const rows = composeDeskToday(f, may(DESK), NOW)
    expect(rows.map((r) => r.kind)).toEqual(['statement'])
    expect(rows[0]!.mine).toBe(true)
    expect(rows[0]!.sentence).toEqual({ key: 'desk.today.row.statementMany', vars: { n: '3' } })
    expect(rows[0]!.action).toEqual({ labelKey: 'desk.today.action.statement', href: '/desk/reports?sheet=statement' })
    // A desk seat that is not the lead sees it waiting; a seat that seals no proofs never sees it.
    const desk = composeDeskToday({ ...f, deskLead: false }, may(DESK), NOW)
    expect(desk[0]!.mine).toBe(false)
    expect(desk[0]!.action).toBeNull()
    expect(composeDeskToday(f, may(DESK.filter((p) => p !== 'evidence_pack.write')), NOW)).toEqual([])
  })

  it('a statement ending within a week is due again; one in force further out is not', () => {
    const soon = composeDeskToday(facts({ statement: { validUntil: '2026-09-28T00:00:00.000Z', waiting: 0 }, deskLead: true }), may(DESK), NOW)
    expect(soon[0]!.sentence.key).toBe('desk.today.row.statementRenew')
    expect(soon[0]!.due).toBe('2026-09-28T00:00:00.000Z')
    expect(composeDeskToday(facts({ statement: { validUntil: '2026-12-28T00:00:00.000Z', waiting: 0 }, deskLead: true }), may(DESK), NOW)).toEqual([])
  })
})
