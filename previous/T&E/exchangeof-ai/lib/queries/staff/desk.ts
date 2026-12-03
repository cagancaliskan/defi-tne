/* DESK › TODAY — the rows of `/desk` for a seat holding `desk.read` (Wave 5, W5-L2, 26 Sep 2026;
   w5-staff-lists.md §4.3, §4.3.1).

     fetchDeskFacts(session)           two reads: every open transfer's step facts, the open deals,
                                       the unconfirmed consent people and two counts
                                       (`desk/transfer.deskTodayFacts`), then the payout blockers of
                                       the executed ones (`desk/transfer.payoutBlockers`) — plus the
                                       provider, instrument and stage WORDS in the reader's locale,
                                       so the composer carries names, never codes;
     composeDeskToday(facts, may, now) PURE and unit-tested: one row per step the data is at
                                       (`listingStep` / `sliceStep`, lib/ui/desk-steps.ts), `mine`
                                       from the step's verb (`STEP_VERB`) through `may`;
     deskToday(session)                the two together: what `staffWorkFor` calls.

   A BLOCKED PAYOUT IS A WAITING ROW whose sentence is the blocker's own (§4.3.1) — "Payouts here
   are paused by a halt.", "Payout on hold until 15:00 UTC." — and never a halt's scope, reason or
   caller, which no read here selects. `payout_past_deadline` is lateness, not a sentence.

   A row carries a deadline only when the data has one: five business days to ask the provider
   (the pipeline's SLA), ten to record the delivery, twenty-eight calendar days to pay out, two
   business days to complete the proof (domain/lifecycle clocks). A letter's wait is "sent 3 days
   ago", not a deadline.

   Rows that are information, not a step — a deal's next stage, new seller leads, open
   reconciliation breaks, a consent person to confirm — are drawn only to a seat that acts on them
   (a person the reader added waits on someone else instead). Nothing here is ever a form: an
   action is a LINK into the sheet at its step (A5 W5-3). */
import { getTranslations } from 'next-intl/server'

import { stageOrder } from '@/domain/desk-fee'
import type { DealStage } from '@/domain/enums'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { count, stamp } from '@/lib/fmt/fmt-v0'
import { deskTodayFacts, payoutBlockers, type DeskTodayFacts, type PayoutBlock, type TodayListing, type TodaySlice } from '@/lib/queries/desk/transfer'
import { routes, withQuery } from '@/lib/routes'
import { automatic, listingStep, sliceStep, statementDue, STEP_VERB, type DeskStep } from '@/lib/ui/desk-steps'
import { isLate, mayFor, type May, type StaffRow, type StaffText } from './work-queue'

/** The words a row carries, in the reader's locale (`common.provider.*`,
 *  `market-common.instrument.*`, `desk.deals.columns.*`). An unknown code comes back as itself. */
export type DeskWords = {
  provider: (code: string) => string
  instrument: (code: string) => string
  stage: (code: string) => string
}

/** What Today is built from. */
export type DeskFacts = DeskTodayFacts & {
  /** Executed slices' blockers, by slice id (a slice with none has no entry, or an empty list). */
  blocks: Readonly<Record<string, PayoutBlock>>
  /** The reader: a consent person they added themselves waits for someone else. */
  userId: string
  /** The reader is the desk lead — the one seat that signs the standing broker statement. */
  deskLead: boolean
  words: DeskWords
}

export async function fetchDeskFacts(session: AppSession): Promise<DeskFacts> {
  const [today, t] = await Promise.all([deskTodayFacts(session), getTranslations()])
  const executed = today.slices.filter((s) => s.state === 'executed').map((s) => s.id)
  const blocks = executed.length > 0 ? await payoutBlockers(session, executed) : {}
  const word = (key: string, code: string) => (t.has(key as never) ? t(key as never) : code)
  return {
    ...today,
    blocks,
    userId: session.userId,
    deskLead: session.role === 'desk_lead',
    words: {
      provider: (code) => word(`common.provider.${code}`, code),
      instrument: (code) => word(`market-common.instrument.${code}`, code),
      stage: (code) => word(`desk.deals.columns.${code}`, code),
    },
  }
}

// ── the pieces of a row ─────────────────────────────────────────────────────────────────

/** The transfer sheet over Today, at a step when the row names one. */
function sheetOf(id: string, step?: 'match'): string {
  return step ? withQuery(routes.desk.root, { sheet: 'transfer', id, step }) : routes.desk.sheet('transfer', id)
}

const text = (key: string, vars: Record<string, string> = {}): StaffText => ({ key: `desk.${key}`, vars })

/** The row's button label for each step that has one (`desk.today.action.*`). */
const ACTION_KEY: Partial<Record<DeskStep, string>> = {
  check: 'desk.today.action.check',
  ask: 'desk.today.action.ask',
  match: 'desk.today.action.match',
  letter: 'desk.today.action.letter',
  no_person: 'desk.today.action.addPerson',
  answer: 'desk.today.action.answer',
  deliver: 'desk.today.action.deliver',
  payout: 'desk.today.action.payout',
  proof: 'desk.today.action.proof',
}

/** The row's link into the record at its step — only for the seat that takes the step. */
function actionOf(mine: boolean, step: DeskStep, href: string): StaffRow['action'] {
  const labelKey = ACTION_KEY[step]
  return mine && labelKey ? { labelKey, href } : null
}

/* THE ONE SENTENCE A BLOCKED PAYOUT CARRIES, most telling first (§4.3.1). A halt and a suspended
   party outrank a hold because they last until someone else acts; `payout_past_deadline` is
   lateness, never a sentence; a code the table does not know is "This payout is blocked." (its
   code sits in the sheet's Details fold). */
// Round 4 · Part 3 (0610, lane L3a): `dispute_open` (the buyer disputed the payment with the processor) and
// `payee_payouts_disabled` (the processor's own switch on the payee's account) are blockers settlementBlockers names.
const HELD_ORDER = ['halt_open', 'party_suspended', 'dispute_open', 'dispute_lost', 'recon_break_open', 'payout_held', 'payee_payouts_disabled', 'payee_account_missing', 'settlement_missing'] as const

/** The blocker a waiting payout row names, or null when nothing but lateness stands. */
export function heldSentence(block: PayoutBlock | undefined): StaffText | null {
  const codes = (block?.codes ?? []).filter((c) => c !== 'payout_past_deadline')
  if (codes.length === 0) return null
  const code = HELD_ORDER.find((c) => codes.includes(c))
  if (code === 'payout_held') return block?.until ? text('today.row.held.payout_held', { time: stamp(block.until) }) : text('today.row.held.payout_heldNoTime')
  return code ? text(`today.row.held.${code}`) : text('today.row.held.other')
}

/** Whole days between an instant and now (the wait on a letter); null when either is unreadable.
 *  `Date.parse` reads stored instants — the clock is the caller's `now` (rule 4). */
function daysSince(iso: string | null, now: string): number | null {
  if (!iso) return null
  const gap = Date.parse(now) - Date.parse(iso)
  return Number.isFinite(gap) ? Math.max(0, Math.floor(gap / 86_400_000)) : null
}

type Base = Pick<StaffRow, 'area' | 'halt' | 'since'>
const BASE: Base = { area: 'desk', halt: false, since: null }

// ── the composer ────────────────────────────────────────────────────────────────────────

function listingRow(l: TodayListing, may: May, now: string, words: DeskWords): StaffRow | null {
  const step = listingStep({ state: l.state, priceMode: l.priceMode, unitsLeft: l.unitsLeft })
  if (step === null) return null
  const verb = STEP_VERB[step]
  const mine = verb !== null && may(verb)
  const href = sheetOf(l.id, step === 'match' ? 'match' : undefined)
  const sentence = step === 'ask' ? text('today.row.ask', { provider: words.provider(l.provider) }) : text(`today.row.${step}`)
  return {
    ...BASE,
    kind: step,
    key: `${step}:${l.id}`,
    mine,
    counted: mine,
    due: l.due,
    until: null,
    waitingDays: null,
    late: isLate(l.due, now),
    created: l.created,
    title: text('today.row.title', { seller: l.sellerName, instrument: words.instrument(l.instrument) }),
    sentence,
    href,
    action: actionOf(mine, step, href),
  }
}

function sliceRow(s: TodaySlice, block: PayoutBlock | undefined, may: May, now: string, words: DeskWords): StaffRow | null {
  const held = s.state === 'executed' ? heldSentence(block) : null
  const pastDeadline = (block?.codes ?? []).includes('payout_past_deadline')
  const step = sliceStep({
    state: s.state,
    priceMode: s.priceMode,
    buyerConfirming: s.buyerConfirmsBy !== null,
    consentRequest: s.consentRequest?.state ?? null,
    personOnFile: s.personOnFile,
    blocked: held !== null,
    // The run pays an executed slice; the desk is asked only once it could not, or once the 28
    // days are over (Round 3 · Stage 5).
    payoutFailed: s.payoutFailed || pastDeadline,
    packComplete: s.packComplete,
    assemblyRefused: s.assemblyRefused,
  })
  if (step === null) return null
  const verb = STEP_VERB[step]
  const mine = verb !== null && may(verb)
  const href = sheetOf(s.id)
  const provider = words.provider(s.provider)
  const due = step === 'confirm_wait' ? s.buyerConfirmsBy : step === 'letter' || step === 'no_person' || step === 'answer' || step === 'print_wait' ? null : s.due

  let sentence: StaffText
  switch (step) {
    case 'confirm_wait':
      sentence = text('today.row.confirmWait')
      break
    case 'letter':
      // On a posted offer the letter goes at the buyer's press; a letter row there is one that
      // did not go (lane A's chain: a failed or ambiguous send).
      sentence = automatic(s.priceMode) ? text('today.row.letterRetry', { provider }) : text('today.row.letter', { provider })
      break
    case 'no_person':
      sentence = text('today.row.noPerson', { provider })
      break
    case 'answer':
      sentence = text('today.row.answer', { provider })
      break
    case 'deliver':
      sentence = text('today.row.deliver', { provider })
      break
    case 'payout_held':
      sentence = held ?? text('today.row.held.other')
      break
    case 'print_wait':
      sentence = text('today.row.printWait')
      break
    case 'proof':
      sentence = automatic(s.priceMode) ? text('today.row.proofRefused') : text('today.row.proof')
      break
    default:
      sentence = text(`today.row.${step}`)
  }

  const actionHref = step === 'no_person' ? routes.desk.provider(s.provider) : href
  return {
    ...BASE,
    kind: step,
    key: `${step}:${s.id}`,
    mine,
    counted: mine,
    due,
    until: step === 'payout_held' ? (block?.until ?? null) : null,
    waitingDays: step === 'answer' ? daysSince(s.consentRequest?.sentAt ?? null, now) : null,
    sentAt: step === 'answer' ? (s.consentRequest?.sentAt ?? null) : null,
    late: isLate(due, now) || ((step === 'payout' || step === 'payout_held') && pastDeadline),
    created: s.created,
    title: text('today.row.titleSlice', { seller: s.sellerName, buyer: s.buyerName, instrument: words.instrument(s.instrument) }),
    sentence,
    href,
    action: actionOf(mine, step, actionHref),
  }
}

/** The stage after `stage` on the deal ladder, or null at its end. */
function nextStage(stage: string): DealStage | null {
  const i = stageOrder.indexOf(stage as DealStage)
  return i === -1 ? null : (stageOrder[i + 1] ?? null)
}

/** Today's rows for these facts, in no particular order (`staffWorkFor` orders them). */
export function composeDeskToday(facts: DeskFacts, may: May, now: string): StaffRow[] {
  const out: StaffRow[] = []
  const { words } = facts

  for (const l of facts.listings) {
    const row = listingRow(l, may, now, words)
    if (row) out.push(row)
  }
  for (const s of facts.slices) {
    const row = sliceRow(s, facts.blocks[s.id], may, now, words)
    if (row) out.push(row)
  }

  // A deal's next stage, for the seat that works deals. A deal with no commitment has no
  // provider to name; it stays on the Deals board.
  if (may('desk.deal.write')) {
    for (const d of facts.deals) {
      const next = nextStage(d.stage)
      if (next === null || d.provider === null) continue
      out.push({
        ...BASE,
        kind: 'deal',
        key: `deal:${d.id}`,
        mine: true,
        counted: true,
        due: null,
        until: null,
        waitingDays: null,
        late: false,
        created: d.created,
        title: text('today.row.dealTitle', { customer: d.customer, provider: words.provider(d.provider) }),
        sentence: text('today.row.deal', { step: words.stage(next) }),
        href: routes.desk.deal(d.id),
        action: null,
      })
    }
    if (facts.newSellerLeads > 0) {
      out.push({
        ...BASE,
        kind: 'leads',
        key: 'leads:seller',
        mine: true,
        counted: true,
        due: null,
        until: null,
        waitingDays: null,
        late: false,
        created: now,
        title: text('today.row.leadsTitle'),
        sentence: facts.newSellerLeads === 1 ? text('today.row.leadsOne') : text('today.row.leads', { n: count(facts.newSellerLeads) }),
        href: withQuery(routes.desk.deals, { view: 'sellers' }),
        action: null,
      })
    }
  }

  if (facts.openBreaks > 0 && may('desk.reconciliation.read')) {
    out.push({
      ...BASE,
      kind: 'breaks',
      key: 'breaks:open',
      mine: true,
      counted: true,
      due: null,
      until: null,
      waitingDays: null,
      late: false,
      created: now,
      title: text('today.row.breaksTitle'),
      sentence: facts.openBreaks === 1 ? text('today.row.breaksOne') : text('today.row.breaks', { n: count(facts.openBreaks) }),
      href: withQuery(routes.desk.reports, { view: 'reconciliation' }),
      action: null,
    })
  }

  /* THE STANDING BROKER STATEMENT (Round 3 · Stage 5): due when none is in force, or the one in
     force ends within a week. The desk lead's to sign — a link into Reports' statement sheet; a
     desk seat that seals proofs too sees it waiting on the desk lead. Posted-offer proofs are not
     sealed while none is in force, so the sentence counts them when any wait. */
  if (may('evidence_pack.write') && statementDue(facts.statement.validUntil ? { validUntil: facts.statement.validUntil } : null, now)) {
    const mine = facts.deskLead
    const href = withQuery(routes.desk.reports, { sheet: 'statement' })
    const due = facts.statement.validUntil
    const waiting = facts.statement.waiting
    out.push({
      ...BASE,
      kind: 'statement',
      key: 'statement:broker',
      mine,
      counted: mine,
      due,
      until: null,
      waitingDays: null,
      late: isLate(due, now),
      created: now,
      title: text('today.row.statementTitle'),
      sentence:
        due !== null
          ? text('today.row.statementRenew', { time: stamp(due) })
          : waiting === 0
            ? text('today.row.statement')
            : waiting === 1
              ? text('today.row.statementOne')
              : text('today.row.statementMany', { n: count(waiting) }),
      href,
      action: mine ? { labelKey: 'desk.today.action.statement', href } : null,
    })
  }

  /* A consent person someone ELSE added is the reader's to confirm (the second person, SEC2-003);
     one the reader added waits on someone else. The name of who added it is carried only when the
     record has one — "Added by {name}" is never invented. */
  for (const a of facts.unconfirmed) {
    if (a.addedByName === null) continue
    const mineToConfirm = a.addedBy !== facts.userId && may('desk.authority.confirm')
    if (!mineToConfirm && a.addedBy !== facts.userId) continue
    out.push({
      ...BASE,
      kind: 'authority',
      key: `authority:${a.id}`,
      mine: mineToConfirm,
      counted: mineToConfirm,
      due: null,
      until: null,
      waitingDays: null,
      late: false,
      created: a.created,
      title: text('today.row.authorityTitle', { provider: words.provider(a.provider) }),
      sentence: text('today.row.authority', { name: a.addedByName }),
      href: withQuery(routes.desk.providers, { view: 'people' }),
      action: null,
    })
  }

  return out
}

/** Today's rows for this seat, in no particular order (`staffWorkFor` orders them). */
export async function deskToday(session: AppSession): Promise<StaffRow[]> {
  return composeDeskToday(await fetchDeskFacts(session), mayFor(session), clock().iso())
}
