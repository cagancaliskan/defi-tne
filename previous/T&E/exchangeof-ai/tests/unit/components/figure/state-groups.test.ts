/* State → group, pinned exhaustively (founder, 23 Sep 2026, option a; ADR-0010 §7).

   "Colour the state chips by group: in progress · needs you · done · refused." The helpers in
   components/figure/state-groups.ts answer a state's OWN group from the code alone. This file
   restates the families rule's code → group table (the chip spec §2.1) independently of the
   helpers and holds them to it, code by code:

     · EXHAUSTIVE. Every value of every closed enum a helper covers (domain/enums.ts) has a row
       here, and the rows are exactly the enum — a value added to the enum without a decided
       group fails the key check below (and `satisfies Record<…>` fails tsc first). The
       text-typed states (a consent request, a recon run, a lead, an envelope, an ingest run, a
       mock invoice, an appeal) are tied to the union their source declares where one exists.
     · NEVER 'action'. "Needs you" depends on who is looking, so only a call site holding an
       existing predicate (yourMove, awaiting + maySign, a page's may*() flag) may pass it. No
       helper returns it for any input — every enum value, every text state, unknowns, null.
     · UNKNOWN IS NEUTRAL. A code the table does not know is the stock grey chip: colour is
       never guessed. That includes a key only the prototype chain holds ('constructor',
       '__proto__', 'toString', 'hasOwnProperty') — a lookup that read the chain would hand a
       chip a function or an object for a tone. dealTone alone defaults to progress: it reads
       an ordered stage. */
import { describe, expect, it } from 'vitest'

import type { Invoicing } from '@/adapters/types'
import type { ChipTone } from '@/components/figure'
import * as G from '@/components/figure/state-groups'
import {
  DEAL_STAGE,
  JOB_STATUS,
  KYB_STATUS,
  LISTING_STATE,
  QUOTE_STATE,
  RFQ_STATE,
  SCREEN_BAND,
  SCREEN_RESULT,
  SERIES_STATE,
  SETTLEMENT_STATE,
  SLICE_STATE,
  USER_STATUS,
  VERIFICATION_STATE,
  type DealStage,
  type JobStatus,
  type KybStatus,
  type ListingState,
  type QuoteState,
  type RfqState,
  type ScreenBand,
  type ScreenResult,
  type SeriesState,
  type SettlementState,
  type SliceState,
  type UserStatus,
  type VerificationState,
} from '@/domain/enums'
import type { AppealRow } from '@/lib/queries/compliance/appeals'
import type { InboxRow } from '@/lib/queries/market-seller/documents'

/* ── the table (spec §2.1), written out rather than derived from the helpers ─────────── */

const LISTING = {
  intake: 'progress',
  attested: 'progress',
  kyb_cleared: 'progress',
  consent_precheck: 'progress',
  listed: 'progress', // open per OPEN_LISTING_STATES — the offer is live, the counterparty moves
  rejected: 'refused',
  withdrawn: 'neutral',
  expired: 'neutral',
} as const satisfies Record<ListingState, ChipTone>

const SLICE = {
  matched: 'progress',
  consent_requested: 'progress',
  consented: 'progress', // a SLICE that is consented is still open (DONE_SLICE_STATES is settled + printed)
  executed: 'progress',
  settled: 'done',
  printed: 'done',
  refused: 'refused',
  failed_execution: 'refused',
  withdrawn: 'neutral',
  expired: 'neutral',
  refunded: 'neutral',
} as const satisfies Record<SliceState, ChipTone>

const RFQ = { open: 'progress', closed: 'done', cancelled: 'neutral' } as const satisfies Record<RfqState, ChipTone>

const QUOTE = {
  sealed: 'progress',
  revealed: 'progress',
  accepted: 'done',
  declined: 'neutral', // losing an auction is not a refusal
  expired: 'neutral',
} as const satisfies Record<QuoteState, ChipTone>

const SETTLEMENT = { collected: 'progress', held: 'progress', paid_out: 'done', refunded: 'neutral' } as const satisfies Record<SettlementState, ChipTone>
const BAND = { amber: 'progress', green: 'done', red: 'refused' } as const satisfies Record<ScreenBand, ChipTone>
const SERIES = { draft: 'progress', published: 'done', suspended: 'refused', delisted: 'neutral' } as const satisfies Record<SeriesState, ChipTone>
const JOB = { queued: 'progress', running: 'progress', done: 'done', failed: 'refused' } as const satisfies Record<JobStatus, ChipTone>
const KYB = { pending: 'progress', cleared: 'done', failed: 'refused', expired: 'neutral' } as const satisfies Record<KybStatus, ChipTone>
const SCREEN = { near_miss: 'progress', clear: 'done', hit: 'refused' } as const satisfies Record<ScreenResult, ChipTone>
const USER = { waitlisted: 'progress', active: 'done', suspended: 'refused' } as const satisfies Record<UserStatus, ChipTone>
const VERIFICATION = { unverified: 'progress', verified: 'done', derived: 'neutral' } as const satisfies Record<VerificationState, ChipTone>
const DEAL = {
  identified: 'progress',
  qualified: 'progress',
  baseline_frozen: 'progress',
  engaged: 'progress',
  provider_submitted: 'progress',
  provider_approved: 'progress',
  realised: 'done',
  closed_lost: 'neutral',
} as const satisfies Record<DealStage, ChipTone>

/* Text-typed states: the column is `text`, so the union is the source's own declaration where
   one exists, and the spec's list where it does not (consent request, recon, lead, ingest). */
const CONSENT_REQUEST = { sent: 'progress', consented: 'done', refused: 'refused', expired: 'neutral' } as const
const RECON = { clean: 'done', resolved: 'done', breaks_open: 'refused' } as const
const LEAD = { open: 'progress', contacted: 'progress', converted: 'done', declined: 'neutral' } as const
const ENVELOPE = {
  sent: 'progress',
  signed: 'progress', // signed, not yet countersigned: the countersigner moves next
  countersigned: 'done',
  declined: 'refused',
  unsigned: 'neutral', // "no envelope" — nothing is open
} as const satisfies Record<InboxRow['envelopeState'], ChipTone>
const INGEST = {
  ok: 'done',
  blocked: 'refused', // a finished run a check said no to — "nothing loaded" is not open
  failed: 'refused',
} as const
const INVOICE = { draft: 'progress', open: 'progress', paid: 'done', void: 'neutral' } as const satisfies Record<Awaited<ReturnType<Invoicing['status']>>, ChipTone>
const APPEAL = { overturned: 'done', upheld: 'refused' } as const satisfies Record<NonNullable<AppealRow['decision']>, ChipTone>

type Helper = (code: string | null | undefined) => ChipTone
/** [helper name, the helper, its table, the closed enum it must cover (null when text-typed)]. */
const CASES: [name: string, helper: Helper, table: Record<string, ChipTone>, values: readonly string[] | null][] = [
  ['listingTone', G.listingTone, LISTING, LISTING_STATE],
  ['sliceTone', G.sliceTone, SLICE, SLICE_STATE],
  ['rfqTone', G.rfqTone, RFQ, RFQ_STATE],
  ['quoteTone', G.quoteTone, QUOTE, QUOTE_STATE],
  ['settlementTone', G.settlementTone, SETTLEMENT, SETTLEMENT_STATE],
  ['bandTone', G.bandTone, BAND, SCREEN_BAND],
  ['seriesTone', G.seriesTone, SERIES, SERIES_STATE],
  ['jobTone', G.jobTone, JOB, JOB_STATUS],
  ['kybTone', G.kybTone, KYB, KYB_STATUS],
  ['screenTone', G.screenTone, SCREEN, SCREEN_RESULT],
  ['userStatusTone', G.userStatusTone, USER, USER_STATUS],
  ['verificationTone', G.verificationTone, VERIFICATION, VERIFICATION_STATE],
  ['dealTone', (c) => G.dealTone(c ?? ''), DEAL, DEAL_STAGE],
  ['consentRequestTone', G.consentRequestTone, CONSENT_REQUEST, null],
  ['reconTone', G.reconTone, RECON, null],
  ['leadTone', G.leadTone, LEAD, null],
  ['envelopeTone', G.envelopeTone, ENVELOPE, null],
  ['ingestTone', G.ingestTone, INGEST, null],
  ['invoiceTone', G.invoiceTone, INVOICE, null],
]

/** Strings no table knows — including keys only Object.prototype holds. */
const UNKNOWN = ['', 'not_a_state', 'CONSENTED', 'action', 'progress', 'constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'] as const

/** Every code any table or enum mentions, plus strings no table knows. */
const EVERY_CODE = [
  ...new Set([
    ...CASES.flatMap(([, , table, values]) => [...Object.keys(table), ...(values ?? [])]),
    ...Object.keys(APPEAL),
    ...UNKNOWN,
  ]),
]

describe('state groups: every code maps to the group the families rule gives it (spec §2.1)', () => {
  for (const [name, helper, table, values] of CASES) {
    it(`${name}: ${values ? 'exhaustive over its enum' : 'every state its source can hold'}`, () => {
      if (values) expect(Object.keys(table).sort(), `${name}: the table is exactly the enum`).toEqual([...values].sort())
      for (const [code, group] of Object.entries(table)) expect(helper(code), `${name}(${JSON.stringify(code)})`).toBe(group)
    })
  }

  it('appealTone: pending (null) is in progress, overturned done, upheld refused', () => {
    expect(G.appealTone(null)).toBe('progress')
    for (const [code, group] of Object.entries(APPEAL)) expect(G.appealTone(code), code).toBe(group)
    expect(G.appealTone('withdrawn')).toBe('neutral')
  })

  it('dealTone: every stage short of realised is open; closed_lost ended without an outcome', () => {
    for (const stage of DEAL_STAGE) expect(G.dealTone(stage), stage).toBe(DEAL[stage])
  })

  it('ingestTone: a blocked run is refused — a check said no and nothing loaded; it is not open', () => {
    expect(G.ingestTone('blocked')).toBe('refused')
  })

  it('a key only the prototype chain holds is not a state: constructor, __proto__, toString map to neutral', () => {
    for (const [name, helper] of CASES) {
      if (name === 'dealTone') continue
      for (const key of ['constructor', '__proto__', 'toString']) {
        const got = helper(key)
        expect(typeof got, `${name}(${JSON.stringify(key)}) is a string`).toBe('string')
        expect(got, `${name}(${JSON.stringify(key)})`).toBe('neutral')
      }
    }
  })

  it('a code the table does not know — or none at all — is the grey chip: colour is never guessed', () => {
    for (const [name, helper] of CASES) {
      if (name === 'dealTone') continue // dealTone reads an ordered stage: anything short of realised is open (below)
      for (const unknown of UNKNOWN) expect(helper(unknown), `${name}(${JSON.stringify(unknown)})`).toBe('neutral')
      expect(helper(null), `${name}(null)`).toBe('neutral')
      expect(helper(undefined), `${name}(undefined)`).toBe('neutral')
    }
  })
})

describe('state groups: no helper ever returns "action"', () => {
  it('the module exports exactly the helpers this file checks', () => {
    /* A helper added to state-groups.ts without a table here would escape the 'action' sweep. */
    expect(Object.keys(G).sort()).toEqual([...CASES.map(([n]) => n), 'appealTone'].sort())
  })

  it('for every code any table or enum names, and for unknowns and null, every helper answers progress, done, refused or neutral', () => {
    const allowed = new Set<ChipTone>(['progress', 'done', 'refused', 'neutral'])
    const helpers: [string, (c: string | null) => ChipTone][] = [
      ...CASES.map(([n, h]) => [n, h] as [string, (c: string | null) => ChipTone]),
      ['appealTone', G.appealTone],
      ['dealTone (raw)', (c) => G.dealTone(c ?? '')],
    ]
    for (const [name, helper] of helpers) {
      for (const code of [...EVERY_CODE, null]) {
        const got = helper(code)
        expect(got, `${name}(${JSON.stringify(code)})`).not.toBe('action')
        expect(allowed.has(got), `${name}(${JSON.stringify(code)}) = ${JSON.stringify(got)}`).toBe(true)
      }
    }
  })

  it('no table in this file assigns "action" either — the rule is the table’s, not only the code’s', () => {
    for (const [name, , table] of CASES) expect(Object.values(table), name).not.toContain('action')
    expect(Object.values(APPEAL)).not.toContain('action')
  })
})
