/* WHAT WAITS FOR THIS PERSON — Home's list and the bell's (W2 F2, 24 Sep 2026; BUILD-SPEC §3.2,
   DECISIONS-SPEC §3.3 L2; DESIGN-DIRECTION T1).

   One list, two places: Home's "N things need you" and the bell's "Waiting for you" are the
   same rows, read once per request (`workFor` is `cache()`d), so the bell's count IS Home's
   count (`waitingCount`, R14) and a row can never say one thing on Home and another in the bell.

   THREE HALVES.
     fetchInboxSources   (lib/queries/inbox.ts) the facts that make work: documents to sign,
                         prices to accept, drafts, alerts, commitments to verify or sell …
     fetchSetupFacts     what the organisation still has to set up: details, verification,
                         billing data, payout, agreements, the buy-side steps, who can act
     composeWork         PURE: which rows exist, whose each one is (`mine`), and the order

   A ROW IS MINE when this seat holds the verb that acts on it; then it is counted and carries
   one button (the alert groups carry two, R13). A row that waits on someone else is listed
   after, muted, never counted, and names who can act (`holders`) — or says it waits on our
   compliance team. A setup row nobody here would act on is not shown at all.

   AT MOST THREE SETUP ROWS AT A TIME (D15, R33, J37): then one muted line, "Then one more step."
   / "Then {n} more steps." (`setup_more`, never counted).

   ADD A COMMITMENT (Round 3 Stage 2, 9 Oct 2026; plan Part 2). Personal and Just me have no
   Commitments entry in the menu (lib/nav/customer.ts `MENU_BY_EXPERIENCE`): their commitments
   are Home rows. So while such an account has none, its setup list carries the data row in its
   commitment wording — "Add a commitment", to the new-commitment page — whether or not a billing
   source is connected. Nothing else in the list changes this stage.

   CAPACITIES I WANT (Round 3 · Stage 6, 0915). A followed instrument that was offered or asked for
   since the person's last "Got it" is an inbox item of kind `capacity` (lib/queries/inbox.ts): the
   bell's row and Home's row are this same row — mine, counted, its title the Market opened on the
   instrument and its one button "Got it" (components/app/work-rows.tsx).

   VOCABULARY (D12, R30). The rows carry `audience` so the renderer picks the one-person and
   personal wordings; no row names a role. Nothing here is a string a person reads: the rows
   carry keys and facts, and components/app/work-rows.tsx resolves every word. */
import { cache } from 'react'

import { groupOpen, type AlertGroup } from '@/components/register/alert-groups'
import type { AcknowledgementKind, KybStatus, KybTier } from '@/domain/enums'
import { kybAtLeast } from '@/domain/identity/kyb'
import { can } from '@/lib/auth/access'
import { personalTextsSignable } from '@/lib/auth/personal-texts'
import { CUSTOMER_ROLES, GRANT_PERMS, PERMS, type CustomerRole, type Permission, type Role } from '@/lib/auth/roles'
import { activeTenant, getSession, type AppSession, type TenantContext } from '@/lib/auth/session'
import { entityViewerOf } from '@/lib/queries/auth/shell'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { kybChecksForApplicant, onboardingState } from '@/lib/queries/auth/onboarding'
import { asStaff, raw, readBootstrap, rows as sqlRows } from '@/lib/queries/auth/sql'
import { tenantById } from '@/lib/queries/auth/tenant'
import { composeInbox, fetchInboxSources, NO_SOURCES, type InboxItem, type InboxSources, type TermsCheckRow } from '@/lib/queries/inbox'
import type { EligibilityStatus } from '@/lib/queries/market-buyer/eligibility'
import { countCommitments } from '@/lib/queries/register/commitments'
import { ingestHealth, type IngestHealth } from '@/lib/queries/register/sources'
import type { ReturnReason } from '@/lib/queries/register/terms-check'
import { accountKindOf, experienceOf, isOnePerson, isSolo, type Experience } from '@/lib/ui/audience'
import { invoicesWaitingOn } from '@/lib/invoicing/tax-identity'
import { routes } from '@/lib/routes'
import { maySignOnSide, settingsHref } from '@/lib/settings/sections'

/* ── the row shapes ─────────────────────────────────────────────────────────────────────── */

export type SetupKey = 'company' | 'people' | 'verification' | 'data' | 'payout' | 'finality' | 'provider_account' | 'payment_method' | 'mirror_ack' | 'nda' | 'agreements' | 'invoice'

/** Which wording a setup row takes (the renderer's choice of key, never a string). */
export type SetupVariant = 'connect' | 'commitment' | 'sell' | 'buy' | 'either' | 'charts'

export type WorkRow = { key: string; mine: boolean; at: string | null } & (
  | { kind: 'inbox'; item: Exclude<InboxItem, { kind: 'alert' | 'eligibility' }> }
  | { kind: 'alerts'; group: AlertGroup }
  | { kind: 'lease_review'; count: number }
  | { kind: 'sell'; commitmentId: string; label: string; daysRemaining: number; fresh?: boolean }
  | { kind: 'terms_check'; commitmentId: string; label: string; state: TermsCheckRow['state']; reason?: ReturnReason }
  | {
      kind: 'setup'
      setup: SetupKey
      href: string | null
      holders: string[]
      waitingOn: 'holder' | 'compliance'
      variant?: SetupVariant
      count?: number
      /** The one-person or personal wording (D12); absent for a team. */
      audience?: 'solo' | 'personal'
    }
  /** "Then one more step." / "Then {n} more steps." under the first three mine setup rows. */
  | { kind: 'setup_more'; count: number }
)

/** Where each setup row leads: the Settings section and the sheet that clears it, opened from
 *  Home (`from=home`), so its last save returns to Home with `?done=<key>` (w4-settings-front.md
 *  §5.1 and §5.2; SR2 hand-off H-8). `data` is the connect variant; the commitment variant opens
 *  the Register's form (`setupRows`). */
export const SETUP_HREF: Record<SetupKey, string> = {
  company: settingsHref('company', { edit: 'details', from: 'home' }),
  people: settingsHref('people', { sheet: 'authority', from: 'home' }),
  verification: settingsHref('company', { sheet: 'verify', from: 'home' }),
  data: settingsHref('connections', { sheet: 'connect', from: 'home' }),
  payout: settingsHref('payments', { sheet: 'payout', from: 'home' }),
  finality: settingsHref('agreements', { sheet: 'read', id: 'finality', from: 'home' }),
  provider_account: settingsHref('connections', { sheet: 'provider-account', from: 'home' }),
  payment_method: settingsHref('payments', { sheet: 'payment-method', from: 'home' }),
  mirror_ack: settingsHref('agreements', { sheet: 'read', id: 'mirror_intermediation_ban', from: 'home' }),
  nda: settingsHref('agreements', { sheet: 'read', id: 'nda', from: 'home' }),
  agreements: settingsHref('agreements', { from: 'home' }),
  // Round 4 · Part 3 (lane L9): Settings › Company, its "Invoice details" fold opened (from=home, no form or sheet).
  invoice: settingsHref('company', { from: 'home' }),
}

/** Mine setup rows drawn at a time (D15, Q-F8). */
export const SETUP_CAP = 3

/* ── the setup facts ────────────────────────────────────────────────────────────────────── */

export type SetupFacts = {
  /** The viewer's role: only a `finance` seat gets the accounting-review row (J35). */
  role: Role
  personal: boolean
  /** A customer with one active member (`isSolo`). */
  solo: boolean
  /** The account's experience (lib/ui/audience.ts `experienceOf`): Personal and Just me get the
   *  "Add a commitment" row while they have no commitment. */
  experience: Experience
  /** One person holds every live sign and buy authority, or the account is one person's (J39):
   *  goals come from the tier, and the buy-side steps live inside Buy, not on Home. */
  oneHolder: boolean
  /** A personal account whose agreements are not in force yet (D11, J29): the goal is T1 only. */
  textsPending: boolean
  /** The organisation's name, for "Act for {org}". */
  org: string
  tierGranted: KybTier
  /** The newest verification request: its tier and where it stands. */
  kybLatest: { tier: KybTier; status: KybStatus } | null
  profileDone: boolean
  /** At least one commitment, or a billing source. */
  hasData: boolean
  /** At least one commitment (a read that fails counts as one: no row is invented). */
  hasCommitments: boolean
  payoutDone: boolean
  signed: readonly AcknowledgementKind[]
  /** The buyer's steps (`eligibilityFor`), when the seat may read the market; null otherwise. */
  buyer: { providerAccount: boolean; paymentMethod: boolean; mirrorAck: boolean; nda: boolean } | null
  /** Names of everyone who can sell (`sign`) and buy (`buy`) for the organisation. */
  holders: { sign: string[]; buy: string[] }
  /** Every active member's name and role, for "Ruth Adeyemi can do this." */
  seats: { name: string; role: Role }[]
  /** Round 4 · Part 3 (lane L9, 0611): this organisation's invoices waiting for its tax details
   *  (`waiting_on = 'tax_identity_missing'`). Above zero, Home asks for them (setup row `invoice`). */
  invoicesWaiting?: number
}

export const NO_SETUP: SetupFacts = {
  role: 'viewer',
  personal: false,
  solo: false,
  experience: 'team',
  oneHolder: false,
  textsPending: false,
  org: '',
  tierGranted: 'T0',
  kybLatest: null,
  profileDone: true,
  hasData: true,
  hasCommitments: true,
  payoutDone: true,
  signed: [],
  buyer: null,
  holders: { sign: [], buy: [] },
  seats: [],
}

/** The organisation's active members, names and roles only — never an email, a user's other
 *  seats or anything else (answer 5). STAFF-SHAPED, THE TENANT FILTER FIRST: `auth.member` ×
 *  `auth.user` are the bootstrap tables a customer session cannot read for its colleagues
 *  (the `authorityHoldersOf` pattern, lib/queries/auth/authority.ts). */
export async function seatNamesOf(tenantId: string): Promise<{ name: string; role: Role }[]> {
  const found = await readBootstrap('auth.member seat names', () =>
    asStaff(null, (tx) =>
      sqlRows<{ name: string; role: string }>(
        tx,
        raw`select u.name, m.role
              from auth.member m
              join auth."user" u on u.id = m.user_id
             where m.organization_id = ${tenantId}::uuid
               and u.status = 'active'
             order by u.name nulls last, m.created_at`,
      ),
    ),
  )
  return (found ?? []).filter((r): r is { name: string; role: CustomerRole } => (CUSTOMER_ROLES as readonly string[]).includes(r.role))
}

/** Everything the setup rows need, for this seat's organisation. Each read is its own; a read
 *  that fails leaves its row "done" rather than inventing a step (the list may be short, never
 *  wrong — `partial` already says so for the sources). */
export async function fetchSetupFacts(ctx: TenantContext, session: AppSession, eligibility: EligibilityStatus | null, ingest: IngestHealth | null): Promise<SetupFacts> {
  const personal = accountKindOf(ctx) === 'personal'
  const solo = isSolo(ctx)
  const [tenant, checks, holders, seats, commitments, sources, invoicesWaiting] = await Promise.all([
    tenantById(ctx.tenantId),
    kybChecksForApplicant(ctx.tenantId),
    authorityHoldersOf(ctx.tenantId),
    seatNamesOf(ctx.tenantId),
    countCommitments(ctx).catch(() => 1),
    ingest ? Promise.resolve(ingest.sources) : ingestHealth(ctx).then((h) => h.sources, () => 1),
    // A read that fails asks for nothing: invoicesWaitingOn logs and says 0 (readOrNull), no step is invented.
    invoicesWaitingOn(ctx.tenantId),
  ])
  const state = await onboardingState(tenant)
  const people = new Set([...holders.sign, ...holders.buy].map((h) => h.userId))
  const oneHolder = solo || personal || (people.size === 1 && holders.sign.length > 0 && holders.buy.length > 0)
  const latest = checks[0] ?? null
  return {
    role: ctx.role,
    personal,
    solo,
    // Live departments are counted with the seat (`membershipsOf`, Stage 3).
    experience: experienceOf({ accountKind: accountKindOf(ctx), activeMembers: ctx.activeMembers, departments: ctx.departments ?? 0 }),
    oneHolder,
    textsPending: personal && !personalTextsSignable(ctx),
    org: session.organizationName ?? '',
    tierGranted: ctx.kybTier,
    kybLatest: latest ? { tier: latest.tierRequested, status: latest.status } : null,
    // An unreadable organisation row is not an unfinished profile: say nothing, invent no step.
    profileDone: tenant ? state.profile : true,
    hasData: commitments > 0 || sources > 0,
    hasCommitments: commitments > 0,
    payoutDone: tenant ? state.payout : true,
    signed: [...state.signedKinds],
    buyer: eligibility
      ? { providerAccount: eligibility.hasProviderAccount, paymentMethod: eligibility.paymentMethodVerified, mirrorAck: eligibility.mirrorAckSigned, nda: eligibility.ndaAccepted }
      : null,
    holders: { sign: holders.sign.map((h) => h.name), buy: holders.buy.map((h) => h.name) },
    seats,
    invoicesWaiting,
  }
}

/* ── the composer (pure) ────────────────────────────────────────────────────────────────── */

type Setup = Extract<WorkRow, { kind: 'setup' }>
type Gate = 'sell' | 'buy' | null

const TIER_RANK: Record<KybTier, number> = { T0: 0, T1: 1, T2: 2, T3: 3 }
const maxTier = (a: KybTier, b: KybTier | null): KybTier => (b !== null && TIER_RANK[b] > TIER_RANK[a] ? b : a)

/** The names of the people who hold a verb: its role holders, and — for a verb a grant carries —
 *  the grant holders (`authorityHoldersOf` lists officers and, from W2-L1, owners with a grant). */
export function holdersOf(p: Permission, s: Pick<SetupFacts, 'seats' | 'holders'>): string[] {
  const names = s.seats.filter((x) => PERMS[x.role].includes(p)).map((x) => x.name)
  if (GRANT_PERMS.sign.includes(p)) names.push(...s.holders.sign)
  if (GRANT_PERMS.buy.includes(p)) names.push(...s.holders.buy)
  return [...new Set(names)]
}

/** The organisation's goals: does it sell, does it buy, and what verification does it need. */
export function goalsOf(s: SetupFacts): { sells: boolean; buys: boolean; need: KybTier | null; wording: 'sell' | 'buy' | 'either' | 'charts' } {
  const requested = s.kybLatest?.tier ?? null
  const reached = maxTier(s.tierGranted, requested)
  if (s.textsPending) return { sells: false, buys: false, need: 'T1', wording: 'charts' }
  if (s.oneHolder) {
    const sells = TIER_RANK[reached] >= 2
    const buys = TIER_RANK[reached] >= 1
    return { sells, buys, need: sells ? 'T2' : 'T1', wording: sells ? 'sell' : buys ? 'buy' : 'either' }
  }
  const sells = s.holders.sign.length > 0
  const buys = s.holders.buy.length > 0
  if (sells) return { sells, buys, need: 'T2', wording: 'sell' }
  if (buys) return { sells, buys, need: 'T1', wording: 'buy' }
  if (requested !== null && TIER_RANK[requested] >= 1) return { sells, buys, need: requested, wording: 'either' }
  return { sells, buys, need: null, wording: 'either' }
}

/** The order rows read in, within "mine" and within "waiting on someone else". */
const KIND_ORDER = [
  'funding', 'buyer_confirm', 'quotes', 'document', 'quote_request', 'amber_hold', 'urgent_alerts', 'verify', 'terms', 'terms_check',
  'lease_review', 'draft', 'sell', 'capacity', 'alerts', 'stale_sources', 'setup',
] as const
type OrderKey = (typeof KIND_ORDER)[number]

function orderKey(r: WorkRow): OrderKey {
  switch (r.kind) {
    case 'inbox':
      return r.item.kind
    case 'alerts':
      return r.group.urgent ? 'urgent_alerts' : 'alerts'
    case 'setup':
    case 'setup_more':
      return 'setup'
    default:
      return r.kind
  }
}

const SETUP_ORDER: readonly SetupKey[] = ['company', 'invoice', 'people', 'verification', 'data', 'payout', 'finality', 'provider_account', 'payment_method', 'mirror_ack', 'nda', 'agreements']

function compareAt(a: string | null, b: string | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a < b ? -1 : 1
}

/** Pure. The rows this seat is shown, mine first, each group in the table's order, oldest first
 *  inside a kind. `may` is the seat's `can()`. */
export function composeWork(src: InboxSources, setup: SetupFacts, may: (p: Permission) => boolean): WorkRow[] {
  const out: WorkRow[] = []

  // The inbox's items — every one already filtered on the seat's verb. Alerts are grouped below;
  // eligibility gaps are replaced by the setup rows.
  const items = composeInbox(src, may)
  const stale = items.some((i) => i.kind === 'stale_sources')
  // Walk loop 3: a commitment whose `terms` row reads "Put it on offer" and that already has a Sell
  // row below says it once — the Sell row.
  const sellRows = new Set(may('listing.create') ? (src.sellCandidates ?? []).map((c) => c.commitmentId) : [])
  for (const item of items) {
    if (item.kind === 'alert' || item.kind === 'eligibility') continue
    if (item.kind === 'terms' && item.sellable && sellRows.has(item.commitmentId)) continue
    // A signed low-price statement waits on compliance, not on anyone here.
    const mine = !(item.kind === 'amber_hold' && item.distressSigned)
    out.push({ kind: 'inbox', item, key: item.key, mine, at: item.at })
  }

  // Terms checks (D8, J34): ask/returned are the commitment keeper's; waiting is ours. A
  // commitment with a term not entered yet asks nothing: its row is `terms` (B1-S N-5, 0206).
  const notEntered = new Set((src.termsPending ?? []).map((t) => t.commitmentId))
  const checked = new Set<string>()
  for (const c of src.termsChecks ?? []) {
    if (notEntered.has(c.commitmentId)) continue
    const keeper = may('register.commitment.write')
    if (c.state !== 'waiting' && !keeper) continue
    if (c.state === 'waiting' && !keeper && !may('listing.create')) continue
    checked.add(c.commitmentId)
    out.push({
      kind: 'terms_check', key: `terms_check:${c.commitmentId}`, mine: c.state !== 'waiting', at: null,
      commitmentId: c.commitmentId, label: c.label, state: c.state, ...(c.reason ? { reason: c.reason } : {}),
    })
  }

  // Sell (R15): a seller's likely-unused commitment with nothing on the market yet. A terms-check
  // row for the same commitment takes its place.
  const selling = new Set<string>()
  if (may('listing.create')) {
    for (const c of src.sellCandidates ?? []) {
      if (checked.has(c.commitmentId)) continue
      selling.add(c.commitmentId)
      out.push({ kind: 'sell', key: `sell:${c.commitmentId}`, mine: true, at: null, commitmentId: c.commitmentId, label: c.label, daysRemaining: c.daysRemaining, ...(c.fresh ? { fresh: true } : {}) })
    }
  }

  // Accounting checks (J35): a finance seat's row only; an owner reviews beside the export.
  const reviews = src.leaseReviews ?? []
  if (setup.role === 'finance' && may('register.lease.review') && reviews.length > 0) {
    out.push({ kind: 'lease_review', key: 'lease_review', mine: true, at: null, count: reviews.length })
  }

  // Alerts, one row per commitment or subject. The data-sources group says what the stale-sources
  // row says, and a Sell row says what its commitment's group says: each keeps one row.
  if (may('register.alert.prefs')) {
    const groups = groupOpen(
      (src.alerts ?? []).map((a) => ({
        id: a.alertId, alertType: a.alertType, commitmentId: a.commitmentId, commitmentLabel: a.commitmentLabel,
        severity: a.severity, firedAt: a.firedAt, suppressedReason: null, acknowledgedAt: null,
      })),
    )
    for (const g of groups) {
      if (stale && g.key === 'subject:sources') continue
      if (selling.has(g.key) || checked.has(g.key)) continue
      out.push({ kind: 'alerts', key: `alerts:${g.key}`, mine: true, at: g.latest, group: g })
    }
  }

  out.push(...setupRows(setup, may))
  return order(out)
}

/** The setup rows (BUILD-SPEC §3.2 table, DECISIONS-SPEC §3.3 L2), capped at SETUP_CAP mine. */
function setupRows(s: SetupFacts, may: (p: Permission) => boolean): WorkRow[] {
  const goal = goalsOf(s)
  const trades = goal.sells || goal.buys || (s.kybLatest !== null && TIER_RANK[maxTier(s.tierGranted, s.kybLatest.tier)] >= 1)
  const audience = s.personal ? ('personal' as const) : s.solo ? ('solo' as const) : undefined
  const buySide = goal.buys && !s.oneHolder && s.buyer !== null
  const agreementsOpen = !s.textsPending
  const rows: Setup[] = []

  const add = (setup: SetupKey, verb: Permission, gate: Gate, extra: Partial<Setup> = {}) => {
    // A row that gates one side is the reader's only on that side (or for whoever runs the
    // organisation): a buyer officer signs acknowledgements, but finality is the seller's text,
    // and a signing officer's mirror acknowledgement is not theirs to give. Settings asks the
    // same question (`maySignOnSide`, lib/settings/sections.ts), so the two name the same people.
    const side = maySignOnSide(may, gate)
    const mine = may(verb) && side
    const waitingOn = extra.waitingOn ?? 'holder'
    const others = gate === null ? may('settings.members.write') : maySignOnSide(may, gate)
    if (!mine && !others) return
    const r: Setup = {
      kind: 'setup', setup, key: `setup:${setup}`, at: null,
      mine: mine && waitingOn === 'holder',
      href: SETUP_HREF[setup],
      holders: mine || waitingOn === 'compliance' ? [] : holdersOf(verb, s).slice(0, 2),
      waitingOn,
      ...(audience ? { audience } : {}),
      ...extra,
    }
    if (waitingOn === 'compliance') r.href = null
    rows.push(r)
  }

  if (!s.profileDone) add('company', 'settings.org.write', null)

  if (trades && s.holders.sign.length === 0 && s.holders.buy.length === 0) add('people', 'settings.members.write', null)

  if (goal.need !== null && !kybAtLeast(s.tierGranted, goal.need)) {
    const pending = s.kybLatest !== null && s.kybLatest.status === 'pending' && kybAtLeast(s.kybLatest.tier, goal.need)
    const gate: Gate = goal.sells ? 'sell' : goal.buys ? 'buy' : null
    add('verification', 'settings.org.write', gate, { variant: goal.wording, ...(pending ? { waitingOn: 'compliance' as const } : {}) })
  }

  if (isOnePerson(s.experience) && !s.hasCommitments && may('register.commitment.write')) {
    add('data', 'register.commitment.write', null, { variant: 'commitment', href: routes.register.commitmentNew })
  } else if (!s.hasData) {
    if (may('register.source.connect')) add('data', 'register.source.connect', null, { variant: 'connect' })
    else if (may('register.commitment.write')) add('data', 'register.commitment.write', null, { variant: 'commitment', href: routes.register.commitmentNew })
    else add('data', 'register.source.connect', null, { variant: 'connect' })
  }

  if (goal.sells) {
    if (!s.payoutDone) add('payout', 'settings.payout.write', 'sell')
    if (agreementsOpen && !s.signed.includes('finality')) add('finality', 'acknowledgement.sign', 'sell')
  }

  if (buySide && s.buyer) {
    if (!s.buyer.providerAccount) add('provider_account', 'register.source.connect', 'buy')
    if (!s.buyer.paymentMethod) add('payment_method', 'payment_method.write', 'buy')
    if (!s.buyer.mirrorAck) add('mirror_ack', 'acknowledgement.sign', 'buy')
    if (!s.buyer.nda) add('nda', 'nda.accept', 'buy')
  }

  // Round 4 · Part 3 (lane L9): an invoice of ours waits for this organisation's tax details — who keeps the record adds them.
  if ((s.invoicesWaiting ?? 0) > 0) add('invoice', 'settings.org.write', null)

  if (agreementsOpen) {
    const missing = (['telemetry_licence', 'marketing_constraints'] as const).filter((k) => !s.signed.includes(k)).length
    if (missing > 0) add('agreements', 'acknowledgement.sign', null, { count: missing })
  }

  const ordered = [...rows].sort((a, b) => SETUP_ORDER.indexOf(a.setup) - SETUP_ORDER.indexOf(b.setup))
  const mine = ordered.filter((r) => r.mine)
  const shown: WorkRow[] = [...mine.slice(0, SETUP_CAP), ...ordered.filter((r) => !r.mine)]
  if (mine.length > SETUP_CAP) shown.push({ kind: 'setup_more', key: 'setup_more', mine: false, at: null, count: mine.length - SETUP_CAP })
  return shown
}

function order(rows: WorkRow[]): WorkRow[] {
  const rank = (r: WorkRow) => KIND_ORDER.indexOf(orderKey(r))
  // `setup_more` belongs to the mine group, right under the setup rows it continues.
  const group = (r: WorkRow) => (r.mine || r.kind === 'setup_more' ? 0 : 1)
  const setupRank = (r: WorkRow) => (r.kind === 'setup' ? SETUP_ORDER.indexOf(r.setup) : r.kind === 'setup_more' ? SETUP_ORDER.length : 0)
  return [...rows].sort((a, b) => group(a) - group(b) || rank(a) - rank(b) || setupRank(a) - setupRank(b) || compareAt(a.at, b.at))
}

/** THE count: the rows this person can act on now (R14). The bell, Home and `data-work-count`
 *  all read this, and nothing else. */
export function waitingCount(rows: readonly WorkRow[]): number {
  return rows.filter((r) => r.mine).length
}

/* ── one read per request ───────────────────────────────────────────────────────────────── */

export type Work = { rows: WorkRow[]; sources: InboxSources; setup: SetupFacts; partial: boolean }

const EMPTY: Work = { rows: [], sources: NO_SOURCES, setup: NO_SETUP, partial: false }

/** Home's rows and the bell's, read once per request for this person in this organisation. The
 *  session is re-read (`getSession` is itself cached per request) so the cache key stays two
 *  strings; a mismatch — a stale caller — answers nothing rather than another seat's work. */
export const workFor = cache(async (userId: string, tenantId: string): Promise<Work> => {
  const session = await getSession()
  if (!session || session.userId !== userId || session.organizationId !== tenantId || session.orgType !== 'customer') return EMPTY
  const ctx = activeTenant(session)
  if (!ctx) return EMPTY
  const may = (p: Permission) => can(session, p)
  const market = entityViewerOf(session).areas.includes('market')
  const sources = await fetchInboxSources(ctx, { may, market })
  let setup = NO_SETUP
  let partial = sources.partial
  try {
    setup = await fetchSetupFacts(ctx, session, sources.eligibility, sources.ingest)
  } catch {
    partial = true
  }
  return { rows: composeWork(sources, setup, may), sources, setup, partial }
})

export const loadWork = (s: AppSession, t: TenantContext): Promise<Work> => workFor(s.userId, t.tenantId)
