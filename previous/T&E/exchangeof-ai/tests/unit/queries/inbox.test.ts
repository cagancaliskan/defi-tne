/* lib/queries/inbox.ts — what the bell may say to each seat (plan v4.1 §1.4, 22 Sep 2026).

   ONE FIXTURE, ONE ITEM OF EVERY KIND, EVERY CUSTOMER ROLE. The composer is pure, so the
   whole permission question is answerable without a database: feed it a world in which every
   kind of thing is waiting, and ask each of the eight customer roles what it would be shown.

     · every emitted item's permission is a verb that role holds (PERMS, lib/auth/roles.ts —
       the static matrix, the same one `can()` reads);
     · buyer_officer is never shown quote.submit, signature.sign or
       register.commitment.verify work — those are the seller's and the second verifier's;
     · signing_officer is never shown rfq.create, quote.accept or payment_method.write work —
       those are the buyer's;
     · a seat with no buying verb is shown no buyer-eligibility gap, even one whose verb it
       holds (an owner can sign acknowledgements, but a buyer's mirror acknowledgement is not
       the owner's item).

   Then the pieces around it: the documents filter matches the blotter's count; an amber-held
   draft is said once; "what changed" honours the cursor, collapses repeats and reads newest
   first; the `te-seen` cookie is parsed strictly.

   The source modules are replaced so the file loads with no connection string; only the pure
   exports are exercised. */
import { describe, expect, it, vi } from 'vitest'

import { CUSTOMER_ROLES, PERMS, permits, type AuthorityGrant, type Permission, type Role } from '@/lib/auth/roles'

for (const m of [
  '@/lib/db/withSession',
  '@/lib/log',
  '@/lib/queries/market-buyer/eligibility',
  '@/lib/queries/market-buyer/matches',
  '@/lib/queries/market-buyer/sql',
  '@/lib/queries/market-seller/documents',
  '@/lib/queries/market-seller/listings',
  '@/lib/queries/market-seller/quotes',
  '@/lib/queries/register/commitments',
  '@/lib/queries/register/computations',
  '@/lib/queries/register/governance',
  '@/lib/queries/register/sources',
  '@/lib/queries/market-seller/sellable',
  '@/lib/queries/market-seller/standing',
  '@/lib/queries/register/terms-check',
]) {
  vi.doMock(m, () => ({}))
}

const { composeChanges, composeInbox, readSeen, INBOX_ORDER, NO_SOURCES } = await import('@/lib/queries/inbox')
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

/** A world in which something of every kind is waiting. */
const EVERYTHING: InboxSources = {
  requestsToQuote: [{ rfqId: 'rfq-open', instrument: 'openai_gc', deadlineAt: T2 }],
  documents: [
    { documentId: 'doc-1', kind: 'seller_slice_schedule', rawKind: 'slice_schedule', title: null, sha256: 'a', uploadedAt: T0, envelopeId: 'env-1', envelopeState: 'sent', myRole: 'signer', iHaveSigned: false, countersignatureRef: null, acknowledgement: null },
  ],
  drafts: [{ listingId: 'draft-1', instrument: 'azure_ptu', label: 'Azure PTU pool', intakeAt: T0, step: 'declaration' }],
  amberHolds: [{ listingId: 'amber-1', instrument: 'vertex_gsu', dueAt: T2, distressSigned: false }],
  unverified: [{ commitmentId: 'c-1', label: 'Vertex GSU', updatedAt: T1 }],
  ingest: { sources: 3, stale: 1, revoked: 0, lastSuccessAt: T0, worstReconDeltaPct: null, blockedMonths: 0 },
  alerts: [{ alertId: 'al-1', alertType: 'strand_risk_opened', commitmentId: 'c-1', commitmentLabel: 'Vertex GSU', severity: 'warning', firedAt: T1 }],
  matches: [
    match({ id: 'slice-funding', side: 'buyer', fundingPending: true }),
    match({ id: 'slice-sold', side: 'seller', state: 'consented', consentedAt: T1 }),
    // D4 (W2 C0): a Mode 1 match waiting for the buyer's confirmation.
    match({ id: 'slice-confirm', side: 'buyer', confirmation: { state: 'pending', dueAt: T2 } }),
  ],
  eligibility: {
    kybTier: 'T0', kybTierOk: false, hasProviderAccount: false, paymentMethod: null, paymentMethodVerified: false,
    mirrorAckSigned: false, ndaAccepted: false, eligible: false, missingStep: 'kyb_tier',
  },
  quotesAwaiting: [{ rfqId: 'rfq-mine', instrument: 'openai_gc', quotes: 3, deadlineAt: T1 }],
  listingMoves: [],
  // W2 Home sources: composeInbox reads none of them (composeWork does, tests/unit/queries/work.test.ts).
  leaseReviews: [{ commitmentId: 'c-1', label: 'Vertex GSU' }],
  sellCandidates: [{ commitmentId: 'c-2', label: 'OpenAI credits', daysRemaining: 40 }],
  termsChecks: [],
  // B1-S N-5: a commitment whose terms are not all entered yet — the keeper's `terms` row (a sell
  // term among them); c-4 lacks only optional details, which no row asks for (plan 3a).
  termsPending: [
    { commitmentId: 'c-3', label: 'Azure PTU', pending: ['rollover', 'model_locked', 'region'], updatedAt: T1 },
    { commitmentId: 'c-4', label: 'OpenAI GC', pending: ['rollover', 'region'], updatedAt: T1 },
  ],
  // Round 3 · Stage 6 (0915): the reader's own follows, told about and not yet seen — one offered
  // (a buyer's), one asked for (a seller's).
  capacity: [
    { wantId: 'want-buy', instrument: 'azure_ptu', side: 'buy', notifiedAt: T2 },
    { wantId: 'want-sell', instrument: 'openai_gc', side: 'sell', notifiedAt: T1 },
  ],
  partial: false,
}

const mayFor = (role: Role) => (p: Permission) => PERMS[role].includes(p)
/** A customer owner holding W2 grants (ADR-0003 #9), asked through `permits` as `can()` does. */
const ownerWith = (grants: readonly AuthorityGrant[]) => (p: Permission) => permits({ role: 'owner', orgType: 'customer', grants }, p)

describe('composeInbox — every item a seat is shown carries a verb it holds', () => {
  it('the fixture really does hold every kind (the derivation is not vacuous)', () => {
    const all = composeInbox(EVERYTHING, () => true)
    expect(new Set(all.map((i) => i.kind))).toEqual(new Set(INBOX_ORDER))
  })

  for (const role of CUSTOMER_ROLES) {
    it(`${role}: every emitted item's permission is held`, () => {
      const items = composeInbox(EVERYTHING, mayFor(role))
      for (const i of items) expect(PERMS[role], `${role} was shown ${i.kind} needing ${i.permission}`).toContain(i.permission)
    })
  }

  it('buyer_officer: no quote.submit, signature.sign or register.commitment.verify work', () => {
    const perms = composeInbox(EVERYTHING, mayFor('buyer_officer')).map((i) => i.permission)
    for (const p of ['quote.submit', 'signature.sign', 'register.commitment.verify'] as const) expect(perms).not.toContain(p)
  })

  it('buyer_officer: is shown the buyer’s own work — the funding retry, the revealed quotes, its fixable gaps', () => {
    const items = composeInbox(EVERYTHING, mayFor('buyer_officer'))
    const kinds = items.map((i) => i.kind)
    expect(kinds).toContain('funding')
    expect(kinds).toContain('quotes')
    const gaps = items.flatMap((i) => (i.kind === 'eligibility' ? [i.gap] : []))
    // KYB tier and the provider account are someone else's to clear (settings.org.write,
    // register.source.connect) — not this seat's item.
    expect(gaps.sort()).toEqual(['mirror_ack', 'nda', 'payment_method'])
  })

  it('signing_officer: no rfq.create, quote.accept or payment_method.write work', () => {
    const perms = composeInbox(EVERYTHING, mayFor('signing_officer')).map((i) => i.permission)
    for (const p of ['rfq.create', 'quote.accept', 'payment_method.write'] as const) expect(perms).not.toContain(p)
  })

  it('signing_officer: is shown the seller’s work — the request to quote, the document, the hold, the draft, the verification', () => {
    const kinds = composeInbox(EVERYTHING, mayFor('signing_officer')).map((i) => i.kind)
    for (const k of ['quote_request', 'document', 'amber_hold', 'draft', 'verify'] as const) expect(kinds).toContain(k)
    expect(kinds).not.toContain('eligibility')
    expect(kinds).not.toContain('funding')
  })

  it('a seat with no buying verb is shown no eligibility gap, even one whose verb it holds', () => {
    // owner holds acknowledgement.sign and settings.org.write, but holds no buying verb.
    const items = composeInbox(EVERYTHING, mayFor('owner'))
    expect(items.some((i) => i.kind === 'eligibility')).toBe(false)
  })

  it('finance, engineer and viewer are shown nothing from this fixture', () => {
    for (const role of ['finance', 'engineer', 'viewer'] as const) expect(composeInbox(EVERYTHING, mayFor(role))).toEqual([])
  })

  it('reads money and deadlines first, housekeeping last', () => {
    const kinds = composeInbox(EVERYTHING, () => true).map((i) => i.kind)
    const firsts = [...new Set(kinds)]
    expect(firsts).toEqual(INBOX_ORDER.filter((k) => firsts.includes(k)))
  })
})

describe('B1-S N-5: terms not entered yet (plan F5; 0206)', () => {
  it('the keeper is shown one `terms` row per commitment a sell term is missing from, from the first sell term, and nobody else is', () => {
    for (const role of ['owner', 'admin', 'finops'] as const) {
      expect(composeInbox(EVERYTHING, mayFor(role)).filter((i) => i.kind === 'terms'), role).toEqual([
        { kind: 'terms', key: 'terms:c-3', permission: 'register.commitment.write', at: T1, commitmentId: 'c-3', label: 'Azure PTU', pending: 1, first: 'model_locked' },
      ])
    }
    for (const role of ['finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer'] as const) {
      expect(composeInbox(EVERYTHING, mayFor(role)).some((i) => i.kind === 'terms'), role).toBe(false)
    }
  })

  it('a row the Sell screen can finish is marked `sellable` (walk loop 3); the others are not', () => {
    const rows = composeInbox({ ...EVERYTHING, termsSellable: ['c-3'] }, mayFor('owner')).filter((i) => i.kind === 'terms')
    expect(rows).toEqual([
      { kind: 'terms', key: 'terms:c-3', permission: 'register.commitment.write', at: T1, commitmentId: 'c-3', label: 'Azure PTU', pending: 1, first: 'model_locked', sellable: true },
    ])
    expect(composeInbox({ ...EVERYTHING, termsSellable: ['c-other'] }, mayFor('owner')).filter((i) => i.kind === 'terms')[0]).not.toHaveProperty('sellable')
  })

  it('at most ten, however many are pending', () => {
    const many = Array.from({ length: 14 }, (_, n) => ({ commitmentId: `c-${n}`, label: `C ${n}`, pending: ['committed_rate', 'region'], updatedAt: T1 }))
    expect(composeInbox({ ...EVERYTHING, termsPending: many }, () => true).filter((i) => i.kind === 'terms')).toHaveLength(10)
  })

  it('read after the verification, before the drafts', () => {
    expect(INBOX_ORDER.indexOf('terms')).toBe(INBOX_ORDER.indexOf('verify') + 1)
  })

  it('NO_SOURCES leaves it unread', () => {
    expect(NO_SOURCES.termsPending).toBeNull()
    expect(NO_SOURCES.termsSellable).toBeNull()
  })
})

describe('Round 3 · Stage 6: capacities I want (0915)', () => {
  it('an offered follow is the buyer’s row; an asked-for follow is the seller’s', () => {
    const capacity = (role: Role) => composeInbox(EVERYTHING, mayFor(role)).filter((i) => i.kind === 'capacity')
    expect(capacity('buyer_officer')).toEqual([
      { kind: 'capacity', key: 'capacity:want-buy', permission: 'quote.accept', at: T2, wantId: 'want-buy', instrument: 'azure_ptu', side: 'buy' },
    ])
    expect(capacity('signing_officer')).toEqual([
      { kind: 'capacity', key: 'capacity:want-sell', permission: 'listing.create', at: T1, wantId: 'want-sell', instrument: 'openai_gc', side: 'sell' },
    ])
    expect(capacity('trader').map((i) => i.key).sort()).toEqual(['capacity:want-buy', 'capacity:want-sell'])
    for (const role of ['owner', 'admin', 'finops', 'finance', 'engineer', 'viewer'] as const) expect(capacity(role), role).toEqual([])
  })

  it('an owner with the buy grant hears about offers', () => {
    const kinds = composeInbox(EVERYTHING, ownerWith(['buy'])).filter((i) => i.kind === 'capacity').map((i) => i.key)
    expect(kinds).toEqual(['capacity:want-buy'])
  })

  it('read after the drafts, before the housekeeping', () => {
    expect(INBOX_ORDER.indexOf('capacity')).toBe(INBOX_ORDER.indexOf('draft') + 1)
  })

  it('NO_SOURCES leaves it unread; a fixture without it reads as none', () => {
    expect(NO_SOURCES.capacity).toBeNull()
    const { capacity: _c, ...older } = EVERYTHING
    void _c
    expect(composeInbox(older as InboxSources, () => true).some((i) => i.kind === 'capacity')).toBe(false)
  })
})

describe('W2: the new sources and the grant-aware seat', () => {
  it('NO_SOURCES carries the three Home sources, all unread', () => {
    expect(NO_SOURCES).toMatchObject({ leaseReviews: null, sellCandidates: null, termsChecks: null, partial: false })
  })

  it('an open alert carries its severity (Home groups urgent ones first)', () => {
    expect(EVERYTHING.alerts![0]).toHaveProperty('severity')
  })

  it('an owner with the sign grant is shown the signer’s work; an owner without grants is not', () => {
    const kinds = (may: (p: Permission) => boolean) => composeInbox(EVERYTHING, may).map((i) => i.kind)
    const signing = kinds(ownerWith(['sign']))
    for (const k of ['verify', 'document', 'quote_request', 'draft', 'amber_hold'] as const) expect(signing).toContain(k)
    const plain = kinds(ownerWith([]))
    for (const k of ['verify', 'document', 'quote_request', 'draft', 'amber_hold', 'funding', 'quotes'] as const) expect(plain).not.toContain(k)
  })

  it('an owner with the buy grant is shown the buyer’s work', () => {
    const kinds = composeInbox(EVERYTHING, ownerWith(['buy'])).map((i) => i.kind)
    for (const k of ['funding', 'quotes', 'buyer_confirm', 'eligibility'] as const) expect(kinds).toContain(k)
  })
})

describe('composeInbox — the pieces', () => {
  const docs = (d: Partial<NonNullable<InboxSources['documents']>[number]>) =>
    composeInbox({ ...EVERYTHING, documents: [{ ...EVERYTHING.documents![0], ...d }] }, mayFor('signing_officer')).filter((i) => i.kind === 'document')

  it('a document waits only for a party who has not signed and nobody declined — the blotter’s own test', () => {
    expect(docs({})).toHaveLength(1)
    expect(docs({ iHaveSigned: true })).toHaveLength(0)
    expect(docs({ envelopeState: 'declined' })).toHaveLength(0)
    expect(docs({ myRole: null })).toHaveLength(0)
  })

  it('an amber-held draft is said once, as the hold', () => {
    const items = composeInbox(
      { ...EVERYTHING, drafts: [{ listingId: 'amber-1', instrument: 'vertex_gsu', label: 'x', intakeAt: T0, step: 'screen' }] },
      mayFor('signing_officer'),
    )
    expect(items.filter((i) => 'listingId' in i && i.listingId === 'amber-1').map((i) => i.kind)).toEqual(['amber_hold'])
  })

  it('a funding retry is the BUYER’s, on a live slice only', () => {
    const one = (m: Partial<MatchRow>) => composeInbox({ ...EVERYTHING, matches: [match({ fundingPending: true, ...m })] }, mayFor('buyer_officer')).filter((i) => i.kind === 'funding')
    expect(one({})).toHaveLength(1)
    expect(one({ side: 'seller' })).toHaveLength(0)
    expect(one({ exitedAt: T2 })).toHaveLength(0)
    // Round 4 · Part 3 (lane L3b): a collection waiting for the payer's own step at the processor carries the fact; a
    // source written before it (no `requiresAction`) reads as a plain retry.
    expect(one({})[0]).toMatchObject({ requiresAction: false })
    expect(one({ requiresAction: true })[0]).toMatchObject({ kind: 'funding', requiresAction: true })
  })

  /* D4 (W2 C0; emitted once W2-L8 fills `MatchRow.confirmation`): the buyer confirms a Mode 1
     match's price and units — a person who can BUY for it (quote.accept), on the buyer's side of a
     live match still waiting; second in the list, right after a failed collection. */
  it('a buyer confirmation is the BUYER’s, on a live matched slice whose confirmation is pending', () => {
    const one = (m: Partial<MatchRow>, role: Role = 'buyer_officer') =>
      composeInbox({ ...EVERYTHING, matches: [match({ confirmation: { state: 'pending', dueAt: T2 }, ...m })] }, mayFor(role)).filter((i) => i.kind === 'buyer_confirm')
    expect(one({})).toEqual([{ kind: 'buyer_confirm', key: 'buyer_confirm:slice-1', permission: 'quote.accept', at: T2, sliceId: 'slice-1', instrument: 'azure_ptu', dueAt: T2 }])
    expect(one({ side: 'seller' })).toHaveLength(0)
    expect(one({ exitedAt: T2 })).toHaveLength(0)
    expect(one({ state: 'consent_requested' })).toHaveLength(0)
    for (const state of ['confirmed', 'declined', 'lapsed', 'void'] as const) expect(one({ confirmation: { state, dueAt: T2 } }), state).toHaveLength(0)
    expect(one({ confirmation: null })).toHaveLength(0)
    // A seat that cannot buy is not asked: the signer, the owner without the buy grant.
    expect(one({}, 'signing_officer')).toHaveLength(0)
    expect(one({}, 'owner')).toHaveLength(0)
  })

  it('a buyer confirmation reads right after a failed collection', () => {
    expect(INBOX_ORDER.slice(0, 2)).toEqual(['funding', 'buyer_confirm'])
  })

  it('quiet sources say nothing, and a null source is not an error', () => {
    const empty = { ...EVERYTHING, requestsToQuote: null, documents: null, drafts: null, amberHolds: null, unverified: null, ingest: null, alerts: null, matches: null, eligibility: null, quotesAwaiting: null, listingMoves: null, termsPending: null, capacity: null }
    expect(composeInbox(empty, () => true)).toEqual([])
    expect(composeInbox({ ...empty, ingest: { ...EVERYTHING.ingest!, stale: 0, blockedMonths: 0 } }, () => true)).toEqual([])
  })
})

describe('composeChanges — what moved since the reader last looked', () => {
  const sources = {
    matches: [
      match({ id: 's-old', matchedAt: T0 }),
      match({ id: 's-new', matchedAt: T0, consentedAt: T1, executedAt: T2, state: 'executed' }),
    ],
    listingMoves: [
      { listingId: 'l-1', state: 'attested', at: T1 },
      { listingId: 'l-1', state: 'listed', at: T2 },
      { listingId: 'l-2', state: 'withdrawn', at: T0 },
    ],
  }

  it('since the first visit: everything, one row per transfer, newest first', () => {
    const out = composeChanges(sources, null)
    expect(out.map((c) => c.key)).toEqual(['slice:s-new', 'listing:l-1', 'slice:s-old', 'listing:l-2'])
  })

  it('after the cursor: only what moved after it, repeats collapsed into one row with their count', () => {
    const out = composeChanges(sources, T0)
    expect(out.map((c) => c.key)).toEqual(['slice:s-new', 'listing:l-1'])
    const slice = out.find((c) => c.id === 's-new')!
    expect(slice).toMatchObject({ state: 'executed', at: T2, moves: 2 })
    const listing = out.find((c) => c.id === 'l-1')!
    expect(listing).toMatchObject({ state: 'listed', at: T2, moves: 2 })
  })

  it('an exit is a change a party must hear about', () => {
    const out = composeChanges({ matches: [match({ id: 's-x', matchedAt: T0, exitedAt: T2, state: 'refused' })], listingMoves: null }, T1)
    expect(out).toMatchObject([{ id: 's-x', state: 'refused', moves: 1 }])
  })

  it('is capped', () => {
    const many = Array.from({ length: 30 }, (_, i) => match({ id: `s-${i}`, matchedAt: T2 }))
    expect(composeChanges({ matches: many, listingMoves: null }, null)).toHaveLength(12)
  })
})

describe('readSeen — the te-seen cookie is input, parsed strictly', () => {
  it('accepts an ISO-8601 Z instant', () => {
    expect(readSeen('2026-09-14T09:00:00.000Z')).toBe('2026-09-14T09:00:00.000Z')
    expect(readSeen('2026-09-14T09:00:00Z')).toBe('2026-09-14T09:00:00Z')
  })
  it('refuses everything else', () => {
    for (const v of [undefined, null, '', 'garbage', '2026-09-14', '2026-09-14T09:00:00+03:00', '2026-09-14 09:00:00Z', 'x'.repeat(4096), '2026-09-14T09:00:00.000Z; path=/']) {
      expect(readSeen(v as string | undefined)).toBeNull()
    }
  })
})
