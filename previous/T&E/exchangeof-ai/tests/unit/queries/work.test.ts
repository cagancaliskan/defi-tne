/* lib/queries/work.ts — what Home and the bell list, for every customer seat (W2 F2; BUILD-SPEC
   §3.2 and §3.10 W2-L2, DECISIONS-SPEC §3.3 L2).

   `composeWork` is pure, so the whole question is answerable without a database: a world in
   which something of every kind waits (inbox.test.ts's fixture, plus Home's own sources and a
   set of setup facts), asked of each customer role and of the one-person and personal shapes.

     · every row of mine carries a verb the seat holds, and THE count is the mine rows;
     · a signed low-price statement, a terms check in progress and a pending verification wait
       on someone else: listed, never counted, no holder names for compliance's;
     · stale sources and a Sell row each replace their alert group; no eligibility item survives;
     · setup rows: visibility per role, at most three of mine then "Then … more steps.", the
       one-person and personal shapes (goals from the tier, no buy-side rows, `personalCharts`
       while the personal texts are pending), the people row only when nobody can sell or buy;
     · the accounting review is a finance seat's row only (J35). */
import { describe, expect, it, vi } from 'vitest'

import { CUSTOMER_ROLES, PERMS, permits, type AuthorityGrant, type Permission, type Role } from '@/lib/auth/roles'
import { routes } from '@/lib/routes'

for (const m of [
  '@/lib/db/withSession',
  '@/lib/log',
  '@/lib/auth/access',
  '@/lib/auth/session',
  '@/lib/queries/auth/shell',
  '@/lib/queries/auth/authority',
  '@/lib/queries/auth/onboarding',
  '@/lib/queries/auth/sql',
  '@/lib/queries/auth/tenant',
  '@/lib/queries/market-buyer/eligibility',
  '@/lib/queries/market-buyer/matches',
  '@/lib/queries/market-buyer/sql',
  '@/lib/queries/market-seller/documents',
  '@/lib/queries/market-seller/listings',
  '@/lib/queries/market-seller/quotes',
  '@/lib/queries/market-seller/sellable',
  '@/lib/queries/market-seller/standing',
  '@/lib/queries/register/commitments',
  '@/lib/queries/register/computations',
  '@/lib/queries/register/governance',
  '@/lib/queries/register/sources',
  '@/lib/queries/register/terms-check',
]) {
  vi.doMock(m, () => ({}))
}

const { composeWork, waitingCount, goalsOf, holdersOf, NO_SETUP, SETUP_CAP } = await import('@/lib/queries/work')
const { isFreshSellable } = await import('@/lib/queries/inbox')
type WorkRow = import('@/lib/queries/work').WorkRow
type SetupFacts = import('@/lib/queries/work').SetupFacts
type InboxSources = import('@/lib/queries/inbox').InboxSources
type MatchRow = import('@/lib/queries/market-buyer/matches').MatchRow

const T0 = '2026-09-10T09:00:00.000Z'
const T1 = '2026-09-12T09:00:00.000Z'
const T2 = '2026-09-14T09:00:00.000Z'

const match = (over: Partial<MatchRow>): MatchRow => ({
  id: 'slice-1', side: 'buyer', instrument: 'azure_ptu', provider: 'azure_foundry', units: '100.000000', unit: 'PTU-month',
  state: 'matched', priceCurrency: 'USD', matchedAt: T0, consentedAt: null, executedAt: null, settledAt: null, printedAt: null,
  exitedAt: null, exitReason: null, fundingPending: false, confirmation: null, ...over,
})

/** A world in which something of every kind waits. */
const WORLD: InboxSources = {
  requestsToQuote: [{ rfqId: 'rfq-open', instrument: 'openai_gc', deadlineAt: T2 }],
  documents: [
    { documentId: 'doc-1', kind: 'seller_slice_schedule', rawKind: 'slice_schedule', title: null, sha256: 'a', uploadedAt: T0, envelopeId: 'env-1', envelopeState: 'sent', myRole: 'signer', iHaveSigned: false, countersignatureRef: null, acknowledgement: null },
  ],
  drafts: [{ listingId: 'draft-1', instrument: 'azure_ptu', label: 'Azure PTU pool', intakeAt: T0, step: 'declaration' }],
  amberHolds: [
    { listingId: 'amber-1', instrument: 'vertex_gsu', dueAt: T2, distressSigned: false },
    { listingId: 'amber-2', instrument: 'vertex_gsu', dueAt: T2, distressSigned: true },
  ],
  unverified: [{ commitmentId: 'c-1', label: 'Vertex GSU', updatedAt: T1 }],
  ingest: { sources: 3, stale: 1, revoked: 0, lastSuccessAt: T0, worstReconDeltaPct: null, blockedMonths: 0 },
  alerts: [
    { alertId: 'al-1', alertType: 'strand_risk_opened', commitmentId: 'c-1', commitmentLabel: 'Vertex GSU', severity: 'warning', firedAt: T1 },
    { alertId: 'al-2', alertType: 'strand_lock_imminent', commitmentId: 'c-9', commitmentLabel: 'Old credits', severity: 'critical', firedAt: T1 },
    { alertId: 'al-3', alertType: 'ingest_stale', commitmentId: null, commitmentLabel: null, severity: 'warning', firedAt: T0 },
    { alertId: 'al-4', alertType: 'strand_risk_opened', commitmentId: 'c-2', commitmentLabel: 'OpenAI credits', severity: 'warning', firedAt: T0 },
  ],
  matches: [
    match({ id: 'slice-funding', side: 'buyer', fundingPending: true }),
    match({ id: 'slice-confirm', side: 'buyer', confirmation: { state: 'pending', dueAt: T2 } }),
  ],
  eligibility: {
    kybTier: 'T0', kybTierOk: false, hasProviderAccount: false, paymentMethod: null, paymentMethodVerified: false,
    mirrorAckSigned: false, ndaAccepted: false, eligible: false, missingStep: 'kyb_tier',
  },
  quotesAwaiting: [{ rfqId: 'rfq-mine', instrument: 'openai_gc', quotes: 3, deadlineAt: T1 }],
  listingMoves: [],
  leaseReviews: [{ commitmentId: 'c-1', label: 'Vertex GSU' }],
  sellCandidates: [{ commitmentId: 'c-2', label: 'OpenAI credits', daysRemaining: 40 }],
  termsChecks: [],
  partial: false,
}

/** A team: Helen signs, Bo buys, Ruth owns; a T0 organisation asking for nothing yet. */
const TEAM: SetupFacts = {
  ...NO_SETUP,
  role: 'owner',
  org: 'Northwind',
  tierGranted: 'T0',
  kybLatest: null,
  profileDone: false,
  hasData: false,
  hasCommitments: false,
  payoutDone: false,
  signed: [],
  buyer: { providerAccount: false, paymentMethod: false, mirrorAck: false, nda: false },
  holders: { sign: ['Helen Vasquez'], buy: ['Bo Lindqvist'] },
  seats: [
    { name: 'Ruth Adeyemi', role: 'owner' },
    { name: 'Helen Vasquez', role: 'signing_officer' },
    { name: 'Bo Lindqvist', role: 'buyer_officer' },
    { name: 'Fin Park', role: 'finance' },
  ],
}

const mayFor = (role: Role) => (p: Permission) => PERMS[role].includes(p)
const ownerWith = (grants: readonly AuthorityGrant[]) => (p: Permission) => permits({ role: 'owner', orgType: 'customer', grants }, p)
const facts = (role: Role, over: Partial<SetupFacts> = {}): SetupFacts => ({ ...TEAM, role, ...over })

/** The verb acting on a row needs — the rule `composeWork` applied to make it mine. */
function verbOf(r: WorkRow): Permission | null {
  switch (r.kind) {
    case 'inbox':
      return r.item.permission
    case 'alerts':
      return 'register.alert.prefs'
    case 'lease_review':
      return 'register.lease.review'
    case 'sell':
      return 'listing.create'
    case 'terms_check':
      return 'register.commitment.write'
    case 'setup':
      return null
    case 'setup_more':
      return null
  }
}

const kinds = (rows: WorkRow[]) => rows.map((r) => (r.kind === 'inbox' ? r.item.kind : r.kind === 'setup' ? `setup:${r.setup}` : r.kind))

describe('every row of mine is the seat’s to act on, and THE count is those rows', () => {
  for (const role of CUSTOMER_ROLES) {
    it(`${role}: every mine row's verb is held; waitingCount counts the mine rows`, () => {
      const rows = composeWork(WORLD, facts(role), mayFor(role))
      for (const r of rows.filter((x) => x.mine)) {
        const v = verbOf(r)
        if (v) expect(PERMS[role], `${role} was shown ${r.key} needing ${v}`).toContain(v)
      }
      expect(waitingCount(rows)).toBe(rows.filter((r) => r.mine).length)
      expect(rows.some((r) => r.kind === 'inbox' && (r.item.kind as string) === 'eligibility')).toBe(false)
    })
  }

  it('an engineer and a viewer are shown nothing', () => {
    for (const role of ['engineer', 'viewer'] as const) expect(composeWork(WORLD, facts(role), mayFor(role))).toEqual([])
  })
})

describe('what waits on someone else', () => {
  it('a signed low-price statement is an others row: listed, not counted', () => {
    const rows = composeWork(WORLD, facts('signing_officer'), mayFor('signing_officer'))
    const signed = rows.find((r) => r.key === 'amber_hold:amber-2')!
    const unsigned = rows.find((r) => r.key === 'amber_hold:amber-1')!
    expect(signed.mine).toBe(false)
    expect(unsigned.mine).toBe(true)
  })

  it('a verification pending at the tier needed waits on compliance: no names, no button, not counted', () => {
    const rows = composeWork(NO_WORLD, facts('owner', { kybLatest: { tier: 'T2', status: 'pending' } }), mayFor('owner'))
    const v = rows.find((r) => r.kind === 'setup' && r.setup === 'verification')
    expect(v).toMatchObject({ mine: false, waitingOn: 'compliance', holders: [], href: null })
  })

  it('an others row names up to two people who can act', () => {
    // The signing officer is not the one to add a payout account: the owner is.
    const rows = composeWork(NO_WORLD, facts('signing_officer'), mayFor('signing_officer'))
    const payout = rows.find((r) => r.kind === 'setup' && r.setup === 'payout')
    expect(payout).toMatchObject({ mine: false, waitingOn: 'holder', holders: ['Ruth Adeyemi'] })
    expect(waitingCount(rows)).toBe(rows.filter((r) => r.mine).length)
  })

  it('mine rows come first, then those that wait on someone else', () => {
    const rows = composeWork(WORLD, facts('signing_officer'), mayFor('signing_officer'))
    const firstOther = rows.findIndex((r) => !r.mine && r.kind !== 'setup_more')
    expect(rows.slice(firstOther).every((r) => !r.mine)).toBe(true)
  })
})

/** Only setup facts: no inbox sources. */
const NO_WORLD: InboxSources = { ...WORLD, requestsToQuote: null, documents: null, drafts: null, amberHolds: null, unverified: null, ingest: null, alerts: null, matches: null, quotesAwaiting: null, leaseReviews: null, sellCandidates: null, termsChecks: null }

describe('one row per thing', () => {
  it('stale sources replace the data-sources alert group; a Sell row replaces its commitment’s group', () => {
    const rows = composeWork(WORLD, facts('owner'), ownerWith(['sign']))
    const groups = rows.flatMap((r) => (r.kind === 'alerts' ? [r.group.key] : []))
    expect(groups).not.toContain('subject:sources')
    expect(groups).not.toContain('c-2')
    expect(rows.some((r) => r.kind === 'sell' && r.commitmentId === 'c-2')).toBe(true)
    expect(rows.some((r) => r.kind === 'inbox' && r.item.kind === 'stale_sources')).toBe(true)
  })

  it('an amber hold hides its draft', () => {
    const w = { ...WORLD, drafts: [{ listingId: 'amber-1', instrument: 'vertex_gsu' as const, label: 'x', intakeAt: T0, step: 'screen' as const }] }
    const rows = composeWork(w, facts('signing_officer'), mayFor('signing_officer'))
    expect(rows.filter((r) => r.key === 'draft:amber-1')).toEqual([])
  })

  it('reads in the table’s order within mine: money first, urgent alerts before verification, setup last', () => {
    const rows = composeWork(WORLD, facts('owner', { profileDone: true, hasData: true }), ownerWith(['sign', 'buy'])).filter((r) => r.mine)
    const k = kinds(rows)
    const at = (x: string) => k.indexOf(x)
    expect(at('funding')).toBeLessThan(at('buyer_confirm'))
    expect(at('buyer_confirm')).toBeLessThan(at('quotes'))
    expect(at('quotes')).toBeLessThan(at('document'))
    expect(at('amber_hold')).toBeLessThan(at('verify'))
    const urgent = rows.findIndex((r) => r.kind === 'alerts' && r.group.urgent)
    const plain = rows.findIndex((r) => r.kind === 'alerts' && !r.group.urgent)
    expect(urgent).toBeLessThan(at('verify'))
    expect(at('sell')).toBeLessThan(plain)
    expect(plain).toBeLessThan(at('stale_sources'))
    const firstSetup = k.findIndex((x) => x.startsWith('setup'))
    expect(k.slice(firstSetup).every((x) => x.startsWith('setup'))).toBe(true)
  })

  it('a buyer confirmation is a buyer’s row, right after a failed collection', () => {
    const rows = composeWork(WORLD, facts('buyer_officer'), mayFor('buyer_officer'))
    const k = kinds(rows)
    expect(k.slice(0, 2)).toEqual(['funding', 'buyer_confirm'])
    expect(kinds(composeWork(WORLD, facts('signing_officer'), mayFor('signing_officer')))).not.toContain('buyer_confirm')
  })
})

describe('a commitment with its terms in and nothing on offer (walk loop 2, Z8)', () => {
  const fresh = { commitmentId: 'c-9', label: 'Azure PTU second order', daysRemaining: 200, fresh: true }

  it('is a Sell row the seat that sells owns, with no forecast needed', () => {
    const rows = composeWork({ ...WORLD, sellCandidates: [fresh] }, facts('owner'), ownerWith(['sign']))
    expect(rows.find((r) => r.kind === 'sell' && r.commitmentId === 'c-9')).toMatchObject({ mine: true, fresh: true })
  })

  it('stays off a seat that may not list', () => {
    const rows = composeWork({ ...WORLD, sellCandidates: [fresh] }, facts('finance'), mayFor('finance'))
    expect(rows.some((r) => r.kind === 'sell')).toBe(false)
  })

  it('is read only where the terms are in, nothing forbids it, nothing is on offer and no forecast says otherwise', () => {
    const base = { refusal: null, forecastQuality: null, strandedP50: null, hasLiveListing: false }
    expect(isFreshSellable(base)).toBe(true)
    expect(isFreshSellable({ ...base, forecastQuality: 'insufficient_history' })).toBe(true)
    // Terms still pending (or any other refusal): Home keeps "Finish the terms".
    expect(isFreshSellable({ ...base, refusal: { code: 'terms_not_entered' } })).toBe(false)
    expect(isFreshSellable({ ...base, hasLiveListing: true })).toBe(false)
    // A forecast has spoken: the prospect rule decides, not this one.
    expect(isFreshSellable({ ...base, forecastQuality: 'good', strandedP50: '0' })).toBe(false)
  })
})

describe('a basics-only commitment (walk loop 3)', () => {
  const terms = { commitmentId: 'c-7', label: 'Azure PTU basics', pending: ['committed_rate', 'model_locked'], updatedAt: '2026-10-09T10:00:00.000Z' }

  it('is one `terms` row that Sell can finish: "Put it on offer", not "Finish the terms"', () => {
    const rows = composeWork({ ...WORLD, termsPending: [terms], termsSellable: ['c-7'] }, facts('owner'), ownerWith(['sign']))
    const row = rows.find((r) => r.kind === 'inbox' && r.item.kind === 'terms')
    expect(row).toMatchObject({ kind: 'inbox', item: { commitmentId: 'c-7', sellable: true } })
  })

  it('is not said twice when a Sell row already stands for it', () => {
    const sell = { commitmentId: 'c-7', label: 'Azure PTU basics', daysRemaining: 200 }
    const rows = composeWork({ ...WORLD, termsPending: [terms], termsSellable: ['c-7'], sellCandidates: [sell] }, facts('owner'), ownerWith(['sign']))
    expect(rows.some((r) => r.kind === 'inbox' && r.item.kind === 'terms')).toBe(false)
    expect(rows.filter((r) => r.kind === 'sell' && r.commitmentId === 'c-7')).toHaveLength(1)
  })

  it('keeps "Finish the terms" where Sell cannot finish them', () => {
    const rows = composeWork({ ...WORLD, termsPending: [terms], termsSellable: [] }, facts('owner'), ownerWith(['sign']))
    const row = rows.find((r) => r.kind === 'inbox' && r.item.kind === 'terms')
    expect(row).toBeDefined()
    expect(row).not.toMatchObject({ item: { sellable: true } })
  })
})

describe('terms checks (D8, J34)', () => {
  const w = (state: 'ask' | 'waiting' | 'returned') => ({ ...WORLD, termsChecks: [{ commitmentId: 'c-2', label: 'OpenAI credits', state, reason: state === 'returned' ? ('rate_mismatch' as const) : null }] })

  it('an ask row is the commitment keeper’s, counted, and takes the Sell row’s place', () => {
    const rows = composeWork(w('ask'), facts('owner'), ownerWith(['sign']))
    expect(rows.find((r) => r.kind === 'terms_check')).toMatchObject({ mine: true, state: 'ask' })
    expect(rows.some((r) => r.kind === 'sell' && r.commitmentId === 'c-2')).toBe(false)
  })

  it('a returned row is mine with its reason; a waiting row is not counted', () => {
    expect(composeWork(w('returned'), facts('owner'), ownerWith(['sign'])).find((r) => r.kind === 'terms_check')).toMatchObject({ mine: true, reason: 'rate_mismatch' })
    const waiting = composeWork(w('waiting'), facts('owner'), ownerWith(['sign']))
    expect(waiting.find((r) => r.kind === 'terms_check')).toMatchObject({ mine: false })
  })

  it('no terms-check row for a seat that keeps no commitments and sells nothing', () => {
    expect(composeWork(w('ask'), facts('finance'), mayFor('finance')).some((r) => r.kind === 'terms_check')).toBe(false)
  })
})

describe('setup rows', () => {
  const setupOf = (rows: WorkRow[]) => rows.flatMap((r) => (r.kind === 'setup' ? [r] : []))

  it('visibility per role: the owner acts on the organisation’s rows; the buyer officer sees the buy-side ones', () => {
    const owner = setupOf(composeWork(NO_WORLD, facts('owner'), mayFor('owner')))
    expect(owner.filter((r) => r.mine).map((r) => r.setup)).toEqual(['company', 'verification', 'data'])
    const buyer = setupOf(composeWork(NO_WORLD, facts('buyer_officer'), mayFor('buyer_officer')))
    expect(buyer.filter((r) => r.mine).map((r) => r.setup)).toEqual(['payment_method', 'mirror_ack', 'nda'])
    expect(setupOf(composeWork(NO_WORLD, facts('finance'), mayFor('finance')))).toEqual([])
  })

  it('at most three of mine, then "Then … more steps." — never counted', () => {
    const rows = composeWork(NO_WORLD, facts('owner'), mayFor('owner'))
    expect(setupOf(rows).filter((r) => r.mine)).toHaveLength(SETUP_CAP)
    const more = rows.find((r) => r.kind === 'setup_more')
    expect(more).toMatchObject({ mine: false })
    expect(more && more.kind === 'setup_more' ? more.count : 0).toBeGreaterThan(0)
    expect(waitingCount(rows)).toBe(SETUP_CAP)
  })

  it('the people row: only when the organisation trades and nobody can sell or buy', () => {
    const nobody = facts('owner', { holders: { sign: [], buy: [] }, kybLatest: { tier: 'T1', status: 'cleared' }, tierGranted: 'T1' })
    expect(setupOf(composeWork(NO_WORLD, nobody, mayFor('owner'))).map((r) => r.setup)).toContain('people')
    expect(setupOf(composeWork(NO_WORLD, facts('owner'), mayFor('owner'))).map((r) => r.setup)).not.toContain('people')
    expect(setupOf(composeWork(NO_WORLD, facts('owner', { holders: { sign: [], buy: [] } }), mayFor('owner'))).map((r) => r.setup)).not.toContain('people')
  })

  it('a one-person company: goals from the tier, "either" before any tier, no buy-side rows, the one-person wording', () => {
    const solo = facts('owner', { solo: true, experience: 'solo', oneHolder: true, seats: [{ name: 'Ayşe Demir', role: 'owner' }], holders: { sign: ['Ayşe Demir'], buy: ['Ayşe Demir'] }, org: 'Demir Yazılım' })
    expect(goalsOf(solo)).toMatchObject({ sells: false, buys: false, need: 'T1', wording: 'either' })
    const rows = composeWork(NO_WORLD, solo, ownerWith(['sign', 'buy']))
    const setup = setupOf(rows)
    expect(setup.map((r) => r.setup)).not.toEqual(expect.arrayContaining(['provider_account']))
    for (const k of ['provider_account', 'payment_method', 'mirror_ack', 'nda', 'people', 'payout', 'finality'] as const) expect(setup.map((r) => r.setup)).not.toContain(k)
    expect(setup.find((r) => r.setup === 'verification')).toMatchObject({ variant: 'either', audience: 'solo' })
    expect(rows.find((r) => r.kind === 'setup_more')).toMatchObject({ count: 1 })
    // Sell verification asked for: payout and finality join; still no buy-side step on Home.
    const selling = { ...solo, kybLatest: { tier: 'T2' as const, status: 'pending' as const } }
    expect(goalsOf(selling)).toMatchObject({ sells: true, buys: true, need: 'T2', wording: 'sell' })
    const s2 = setupOf(composeWork(NO_WORLD, { ...selling, profileDone: true, hasData: true }, ownerWith(['sign', 'buy']))).map((r) => r.setup)
    expect(s2).toEqual(expect.arrayContaining(['verification', 'payout', 'finality']))
    for (const k of ['provider_account', 'payment_method', 'mirror_ack', 'nda'] as const) expect(s2).not.toContain(k)
  })

  it('a lone self-granted owner in a team is a one-holder tenant too (J39)', () => {
    const lone = facts('owner', { oneHolder: true, holders: { sign: ['Ruth Adeyemi'], buy: ['Ruth Adeyemi'] }, kybLatest: { tier: 'T1', status: 'cleared' }, tierGranted: 'T1' })
    const setup = setupOf(composeWork(NO_WORLD, lone, ownerWith(['sign', 'buy']))).map((r) => r.setup)
    for (const k of ['provider_account', 'payment_method', 'mirror_ack', 'nda'] as const) expect(setup).not.toContain(k)
  })

  it('a personal account while its texts are pending: T1 only, the charts sentence, no agreements, no payout', () => {
    const personal = facts('owner', { personal: true, solo: true, experience: 'personal', oneHolder: true, textsPending: true, seats: [{ name: 'Deniz Kaya', role: 'owner' }], holders: { sign: ['Deniz Kaya'], buy: ['Deniz Kaya'] } })
    expect(goalsOf(personal)).toMatchObject({ need: 'T1', wording: 'charts', sells: false, buys: false })
    const setup = setupOf(composeWork(NO_WORLD, personal, ownerWith(['sign', 'buy'])))
    expect(setup.map((r) => r.setup)).toEqual(['company', 'verification', 'data'])
    expect(setup.every((r) => r.audience === 'personal')).toBe(true)
    expect(setup.find((r) => r.setup === 'verification')).toMatchObject({ variant: 'charts' })
    // No commitment yet: the data row is "Add a commitment" (Round 3 Stage 2).
    expect(setup.find((r) => r.setup === 'data')).toMatchObject({ variant: 'commitment', href: routes.register.commitmentNew })
  })

  /* ROUND 3 STAGE 2 (plan Part 2): Personal and Just me have no Commitments entry, so Home carries
     "Add a commitment" while they have none — a billing source connected or not. A team keeps the
     connect wording, and a one-person account with a commitment gets no row. */
  describe('"Add a commitment" — Personal and Just me with no commitment', () => {
    const done = { profileDone: true, kybLatest: { tier: 'T1' as const, status: 'cleared' as const }, tierGranted: 'T1' as const }
    const one = (experience: 'personal' | 'solo', over: Partial<SetupFacts> = {}) =>
      facts('owner', { ...done, experience, personal: experience === 'personal', solo: true, oneHolder: true, seats: [{ name: 'Deniz Kaya', role: 'owner' }], holders: { sign: ['Deniz Kaya'], buy: ['Deniz Kaya'] }, ...over })
    const dataRow = (s: SetupFacts) => setupOf(composeWork(NO_WORLD, s, ownerWith(['sign', 'buy']))).find((r) => r.setup === 'data')

    it.each(['personal', 'solo'] as const)('%s: the row, mine, to the new-commitment page — with or without a source', (e) => {
      for (const hasData of [false, true]) {
        expect(dataRow(one(e, { hasData, hasCommitments: false })), `${e} ${hasData}`).toMatchObject({ mine: true, variant: 'commitment', href: routes.register.commitmentNew })
      }
    })

    it('a one-person account with a commitment: no row', () => {
      expect(dataRow(one('solo', { hasData: true, hasCommitments: true }))).toBeUndefined()
      expect(dataRow(one('personal', { hasData: true, hasCommitments: true }))).toBeUndefined()
    })

    it('a team or departments keeps the connect wording, and nothing when a source is connected', () => {
      const team = facts('owner', { ...done, hasData: false, hasCommitments: false })
      expect(dataRow(team)).toMatchObject({ variant: 'connect' })
      expect(dataRow({ ...team, hasData: true })).toBeUndefined()
      expect(dataRow({ ...team, experience: 'departments', hasData: true })).toBeUndefined()
    })

    it('a seat that may not write a commitment gets no Add row', () => {
      const s = one('solo', { role: 'viewer', hasData: true, hasCommitments: false })
      expect(setupOf(composeWork(NO_WORLD, s, mayFor('viewer'))).find((r) => r.setup === 'data')).toBeUndefined()
    })
  })
})

describe('the accounting review (J35)', () => {
  it('is a finance seat’s row; an owner — even one who may review — gets none', () => {
    expect(composeWork(WORLD, facts('finance'), mayFor('finance')).find((r) => r.kind === 'lease_review')).toMatchObject({ mine: true, count: 1 })
    expect(composeWork(WORLD, facts('owner'), mayFor('owner')).some((r) => r.kind === 'lease_review')).toBe(false)
  })
})

describe('holdersOf — who can act on a verb, names only', () => {
  it('role holders and grant holders, once each', () => {
    expect(holdersOf('settings.payout.write', TEAM)).toEqual(['Ruth Adeyemi'])
    expect(holdersOf('listing.create', TEAM)).toEqual(['Helen Vasquez'])
    expect(holdersOf('listing.create', { ...TEAM, holders: { sign: ['Helen Vasquez', 'Ruth Adeyemi'], buy: [] } })).toEqual(['Helen Vasquez', 'Ruth Adeyemi'])
  })
})
