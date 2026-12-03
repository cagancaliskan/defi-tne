/* COMPLIANCE › TO DO — the rows of `/compliance` (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §4.4,
   W5-7, W5-11; BUILD-SPEC-W3-7 V18).

     CASE READERS (`compliance.case.read`: compliance, head_compliance)
       fetchComplianceFacts(session)             the existing registered reads, in parallel —
                                                 halts, pendingWaitlist, kybQueue, sanctionsView,
                                                 provenanceView, amberHolds, tmAlerts, appeals,
                                                 ladderEvents + redCounters, pendingPayoutChanges,
                                                 openTermsChecks, the desk's `authorities` (the
                                                 read compliance holds through
                                                 `desk.authority.confirm`), SR2's compliance alert
                                                 view (V18) and, for the two info lines only,
                                                 concentrationSnapshot and reverificationQueues —
                                                 plus the WORDS a row carries, in the reader's
                                                 locale, so the composer carries names, never codes;
       composeComplianceTodo(facts, may, now)    PURE and unit-tested: one row per open item; every
                                                 row a LINK ROW to `routes.compliance.sheet(kind,
                                                 id)` — no button, because every compliance decision
                                                 needs its evidence first (A5 W5-3);
     OFFICERS (`compliance.overview.read`, no case read — counts, never names; A5 W5-7)
       composeComplianceCounts(overview, halts, restores)
                                                 PURE: their own rows (a halt restore waiting on
                                                 them, "Review"; then the halts in force, link rows)
                                                 and the count group "With the compliance team",
                                                 which carries NO subject — by type
                                                 (`ComplianceCount`) and at run time;
     complianceTodo(session)                     the right one of the two: what `staffWorkFor` calls.

   MINE, COUNTED, WAITING. A row is mine when this seat holds the verb that decides it NOW. A two-
   person request the reader asked for is theirs to wait on, not to approve: it is listed, muted,
   uncounted, under "Waiting on someone else" (the sheet then names who can approve it). A halt in
   force leads the list with its chip and is counted only when a restore someone else asked for
   waits on this reader.

   V18 — COMPLIANCE ALERTS REACH COMPLIANCE ONLY. There is no alert row kind. A `sanctions_hit` whose
   screen is not already an open name match becomes a `sanctions` row; an `sla_breach` is the
   lateness of the hold it names. The desk never reads either (lib/queries/compliance/alerts.ts).

   W5-11 — concentration breaches and upcoming re-verifications are not rows (no compliance decision
   exists for either): they are the two muted info lines under the list (`info`).

   THE TITLE. A row reads "Business check · Buyer 1 Ltd": the kind's word and its subject. The
   contract commit carried the kind words (`compliance.todo.kind.*`) and no two-part title key, so
   the title travels through `compliance.todo.row.halt`, whose value is the bare `{target}` in both
   locales — the words are composed here, with the house separator. A dedicated key is a request
   to the integrator (W5-L3 report); swapping it changes one constant. */
import { getLocale, getTranslations } from 'next-intl/server'
import { cache } from 'react'

import { fact } from '@/content/facts'
import { nextLadderStep } from '@/components/compliance/ladder'
import { addBusinessDays } from '@/domain/clock'
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { count, date, num } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { complianceAlerts, type ComplianceAlertRow } from '@/lib/queries/compliance/alerts'
import { appeals as appealsRead, type AppealRow } from '@/lib/queries/compliance/appeals'
import { concentrationSnapshot } from '@/lib/queries/compliance/concentration'
import type { ComplianceOverview } from '@/lib/queries/compliance/overview'
import { halts as haltsRead, type HaltRow } from '@/lib/queries/compliance/halts'
import { amberHolds, type AmberHoldRow } from '@/lib/queries/compliance/holds'
import { kybQueue, type KybQueueRow } from '@/lib/queries/compliance/kyb'
import { ladderEvents, redCounters, type LadderEventRow, type RedCounterRow } from '@/lib/queries/compliance/ladder'
import { pendingPayoutChanges, type PendingPayoutChangeRow } from '@/lib/queries/compliance/payouts'
import { provenanceView, type ProvenanceRow } from '@/lib/queries/compliance/provenance'
import { openDisputes, type OpenDisputeRow } from '@/lib/queries/compliance/disputes'
import { pendingRefundNow, type RefundNowRow } from '@/lib/queries/compliance/refund-now'
import { reverificationQueues } from '@/lib/queries/compliance/reverification'
import { sanctionsView, type DispositionRow } from '@/lib/queries/compliance/sanctions'
import { openTermsChecks, type OpenTermsCheck } from '@/lib/queries/compliance/terms-check'
import { tmAlerts, type TmAlertRow } from '@/lib/queries/compliance/tm'
import { pendingWaitlist, type WaitlistEntryRow } from '@/lib/queries/compliance/waitlist'
import { authorities as authoritiesRead, type AuthorityRow } from '@/lib/queries/desk/reference'
import { routes, withQuery } from '@/lib/routes'
import { isLate, mayFor, type May, type StaffRow, type StaffText } from './work-queue'

/** The kinds a To do row can be (A5 §4.4). `authority` opens the desk's consent people page. */
export const COMPLIANCE_ROW_KINDS = [
  'halt', 'waitlist', 'kyb', 'sanctions', 'provenance', 'holds', 'tm', 'appeals', 'ladder', 'lift', 'payouts', 'refund', 'terms', 'authority',
  // Round 4 · Part 3 (the SEAMS lane, item 8; F8 pending): a payer's open dispute a person closes. Its row opens the
  // slice-keyed `refund` sheet (no sheet of its own: _sheets/dispute.tsx).
  'dispute',
] as const
export type ComplianceRowKind = (typeof COMPLIANCE_ROW_KINDS)[number]

/** The key whose value is the bare `{target}` in both locales — the row's title travels through it
 *  (see the header: THE TITLE). */
export const TITLE_KEY = 'compliance.todo.row.halt'

/** The house separator between a kind's word and its subject. */
const SEP = ' · '

/** The words a row carries, in the reader's locale. An unknown code comes back as itself. */
export type ComplianceWords = {
  /** `compliance.todo.kind.*` — "Business check". */
  kind: (kind: string) => string
  /** A KYB tier's name — "Desk" (`onboarding.kyb.tiers.*.name`). */
  tier: (code: string) => string
  /** A monitoring rule's short name — "structuring" (`compliance.tm.ruleShort.*`). */
  rule: (code: string) => string
  /** A ladder measure, in words (`compliance.states.sanctionStep.*`). */
  step: (code: string) => string
  /** What a halt stops (`common.staff.halt.scope.*`). */
  scope: (code: string) => string
  /** A provider's name (`common.provider.*`). */
  provider: (code: string) => string
  /** Names or codes joined in the reader's language ("OFAC and EU"). */
  list: (items: readonly string[]) => string
}

/** A halt restore asked for by someone else, waiting for a second person (the officers' rows). */
export type RestoreWaiting = { haltId: string; fourEyesActionId: string; requestedByName: string; requestedAt: string }

/** What a case reader's To do is built from. Every list is the read's own rows; the composer
 *  filters, it never re-reads. */
export type ComplianceFacts = {
  /** The reader: a two-person request they asked for waits on someone else. */
  userId: string
  words: ComplianceWords
  /** Open halts (`halts().open`). */
  halts: readonly HaltRow[]
  waitlist: readonly WaitlistEntryRow[]
  kyb: readonly KybQueueRow[]
  /** Open name screens (`sanctionsView().open`). */
  sanctions: readonly DispositionRow[]
  /** SR2's compliance pager (V18). */
  alerts: readonly ComplianceAlertRow[]
  /** Declarations in manual review (`provenanceView().manualReview`). */
  provenance: readonly ProvenanceRow[]
  /** Open low-price reviews (`amberHolds().open`). */
  holds: readonly AmberHoldRow[]
  /** Open unusual-activity alerts (`tmAlerts().open`). */
  tm: readonly TmAlertRow[]
  /** Undecided appeals (`appeals().open`). */
  appeals: readonly AppealRow[]
  ladder: readonly LadderEventRow[]
  counters: readonly RedCounterRow[]
  /** Red attempts in the window that put a seller on the ladder (content/facts.ts). */
  ladderAt: number
  payouts: readonly PendingPayoutChangeRow[]
  /** Round 4 · Part 3 (lane L3a; F7): day-28 collections a halt kept from the refund clock (`pendingRefundNow`). */
  refunds: readonly RefundNowRow[]
  /** Round 4 · Part 3 (the SEAMS lane, item 8; F8 pending): payers' open disputes (`openDisputes`). */
  disputes: readonly OpenDisputeRow[]
  terms: readonly OpenTermsCheck[]
  authorities: readonly AuthorityRow[]
  /** The two info lines under the list (W5-11): buyers over their cap at the latest snapshot, and
   *  verifications expiring within `reverifyDays`. */
  info: { concentration: number; reverify: number; reverifyDays: number }
}

/** The kinds the officers' count group may carry (A5 §4.4; concentration and re-verification are
 *  info lines, never counts — W5-11). */
export type ComplianceCountKind = 'waitlist' | 'kyb' | 'sanctions' | 'provenance' | 'holds' | 'tm' | 'appeals' | 'payouts' | 'terms'

/** One count row: a kind, how many are open, how many are past their deadline. No name, no
 *  organisation, no id — the officers read counts (founder answer 5). */
export type ComplianceCount = { kind: ComplianceCountKind; open: number; late: number }

/** The window the re-verification line counts (the overview's own). */
export const REVERIFY_WINDOW_DAYS = 30

/** An empty facts record — a queue page fills the one list it shows. */
export function emptyComplianceFacts(userId: string, words: ComplianceWords): ComplianceFacts {
  return {
    userId, words, halts: [], waitlist: [], kyb: [], sanctions: [], alerts: [], provenance: [], holds: [], tm: [], appeals: [],
    ladder: [], counters: [], ladderAt: ladderThreshold(), payouts: [], refunds: [], disputes: [], terms: [], authorities: [],
    info: { concentration: 0, reverify: 0, reverifyDays: REVERIFY_WINDOW_DAYS },
  }
}

function ladderThreshold(): number {
  const n = Number(fact('screen.red_attempts_reaudit').value) // lint-fmt-allow: a count fact, not money
  return Number.isFinite(n) && n > 0 ? n : 3
}

/** The words, in the reader's locale. */
export async function complianceWords(): Promise<ComplianceWords> {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()])
  const word = (key: string, code: string) => (t.has(key as never) ? t(key as never) : code)
  return {
    kind: (k) => word(`compliance.todo.kind.${k}`, k),
    tier: (c) => word(`onboarding.kyb.tiers.${c.toLowerCase()}.name`, c),
    // The rule's short name ("structuring"), not its gloss.
    rule: (c) => word(`compliance.tm.ruleShort.${c}`, c),
    step: (c) => word(`compliance.states.sanctionStep.${c}`, c),
    scope: (c) => word(`common.staff.halt.scope.${c}`, c),
    provider: (c) => word(`common.provider.${c}`, c),
    list: (items) => listOf(items, locale as Locale),
  }
}

/** Read once per request (`cache()`): To do's list, its info lines and the staff bell share it. */
export const fetchComplianceFacts = cache(async (session: AppSession): Promise<ComplianceFacts> => {
  const [words, h, waitlist, kyb, sanctions, alerts, provenance, holds, tm, ap, ladder, counters, payouts, refunds, disputes, terms, people, conc, reverify] = await Promise.all([
    complianceWords(),
    haltsRead(session),
    pendingWaitlist(session),
    kybQueue(session),
    sanctionsView(session),
    complianceAlerts(session),
    provenanceView(session),
    amberHolds(session),
    tmAlerts(session),
    appealsRead(session),
    ladderEvents(session),
    redCounters(session),
    pendingPayoutChanges(session),
    pendingRefundNow(session),
    openDisputes(session),
    openTermsChecks(session),
    authoritiesRead(session),
    concentrationSnapshot(session),
    reverificationQueues(session),
  ])
  return {
    userId: session.userId,
    words,
    halts: h.open,
    waitlist,
    kyb,
    sanctions: sanctions.open,
    alerts,
    provenance: provenance.manualReview.filter((p) => p.decision === null),
    holds: holds.open,
    tm: tm.open,
    appeals: ap.open,
    ladder,
    counters,
    ladderAt: ladderThreshold(),
    payouts,
    refunds,
    disputes,
    terms,
    authorities: people,
    info: {
      concentration: conc.rows.filter((r) => r.breached).length,
      reverify: reverify.annualExpiry.filter((r) => r.daysToExpiry <= REVERIFY_WINDOW_DAYS).length,
      reverifyDays: REVERIFY_WINDOW_DAYS,
    },
  }
})

// ── the pieces of a row ─────────────────────────────────────────────────────────────────

const text = (key: string, vars: Record<string, string> = {}): StaffText => ({ key: key.startsWith('common.') ? key : `compliance.${key}`, vars })

/** "Business check · Buyer 1 Ltd" — the kind's word and its subject (see THE TITLE). */
function titleOf(words: ComplianceWords, kind: string, subject: string | null | undefined): StaffText {
  const s = (subject ?? '').trim()
  return { key: TITLE_KEY, vars: { target: s ? `${words.kind(kind)}${SEP}${s}` : words.kind(kind) } }
}

/** A calendar date's deadline as an instant: the end of that day, UTC. */
function endOf(isoDate: string | null | undefined): string | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return null
  return `${isoDate.slice(0, 10)}T23:59:59.999Z`
}

/** `n` business days after an instant's date (US calendar, the queues' own SLAs), end of day. */
function businessDue(fromIso: string, n: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}/.test(fromIso)) return null
  return endOf(addBusinessDays(fromIso.slice(0, 10) as never, n, 'US'))
}

type Part = {
  kind: ComplianceRowKind
  id: string
  mine: boolean
  counted?: boolean
  halt?: boolean
  due?: string | null
  since?: string | null
  late?: boolean
  created: string
  title: StaffText
  sentence: StaffText
  href?: string
  action?: StaffRow['action']
}

function row(p: Part, now: string): StaffRow {
  const due = p.due ?? null
  return {
    area: 'compliance',
    kind: p.kind,
    key: `${p.kind}:${p.id}`,
    mine: p.mine,
    counted: p.counted ?? (p.mine && !p.halt),
    halt: p.halt ?? false,
    due,
    since: p.since ?? null,
    until: null,
    waitingDays: null,
    late: (p.late ?? false) || isLate(due, now),
    created: p.created,
    title: p.title,
    sentence: p.sentence,
    href: p.href ?? routes.compliance.sheet(p.kind, p.id),
    action: p.action ?? null,
  }
}

// ── halts ────────────────────────────────────────────────────────────────────────────────

/** A halt's scope in words, and what it names: the organisation when the seat reads it. */
export function haltWords(words: ComplianceWords, h: Pick<HaltRow, 'scope' | 'scopeName'>): { scope: string; target: string | null } {
  return { scope: words.scope(h.scope), target: h.scopeName?.trim() || null }
}

/** A restore someone else asked for and this reader may decide (approve, or apply an approval). */
function restoreWaitsOn(h: HaltRow, userId: string, may: May): boolean {
  return Boolean(h.restoreFourEyesActionId) && h.restoreRequestedById !== null && h.restoreRequestedById !== userId && may('halt.restore')
}

function haltRow(h: HaltRow, words: ComplianceWords, userId: string, may: May, now: string): StaffRow {
  const { scope, target } = haltWords(words, h)
  const waits = restoreWaitsOn(h, userId, may)
  const recordedOnly = h.scope === 'provider_listings' || h.scope === 'instrument_listings'
  const asked = h.restoreRequestedByName ?? null
  const sentence = asked
    ? text(waits ? 'todo.row.restoreYou' : 'todo.row.restoreAsked', { name: asked })
    : recordedOnly
      ? text('todo.row.haltRecordedOnly')
      : text('todo.row.halt', { target: target ?? scope })
  return row(
    {
      kind: 'halt', id: h.id, mine: waits, counted: waits, halt: true, since: h.haltedAt, created: h.haltedAt,
      title: titleOf(words, 'halt', scope),
      sentence,
    },
    now,
  )
}

// ── the case readers' list ──────────────────────────────────────────────────────────────

export function composeComplianceTodo(facts: ComplianceFacts, may: May, now: string): StaffRow[] {
  const { words, userId } = facts
  const out: StaffRow[] = []

  for (const h of facts.halts) out.push(haltRow(h, words, userId, may, now))

  const approveSignup = may('compliance.waitlist.approve')
  for (const w of facts.waitlist) {
    const registry = w.admissionBasis === 'representative_check' && w.representativeVerified && w.identityMatched
    out.push(
      row(
        {
          kind: 'waitlist', id: w.id, mine: approveSignup, due: businessDue(w.requestedAt, 15), created: w.requestedAt,
          title: titleOf(words, 'waitlist', w.company ?? w.registryLegalName ?? w.applicantName ?? w.email),
          sentence: registry ? text('todo.row.waitlistRegistry') : text('todo.row.waitlist', { date: date(w.requestedAt) }),
        },
        now,
      ),
    )
  }

  // One row per organisation: its oldest pending check (the sheet decides that one first).
  const decideKyb = may('compliance.kyb.decide')
  const seenOrg = new Set<string>()
  for (const k of [...facts.kyb].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))) {
    if (seenOrg.has(k.tenantId)) continue
    seenOrg.add(k.tenantId)
    out.push(
      row(
        {
          kind: 'kyb', id: k.tenantId, mine: decideKyb, due: endOf(k.slaDeadline), created: k.createdAt,
          title: titleOf(words, 'kyb', k.tenantName),
          sentence: text('todo.row.kyb', { tier: words.tier(k.tierRequested) }),
        },
        now,
      ),
    )
  }

  const review = may('compliance.sanctions.review')
  const openScreens = new Set<string>()
  for (const s of facts.sanctions) {
    openScreens.add(s.id)
    out.push(
      row(
        {
          kind: 'sanctions', id: s.id, mine: review, created: s.screenedAt,
          title: titleOf(words, 'sanctions', s.tenantName),
          sentence: s.lists.length > 0 ? text('todo.row.sanctions', { lists: words.list(s.lists) }) : text('todo.next.sanctions'),
        },
        now,
      ),
    )
  }
  // V18: a nightly hit whose screen is not already an open name match is one.
  const breached = new Set<string>()
  for (const a of facts.alerts) {
    if (a.acknowledgedAt !== null || a.subjectRef === null) continue
    if (a.title === 'sla_breach') {
      breached.add(a.subjectRef.replace(/^screen_review:/, ''))
      continue
    }
    if (a.title !== 'sanctions_hit') continue
    const screenId = /^sanctions_screen:([0-9a-f-]{36})$/i.exec(a.subjectRef)?.[1]
    if (!screenId || openScreens.has(screenId)) continue
    openScreens.add(screenId)
    out.push(row({ kind: 'sanctions', id: screenId, mine: review, created: a.pagedAt, title: titleOf(words, 'sanctions', null), sentence: text('todo.next.sanctions') }, now))
  }

  const decideProvenance = may('compliance.provenance.decide')
  for (const p of facts.provenance) {
    out.push(
      row(
        {
          kind: 'provenance', id: p.id, mine: decideProvenance, created: p.signedAt,
          title: titleOf(words, 'provenance', p.tenantName),
          sentence: text('todo.row.provenance'),
        },
        now,
      ),
    )
  }

  const release = may('compliance.hold.release')
  for (const h of facts.holds) {
    const ratio = h.ratio ? num(h.ratio, 2) : '—'
    out.push(
      row(
        {
          kind: 'holds', id: h.reviewId, mine: release, due: h.dueAt, late: breached.has(h.reviewId), created: h.openedAt,
          title: titleOf(words, 'holds', h.tenantName),
          sentence: text(h.distressAttested ? 'todo.row.holdsSigned' : 'todo.row.holdsUnsigned', { ratio }),
        },
        now,
      ),
    )
  }

  const triage = may('compliance.tm.tune')
  for (const a of facts.tm) {
    out.push(
      row(
        {
          kind: 'tm', id: a.id, mine: triage, due: a.triageDueAt, created: a.openedAt,
          title: titleOf(words, 'tm', a.tenantName),
          sentence: text('todo.row.tm', { rule: words.rule(a.rule) }),
        },
        now,
      ),
    )
  }

  const decideAppeal = may('compliance.appeal.decide')
  for (const a of facts.appeals) {
    out.push(
      row(
        {
          kind: 'appeals', id: a.id, mine: decideAppeal, due: a.dueAt, created: a.filedAt,
          title: titleOf(words, 'appeals', a.tenantName),
          sentence: text('todo.row.appeals', { measure: words.step(a.sanctionStep) }),
        },
        now,
      ),
    )
  }

  // A red counter at or past the re-audit line, whose ladder has a step left.
  const stepLadder = may('compliance.ladder.step')
  for (const c of facts.counters) {
    if (c.redCount30d < facts.ladderAt || c.currentStep === 'delisted') continue
    out.push(
      row(
        {
          kind: 'ladder', id: c.tenantId, mine: stepLadder, created: now,
          title: titleOf(words, 'ladder', c.tenantName),
          sentence: text('todo.row.ladder', { step: words.step(nextLadderStep(c.currentStep)) }),
        },
        now,
      ),
    )
  }

  // Lift requests (ladder and appeal lifts are one kind, `lift_suspension`, on the same event).
  const lift = may('compliance.ladder.lift')
  for (const e of facts.ladder) {
    if (!e.liftFourEyesActionId || e.liftedAt !== null) continue
    const mineLift = lift && e.liftRequestedById !== null && e.liftRequestedById !== userId
    out.push(
      row(
        {
          kind: 'lift', id: e.liftFourEyesActionId, mine: mineLift, created: e.at,
          title: titleOf(words, 'lift', e.tenantName),
          sentence: text('todo.row.lift', { name: e.liftRequestedByName ?? '—', measure: words.step(e.step) }),
        },
        now,
      ),
    )
  }

  const approvePayout = may('compliance.payout_destination.approve')
  for (const p of facts.payouts) {
    if (p.superseded) continue
    const mineChange = approvePayout && p.requestedByUserId !== userId
    out.push(
      row(
        {
          kind: 'payouts', id: p.fourEyesActionId, mine: mineChange, created: p.requestedAt,
          title: titleOf(words, 'payouts', p.tenantName),
          sentence: text('todo.row.payouts', { name: p.requestedByName ?? '—', date: date(p.requestedAt) }),
        },
        now,
      ),
    )
  }

  // Round 4 · Part 3 (lane L3a; F7): a day-28 collection the clock could not refund because a halt covers its payout.
  // Nobody asked yet: a holder of the verb asks on the sheet; someone asked: a different holder approves and applies.
  const refundNow = may('compliance.payout.approve')
  for (const x of facts.refunds) {
    const asked = x.fourEyesActionId !== null
    const mineRefund = refundNow && (!asked || (x.requestedById !== null && x.requestedById !== userId))
    const name = x.requestedByName ?? '—'
    out.push(
      row(
        {
          kind: 'refund', id: x.sliceId, mine: mineRefund, created: x.requestedAt ?? x.collectedAt, since: x.collectedAt,
          title: titleOf(words, 'refund', x.payeeName),
          sentence: asked ? text(mineRefund ? 'todo.row.refundYou' : 'todo.row.refundAsked', { name }) : text('todo.row.refundDue', { date: date(x.collectedAt) }),
        },
        now,
      ),
    )
  }

  // Round 4 · Part 3 (the SEAMS lane, item 8; F8 pending): a payer's open dispute — the processor closes it, a seat that
  // approves money the venue pays records how (won | lost) on the slice-keyed sheet.
  for (const d of facts.disputes) {
    out.push(
      row(
        {
          kind: 'dispute', id: d.sliceId, mine: refundNow, created: d.openedAt, since: d.openedAt,
          title: titleOf(words, 'dispute', d.payeeName),
          sentence: text('todo.row.dispute', { date: date(d.openedAt) }),
          href: routes.compliance.sheet('refund', d.sliceId),
        },
        now,
      ),
    )
  }

  const verify = may('register.commitment.verify_assisted')
  for (const c of facts.terms) {
    out.push(
      row(
        {
          kind: 'terms', id: c.requestId, mine: verify, due: businessDue(c.requestedAt, 2), created: c.requestedAt,
          title: titleOf(words, 'terms', c.orgName),
          sentence: text('terms.sentence'),
        },
        now,
      ),
    )
  }

  // A consent person someone else added, still unconfirmed: confirmed on the desk's page, where
  // the evidence and the fingerprint live (the sheet is Wave 6's, V16).
  const confirm = may('desk.authority.confirm')
  for (const a of facts.authorities) {
    if (!a.active || a.verifiedAt !== null) continue
    const mineAuthority = confirm && a.createdBy !== userId
    out.push(
      row(
        {
          kind: 'authority', id: a.id, mine: mineAuthority, created: now,
          title: titleOf(words, 'authority', words.provider(a.provider)),
          sentence: text('todo.next.authority'),
          href: withQuery(routes.desk.providers, { view: 'people' }),
        },
        now,
      ),
    )
  }

  return out
}

// ── the officers ────────────────────────────────────────────────────────────────────────

/** The overview's queue keys that are counted for the officers, in their order. */
const COUNTED: readonly ComplianceCountKind[] = ['waitlist', 'kyb', 'sanctions', 'provenance', 'holds', 'tm', 'appeals', 'payouts', 'terms']

/** An overview count as an integer; anything that is not one is nothing. */
function countOf(v: unknown): number {
  const n = Number(typeof v === 'string' ? v : v === null || v === undefined ? 0 : String(v)) // lint-fmt-allow: an integer count(*), not money
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/** The restores that wait on this officer, out of the halts it reads in full. */
export function restoresWaitingOn(halts: readonly HaltRow[], userId: string, may: May): RestoreWaiting[] {
  return halts
    .filter((h) => restoreWaitsOn(h, userId, may))
    .map((h) => ({ haltId: h.id, fourEyesActionId: h.restoreFourEyesActionId as string, requestedByName: h.restoreRequestedByName ?? '—', requestedAt: h.restoreRequestedAt ?? h.haltedAt }))
}

/** The officers' own rows and the count group. `words` defaults to the codes themselves, so the
 *  frozen three-argument call still composes; the page passes the reader's words. */
export function composeComplianceCounts(
  overview: ComplianceOverview,
  halts: readonly HaltRow[],
  restores: readonly RestoreWaiting[],
  words: ComplianceWords = CODE_WORDS,
  now: string = clock().iso(),
): { rows: StaffRow[]; counts: ComplianceCount[] } {
  const waiting = new Map(restores.map((r) => [r.haltId, r]))
  const rows: StaffRow[] = halts.map((h) => {
    const r = waiting.get(h.id)
    const { scope, target } = haltWords(words, h)
    const recordedOnly = h.scope === 'provider_listings' || h.scope === 'instrument_listings'
    if (r) {
      return row(
        {
          kind: 'halt', id: h.id, mine: true, counted: true, halt: true, since: h.haltedAt, created: r.requestedAt,
          title: titleOf(words, 'restore', scope),
          sentence: text('todo.row.restoreYou', { name: r.requestedByName }),
          action: { labelKey: 'common.work.action.review', href: routes.compliance.sheet('halt', h.id) },
        },
        now,
      )
    }
    return row(
      {
        kind: 'halt', id: h.id, mine: false, counted: false, halt: true, since: h.haltedAt, created: h.haltedAt,
        title: titleOf(words, 'halt', scope),
        sentence: h.restoreRequestedByName
          ? text('todo.row.restoreAsked', { name: h.restoreRequestedByName })
          : recordedOnly
            ? text('todo.row.haltRecordedOnly')
            : text('todo.row.halt', { target: target ?? scope }),
      },
      now,
    )
  })

  const byKey = new Map(overview.queues.map((q) => [q.key, q]))
  const counts: ComplianceCount[] = []
  for (const kind of COUNTED) {
    const q = byKey.get(kind)
    if (!q) continue
    const open = countOf(q.count.value)
    if (open === 0) continue
    // Only the three fields: never a name, an organisation or an id (founder answer 5).
    counts.push({ kind, open, late: Math.min(open, countOf(q.breachedCount.value)) })
  }
  return { rows, counts }
}

/** Codes as their own words — the composer's fallback when no translator is at hand. */
const CODE_WORDS: ComplianceWords = {
  kind: (k) => k,
  tier: (c) => c,
  rule: (c) => c,
  step: (c) => c,
  scope: (c) => c,
  provider: (c) => c,
  list: (items) => items.join(', '),
}

/** To do's rows for this seat — a case reader's items, or an officer's own rows (the count
 *  group is the page's, not the bell's) — in no particular order (`staffWorkFor` orders them). */
export async function complianceTodo(session: AppSession): Promise<StaffRow[]> {
  const may = mayFor(session)
  const now = clock().iso()
  if (may('compliance.case.read')) return composeComplianceTodo(await fetchComplianceFacts(session), may, now)
  if (!may('compliance.overview.read') && !may('compliance.halts.read')) return []
  const [h, words] = await Promise.all([haltsRead(session), complianceWords()])
  const restores = restoresWaitingOn(h.open, session.userId, may)
  return composeComplianceCounts({ asOf: now, queues: [] }, h.open, restores, words, now).rows
}

/** One info line under To do: its sentence (`key`, `vars`) and the one link after it — the place
 *  that shows the detail, named by its own words (`labelKey`). */
export type InfoLine = { kind: 'concentration' | 'reverification'; key: string; vars: Record<string, string>; href: string; labelKey: string }

/** "One buyer is over its concentration cap…" / "{n} verifications expire within {days} days." —
 *  the info lines' message keys and values; a zero count draws no line (W5-11). Since W6-R the
 *  links go where the two retired pages went: a limit breach to Records › Limits, an expiring
 *  verification to Members, where each member's file carries its checks. */
export function infoLines(info: ComplianceFacts['info']): InfoLine[] {
  const out: InfoLine[] = []
  if (info.concentration > 0) {
    out.push({
      kind: 'concentration',
      key: info.concentration === 1 ? 'compliance.todo.info.concentrationOne' : 'compliance.todo.info.concentration',
      vars: { n: count(info.concentration) },
      href: withQuery(routes.compliance.records, { view: 'limits' }),
      labelKey: 'compliance.records.views.limits',
    })
  }
  if (info.reverify > 0) {
    out.push({
      kind: 'reverification',
      key: info.reverify === 1 ? 'compliance.todo.info.reverificationOne' : 'compliance.todo.info.reverification',
      vars: { n: count(info.reverify), days: count(info.reverifyDays) },
      href: routes.compliance.members,
      labelKey: 'compliance.nav.members',
    })
  }
  return out
}
