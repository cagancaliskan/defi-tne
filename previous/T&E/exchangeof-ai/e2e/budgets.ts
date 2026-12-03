/* THE BUDGET REGISTRY (Wave 7 "hold the line", 26 Sep 2026; w7-hold-line.md §3, BUILD-SPEC-W3-7 §7,
   V25, V26).

   Plain data plus small pure helpers: every page and sheet the product serves, the template it is
   measured against (T1–T6, document, examiner), the seats that act on it, and the numbers it must
   stay inside. Three things read it:

     · e2e/journeys/budgets.spec.ts — the gate. It opens every row as each of its seats, at
       1440×810 and 390×760, in en and tr, measures what the reader sees (e2e/fixtures/measure.ts)
       and fails on any page over its budget, over the whole-app totals, or showing a banned word;
     · tests/perimeter/page-census.test.ts — the census: `pages − additions ≤ PAGE_CEILING`,
       `additions ≤ ADDITIONS_MAX`, and every page and sheet `e2e/routes.ts` emits has a row;
     · scripts/sweep.ts (`pnpm sweep`) — the founder's screenshots, with the same numbers.

   It imports `e2e/routes.ts` and `lib/auth/roles.ts` and never Playwright or a database module, so
   vitest and the e2e runner both load it.

   WHAT "CANNOT GROW BACK" MEANS HERE. A page is held to its template's formula (`TEMPLATE_BUDGETS`,
   plan §10). A row may TIGHTEN its template with the page's own contract numbers (`set`, checked at
   load: a `set` that loosens anything throws), and may LOOSEN it only through `override`, which
   cites a decision — at most `OVERRIDE_MAX` rows in the whole product (six at W7). What W7 measured and did not fix is a
   `BUDGET_DEBT` row (≤ 8, each with its docs/debt-register.md line), and a debt row that is no
   longer needed fails the gate until it is deleted. A row the gate seed gives no id cannot be
   opened at all: its `BUDGET_DEBT` row is the `unmeasured` kind, reported and never asserted, and
   never stale (it goes by hand when the seed gains the row). The whole-app totals only go down
   (`TOTALS`): a ceiling is never raised without a founder line in its comment.

   A NEW PAGE OR SHEET GETS A ROW FIRST. The census and sheets-swept tests fail until it has one.
   Keys are copied from e2e/routes.ts (W7 never invents one): the foot of this file throws at load
   on a key that is not emitted, is retired, or has the wrong kind for its census. */
import { ROLES_BY_ORG_TYPE, type Role } from '../lib/auth/roles'
import { DEFAULT_SEATS, ROUTES, SCOPED_SEATS, type RouteSpec } from './routes'

// ── templates ────────────────────────────────────────────────────────────────────────

/** DESIGN-DIRECTION §3: T1 work list · T2 table page · T3 record · T4 flow · T5 settings ·
 *  T6 card · document · X5 examiner. The value is the page root's `data-template`. */
export type Template = 'work-list' | 'table' | 'record' | 'flow' | 'settings' | 'card' | 'document' | 'examiner'

export const TEMPLATES: readonly Template[] = ['work-list', 'table', 'record', 'flow', 'settings', 'card', 'document', 'examiner']

/** Where the thing the page exists for must sit (measure.ts §Fold; at 390 every limit is the bottom
 *  bar's top, minus the phone's 34 px inset for anything not docked).
 *   · list200  — the `[data-work-list]` starts ≤ 200 px down (1440), and its first row's button ends
 *                inside the first screen;
 *   · table200 — the first table starts ≤ 200 px down (1440), and inside the first screen (390);
 *   · action   — the primary action ends inside the first screen;
 *   · sticky   — the one filled button lies wholly inside the viewport;
 *   · fits     — the document is no taller than the viewport;
 *   · kpi      — `main h1` and the first `.kpi` end ≤ 400 px (1440; BUILD-SPEC-W3-7 §7.1 P09 "value
 *                above 400 px"), inside the first screen at 390;
 *   · title    — the h1 (a sheet's title) ends inside the first screen. */
export type Fold = 'list200' | 'table200' | 'action' | 'sticky' | 'fits' | 'kpi' | 'title'

/** How controls are budgeted on the first screen (measure.ts §Control).
 *   · rows       — T1: controls ≤ Σ row allowance (1 a row; 2 on an `alerts` row) + extra;
 *   · table      — T2: ≤ `outside` controls outside rows, ≤ `perRow` actions a row (the row's opener,
 *                  its first link, is the row and not an action), ≤ `rows` rows in the first screen;
 *   · beforeFold — T3: ≤ max controls above the first `[data-fold]`;
 *   · max        — T4, T6, document: ≤ max controls on the first screen (T4: the legal act excluded;
 *                  document: before the body, its first h2);
 *   · column     — T5: ≤ max controls in the content column (`[data-settings-layout] > section`,
 *                  else the whole scope), and ≤ perRow actions a row;
 *   · null       — not budgeted (examiner, and a named override). */
export type Controls =
  | { kind: 'rows'; extra: number }
  | { kind: 'table'; outside: number; perRow: number; rows: number }
  | { kind: 'beforeFold'; max: number }
  | { kind: 'max'; max: number }
  | { kind: 'column'; max: number; perRow: number }
  | null

export type Budget = {
  controls: Controls
  /** Filled buttons (`[data-slot="button"][data-variant="default"]`) in the scope — and in the
   *  signed-out header too when `header` (T6: "Request access" is the page's one filled button).
   *  `exactly`: the count must equal `max`, except that `orReason` accepts 0 when the scope draws
   *  its next-step or nothing-to-do sentence (`[data-sheet-next]`, `[data-sheet-nothing]`). */
  filled: { max: number; exactly: boolean; orReason: boolean; header: boolean }
  /** `[data-state-chip]`: per row, on the whole scope, and before the first fold (T3). */
  chips: { perRow: number | null; page: number | null; beforeFold: number | null }
  /** `[data-stat-tile]`, and those reading zero or "—". Infinity on examiner pages (zeros kept). */
  boxes: number
  zeroBoxes: number
  /** `chart-routes`: ≤ 1 chart, and only on a key `CHART_ROUTES` lists (plan rule 8). */
  charts: 'none' | 'chart-routes'
  figuresBeforeFold: number | null
  /** English prose words on the first screen (measure.ts §Prose); null = exempt. */
  prose: number | null
  /** T3: only the prose above the primary action counts ("≤ 60 before the action"). */
  proseBeforeAction: boolean
  /** Visible `thead` cells of each table; null = not budgeted. `COLUMN_SIX` lifts 5 to 6. */
  columns: number | null
  /** Visible `tbody` rows of each table in the first screen; null = not budgeted. */
  rows: number | null
  fold: Fold
  /** `none`: no tab strip; `none-above-list`: none above the work list (T1); `one-level`: ≤ 1 tab
   *  level. A tab never carries a digit, whatever the template (rule 9). */
  tabs: 'none' | 'none-above-list' | 'one-level'
  /** The snake_case / UUID / hash check applies (examiner and document are exempt, X5). */
  codes: boolean
  /** Controls inside `[data-legal-act]` are not counted (T3, T4: the act has its own shape, X1). */
  legalExcluded: boolean
}

/** A partial budget: `filled` and `chips` merge one level deep, everything else replaces. */
export type BudgetPatch = Partial<Omit<Budget, 'filled' | 'chips'>> & {
  filled?: Partial<Budget['filled']>
  chips?: Partial<Budget['chips']>
}

const NO_CHIPS = { perRow: 0, page: 0, beforeFold: null } as const

/** Plan §10, measured as w7-hold-line.md §4 defines — the table verbatim. */
export const TEMPLATE_BUDGETS: Readonly<Record<Template, Budget>> = {
  'work-list': {
    controls: { kind: 'rows', extra: 2 },
    filled: { max: 1, exactly: false, orReason: false, header: false },
    chips: { perRow: 1, page: null, beforeFold: null },
    boxes: 0, zeroBoxes: 0, charts: 'none', figuresBeforeFold: null,
    prose: 25, proseBeforeAction: false, columns: null, rows: null,
    fold: 'list200', tabs: 'none-above-list', codes: true, legalExcluded: false,
  },
  table: {
    controls: { kind: 'table', outside: 6, perRow: 1, rows: 10 },
    filled: { max: 1, exactly: false, orReason: false, header: false },
    chips: { perRow: 1, page: null, beforeFold: null },
    boxes: 0, zeroBoxes: 0, charts: 'chart-routes', figuresBeforeFold: null,
    prose: 20, proseBeforeAction: false, columns: 5, rows: 10,
    fold: 'action', tabs: 'one-level', codes: true, legalExcluded: false,
  },
  record: {
    controls: { kind: 'beforeFold', max: 8 },
    filled: { max: 1, exactly: true, orReason: true, header: false },
    chips: { perRow: null, page: null, beforeFold: 1 },
    boxes: 0, zeroBoxes: 0, charts: 'chart-routes', figuresBeforeFold: 3,
    prose: 60, proseBeforeAction: true, columns: null, rows: null,
    fold: 'action', tabs: 'one-level', codes: true, legalExcluded: true,
  },
  flow: {
    controls: { kind: 'max', max: 12 },
    filled: { max: 1, exactly: true, orReason: false, header: false },
    chips: NO_CHIPS,
    boxes: 0, zeroBoxes: 0, charts: 'none', figuresBeforeFold: null,
    prose: 60, proseBeforeAction: false, columns: null, rows: null,
    fold: 'sticky', tabs: 'none', codes: true, legalExcluded: true,
  },
  settings: {
    controls: { kind: 'column', max: 12, perRow: 1 },
    filled: { max: 1, exactly: false, orReason: false, header: false },
    chips: { perRow: 1, page: null, beforeFold: null },
    boxes: 0, zeroBoxes: 0, charts: 'none', figuresBeforeFold: null,
    prose: 40, proseBeforeAction: false, columns: 4, rows: null,
    fold: 'action', tabs: 'one-level', codes: true, legalExcluded: false,
  },
  card: {
    controls: { kind: 'max', max: 5 },
    filled: { max: 1, exactly: true, orReason: false, header: true },
    chips: NO_CHIPS,
    boxes: 0, zeroBoxes: 0, charts: 'chart-routes', figuresBeforeFold: null,
    prose: 30, proseBeforeAction: false, columns: 3, rows: null,
    fold: 'fits', tabs: 'none', codes: true, legalExcluded: false,
  },
  document: {
    controls: { kind: 'max', max: 5 },
    filled: { max: 1, exactly: false, orReason: false, header: false },
    chips: NO_CHIPS,
    boxes: 0, zeroBoxes: 0, charts: 'none', figuresBeforeFold: null,
    prose: null, proseBeforeAction: false, columns: null, rows: null,
    fold: 'title', tabs: 'none', codes: false, legalExcluded: false,
  },
  examiner: {
    controls: null,
    filled: { max: 1, exactly: false, orReason: false, header: false },
    chips: { perRow: 1, page: null, beforeFold: null },
    boxes: Infinity, zeroBoxes: Infinity, charts: 'none', figuresBeforeFold: null,
    prose: 25, proseBeforeAction: false, columns: 6, rows: null,
    fold: 'title', tabs: 'one-level', codes: false, legalExcluded: false,
  },
}

// ── seats ────────────────────────────────────────────────────────────────────────────

/** Who a row is measured as. A role seat is `DEFAULT_SEATS[role]`, or `SCOPED_SEATS[scope][role]`
 *  when the row's spec is tenant-scoped. */
export type Seat =
  | { role: Role }
  /** The seeded one-person company (Zeynep Arslan, Bosphorus Yazılım; db/seed/demo-set.ts): an
   *  owner holding sign + buy. */
  | { solo: true }
  /** A personal account (texts pending), made by e2e/fixtures/personal.ts `createPersonal` in
   *  budgets.spec's beforeAll and removed in its afterAll; `sweepPersonalEmail(locale)`. */
  | { personal: true }
  | { signedOut: true }

/** w7-hold-line.md §11's seat codes. */
export const SEATS = {
  OUT: { signedOut: true },
  OWN: { role: 'owner' },
  SO: { role: 'signing_officer' },
  /** Round 3 · Stage 3: Northwind's seller is its Trader (sells and buys), so the Northwind-scoped
   *  rows the Seller measured are the Trader's. */
  TRD: { role: 'trader' },
  FO: { role: 'finops' },
  FIN: { role: 'finance' },
  ENG: { role: 'engineer' },
  BO: { role: 'buyer_officer' },
  SOLO: { solo: true },
  PERS: { personal: true },
  DESK: { role: 'desk' },
  DL: { role: 'desk_lead' },
  COMP: { role: 'compliance' },
  HC: { role: 'head_compliance' },
  OPS: { role: 'ops_admin' },
  CEO: { role: 'officer_ceo' },
  OFIN: { role: 'officer_fin' },
  IA: { role: 'index_admin' },
  OM: { role: 'oversight_member' },
  OI: { role: 'oversight_independent' },
  AO: { role: 'account_owner' },
  REG: { role: 'reader' },
} as const satisfies Record<string, Seat>

export type SeatCode = keyof typeof SEATS

/** A seat, optionally with a query of its own (the Market's buyer on one instrument). */
export type SeatRef = SeatCode | { seat: SeatCode; query: Record<string, string> }

export const SOLO_EMAIL = 'bosphorus-owner@bosphorus.example'

export function seatCode(ref: SeatRef): SeatCode {
  return typeof ref === 'string' ? ref : ref.seat
}

export function seatQuery(ref: SeatRef): Record<string, string> | undefined {
  return typeof ref === 'string' ? undefined : ref.query
}

/** A customer seat draws the customer menu (≤ 5); every other signed-in seat a staff rail (≤ 6). */
export function isCustomerSeat(code: SeatCode): boolean {
  const s: Seat = SEATS[code]
  if ('solo' in s || 'personal' in s) return true
  if ('signedOut' in s) return false
  return (ROLES_BY_ORG_TYPE.customer as readonly string[]).includes(s.role)
}

/** The seeded address a seat signs in with; null for a signed-out seat. The personal address is
 *  per locale and is the caller's (it needs the fixture), so it is passed in. */
export function seatEmail(code: SeatCode, spec: RouteSpec, personal: string): string | null {
  const s: Seat = SEATS[code]
  if ('signedOut' in s) return null
  if ('solo' in s) return SOLO_EMAIL
  if ('personal' in s) return personal
  const email = spec.scope ? SCOPED_SEATS[spec.scope]?.[s.role] : DEFAULT_SEATS[s.role]
  if (!email) throw new Error(`e2e/budgets: no seeded ${s.role} seat for ${spec.key}${spec.scope ? ` (scope ${spec.scope})` : ''}`)
  return email
}

// ── the rows ─────────────────────────────────────────────────────────────────────────

/** `page` and `addition` are counted by the census and summed into the totals; `exempt` is
 *  neither (a forwarder, a non-production page); `sheet` is a sheet variant (or the bell);
 *  `state` is a query state of a counted page (a tab, a mode, a seat's own query) measured on its
 *  own contract but never counted or summed — so a page is never counted twice. */
export type Census = 'page' | 'addition' | 'exempt' | 'sheet' | 'state'

export type PageBudget = {
  /** `P10` — stable across route renames; the report prints it. */
  id: string
  /** An e2e/routes.ts key (page or variant). */
  key: string
  template: Template
  /** Measured in this order; `seats[0]` is the PRIMARY seat, the only one the totals sum. */
  seats: SeatRef[]
  /** Appended to the resolved path for every seat. */
  query?: Record<string, string>
  /** Where a page is measured: `main`, or the open `[data-slot="sheet-content"]`. Defaults to
   *  `sheet` for census `sheet`, `main` otherwise (Settings' inline edit is a `sheet` variant
   *  drawn in the page). */
  scope?: 'main' | 'sheet'
  /** A sheet that is not a URL (the bell): opened by clicking this selector on the page. */
  open?: { click: string }
  /** The internal path the browser must END on (a page that redirects the seat, e.g. the waitlist
   *  sending a signed-out reader to sign in), measured there. */
  lands?: string
  /** The page's own fold, where its contract differs from its template's (A7 §11). */
  fold?: Fold
  /** The page's own fold at 390×760, where its phone contract differs from its laptop one (a form
   *  that fits 1440×810 whole and scrolls on a phone). `findings()` reads it at 390 in place of
   *  the budget's fold; a row that has one carries its `decision`. */
  phoneFold?: Fold
  /** The page's own contract numbers, EQUAL OR TIGHTER than the template (checked at load). */
  set?: BudgetPatch
  /** LOOSER than the template, with the decision that allows it. At most `OVERRIDE_MAX` rows. */
  override?: BudgetPatch & { why: string }
  census: Census
  /** Additions, forwarders and overrides: the decision that made them. */
  decision?: string
}

/** Page census (V25): the plan's 42 rows, one slot of slack.
 *  45 since 9 Oct 2026 — founder line, 9 Oct 2026: "charts reachable in ≤2 clicks" (Round 3 plan,
 *  Part 1 and Part 5): `/series` (Prices, P09l) and `/contact` (P09c, Round 3 · Stage 6).
 *  47 since 12 Oct 2026 — founder line, 11 Oct 2026 (the Round 4 plan's approval: "the page ceiling
 *  45 → 47 (prices pages, Part 2)"; "the weekly prices email is built now"): `/subscribe/[token]`
 *  (P07s) and `/unsubscribe/[token]` (P07u).
 *  51 since 12 Oct 2026 — founder line, 11 Oct 2026 (the same approval; Round 4 · Part 3, F3): the four
 *  legal pages, `/legal/{privacy,terms,cookies,kvkk}` (P08p, P08t, P08c, P08k; CONNECT LIST row 38). */
export const PAGE_CEILING = 51
/** Named additions (V25): /mfa, /account/security, /account/confirm, /index/series/[id]. */
export const ADDITIONS_MAX = 4
/** Rows allowed a looser `override` (w7-hold-line.md §3: six).
 *  9 since 12 Oct 2026 — orchestrator, pending the founder's line (Round 4 · Part 2, W2b, L-GATE):
 *  two founder-approved features measured past their template on the slot-6 report run. The sign-in
 *  card's "Use a passkey" (founder Q4, passkeys built: "the sign-in button") is a sixth control on the
 *  T6 card, measured twice — P02 itself and P04, the waitlist page a signed-out reader lands on
 *  sign-in from; and the Departments experience's chip row on Reports (the Round 4 plan, Part 2:
 *  "department chip on Commitments, Spend, Reports", debt register #84) is a seventh control outside
 *  the rows and pushes the table 41 px past 200 px at 1440 — P16d, Finance at Anadolu Enerji, while
 *  P16 keeps the team experience at the template's numbers. Each of the three cites its decision. */
export const OVERRIDE_MAX = 9

/** Plan rule 8's chart places (BUILD-SPEC-W3-7 §6): Commitments, a commitment, /series/[id], the
 *  Market activity sheet and the index series page. `home` since 16 Oct 2026 (the landing rebuild,
 *  part 1c; the founder's openhome-literal first screen): the hero's figure — since part 1d the same day
 *  the price index as a full-bleed price chart a candlestick chart of the sample index, one canvas
 *  (components/landing/index-chart.tsx; the LED matrix, `unlumen/matrix` #24868, was retired for
 *  lagging the first scroll) — the landing's one chart; no tile below it draws another. */
export const CHART_ROUTES: ReadonlySet<string> = new Set([
  'register.commitments', 'register.commitment', 'series', 'market.root#sheet:activity', 'index.series', 'home',
])

/** Stop 2's Q1 (a chart on Spend?) — the default built is no chart. */
export const SPEND_CHART = false

/** Tables allowed their sixth column (cap 6), each with why. */
export const COLUMN_SIX: readonly { key: string; why: string }[] = [
  { key: 'admin.audit', why: 'examiner chain: when · who · action · resource · hash · previous hash' },
]

const A = (seat: SeatCode, query: Record<string, string>): SeatRef => ({ seat, query })

export const PAGE_BUDGETS: readonly PageBudget[] = [
  // ── public and sign-in (T6 card; the sign-up form is a T4 flow) ────────────────────────
  { id: 'P01', key: 'home', template: 'card', seats: ['OUT'], census: 'page', fold: 'title',
    override: {
      prose: 60,
      why: 'w7-hold-line.md §10: the front door is the one T6 allowed 60 words (BUILD-SPEC-W3-7 §7.1 P01); Round 3 · Stage 10 (D1): the landing page is longer than one screen, so the hero is measured as the first screen (fold: its h1 ends inside it, not `fits`). Round 4 (D4): the "how it works" steps are words, so the page holds no chip and T6\'s none stands',
    },
    decision: 'founder, 10 Oct 2026: landing plan approved as planned (D1). The first screen is the hero; the sections below it are governed by e2e/journeys/landing.spec.ts, not by the template formula' },
  { id: 'P02', key: 'auth.login', template: 'card', seats: ['OUT'], census: 'page',
    override: { controls: { kind: 'max', max: 6 },
      why: 'founder Q4 (Round 4 plan, Part 2: passkeys built — "the sign-in button"): under the form, a muted "or" and one outline "Use a passkey", drawn wherever the browser can run the ceremony — a sixth control beside email, password, Show, "Forgotten your password?" and Sign in (slot-6 report, 12 Oct 2026: 6 > 5). OVERRIDE_MAX 9, orchestrator, pending the founder\'s line' } },
  { id: 'P03', key: 'auth.signup', template: 'flow', seats: ['OUT'], census: 'page', fold: 'fits',
    set: { prose: 30 },
    decision: 'BUILD-SPEC-W3-7 §7.1 P02–P07: sign-up is T4 (≤ 12 controls). It fits 1440×810 and 390×760 whole; founder, Round 4 (D3: the one-screen phone sign-up)' },
  { id: 'P04', key: 'auth.waitlist', template: 'card', seats: ['OUT'], census: 'page', lands: '/login',
    override: { controls: { kind: 'max', max: 6 },
      why: 'measured on the sign-in card (lands: /login), so it carries P02\'s decision: founder Q4\'s "Use a passkey" is the card\'s sixth control. Not a control of the waitlist page\'s own (slot-6 report, 12 Oct 2026: the page draws nothing new; the passkey button is LoginForm\'s). OVERRIDE_MAX 9, orchestrator, pending the founder\'s line' },
    decision: 'w7-hold-line.md §11.1: a signed-out reader lands on sign-in and is measured there' },
  { id: 'P05', key: 'auth.invite', template: 'card', seats: ['OUT'], census: 'page', set: { filled: { exactly: false } } },
  { id: 'P06', key: 'auth.forgot', template: 'card', seats: ['OUT'], census: 'page' },
  { id: 'P07', key: 'auth.reset', template: 'card', seats: ['OUT'], census: 'page', set: { filled: { exactly: false } } },
  { id: 'P07v', key: 'auth.verifyEmail', template: 'card', seats: ['OUT'], census: 'page',
    decision: 'founder decision 29 Sep 2026 (option A; SEC-L2): the email confirmation link — one sentence, one button; the census slot of slack' },
  { id: 'P07s', key: 'auth.subscribe', template: 'card', seats: ['OUT'], census: 'page',
    decision: 'founder line, 11 Oct 2026 (Round 4 plan, Part 2: the weekly prices email is built now; PAGE_CEILING 45 → 47): the double opt-in link — one sentence, one button' },
  { id: 'P07u', key: 'auth.unsubscribe', template: 'card', seats: ['OUT'], census: 'page',
    decision: 'founder line, 11 Oct 2026 (Round 4 plan, Part 2: the weekly prices email is built now; PAGE_CEILING 45 → 47): every weekly mail\'s stop link — one sentence, one button' },
  { id: 'P08', key: 'method', template: 'document', seats: ['OUT'], census: 'page' },
  // Round 4 · Part 3 · Stage A (lane L11): the four legal texts, on /method's frame (the document template).
  { id: 'P08p', key: 'legal.privacy', template: 'document', seats: ['OUT'], census: 'page',
    decision: 'founder line, 11 Oct 2026 (Round 4 plan, Part 3, F3: the legal pages; PAGE_CEILING 47 -> 51): the privacy notice, counsel sections marked pending' },
  { id: 'P08t', key: 'legal.terms', template: 'document', seats: ['OUT'], census: 'page',
    decision: 'founder line, 11 Oct 2026 (Round 4 plan, Part 3, F3: the legal pages; PAGE_CEILING 47 -> 51): the terms of use, counsel sections marked pending' },
  { id: 'P08c', key: 'legal.cookies', template: 'document', seats: ['OUT'], census: 'page',
    decision: 'founder line, 11 Oct 2026 (Round 4 plan, Part 3, F3: the legal pages; PAGE_CEILING 47 -> 51): the cookie notice, the consent section marked pending' },
  { id: 'P08k', key: 'legal.kvkk', template: 'document', seats: ['OUT'], census: 'page',
    decision: 'founder line, 11 Oct 2026 (Round 4 plan, Part 3, F3: the legal pages; PAGE_CEILING 47 -> 51): the KVKK notice, counsel sections marked pending' },
  { id: 'P09', key: 'series', template: 'card', seats: ['OUT', 'BO'], census: 'page', fold: 'kpi',
    set: { filled: { exactly: false } },
    override: { prose: 40, why: 'BUILD-SPEC-W3-7 §7.1 P09: the refused branch (A4 §6.6) reads ≤ 40 words' } },
  { id: 'P09t', key: 'series', template: 'card', seats: ['BO'], query: { chart: 'technical' }, census: 'state', fold: 'kpi',
    set: { filled: { exactly: false } },
    override: { controls: { kind: 'max', max: 27 }, why: 'X4 + D8: the labelled Technical toolbar (Draw · Indicators · Compare · Scale · 5 ranges · Export · mode), BUILD-SPEC-W3-7 §7.1 P09; 27 is the count measured with the Draw and Panels rails closed (Round 4 · Part 1, slot 2: 27 > 14)' } },
  { id: 'P09l', key: 'prices', template: 'table', seats: ['OUT', 'SO', 'BO'], census: 'page',
    set: { charts: 'none' },
    decision: 'founder line, 9 Oct 2026: "charts reachable in ≤2 clicks" — Prices (`/series`), every seat\'s menu entry; the front door\'s table, each row opening its series' },
  { id: 'P09c', key: 'contact', template: 'flow', seats: ['OUT'], census: 'page', set: { prose: 30 },
    decision: 'Round 3 plan Part 5a (founder line, 9 Oct 2026, the second page under PAGE_CEILING 45; founder, 10 Oct 2026: providers enrol here): /contact — Contact us, Join the waitlist, For AI providers; one form, one button' },
  { id: 'P09cw', key: 'contact#about:waitlist', template: 'flow', seats: ['OUT'], census: 'state', set: { prose: 30 },
    decision: 'founder line, 9/10 Oct 2026 round 3: /contact?about=waitlist — Join the waitlist, the same page with its own title (a query state, not a page)' },
  { id: 'P09cp', key: 'contact#about:provider', template: 'flow', seats: ['OUT'], census: 'state', set: { prose: 30 },
    decision: 'founder line, 9/10 Oct 2026 round 3: /contact?about=provider — For AI providers, the same page with its own title (a query state, not a page)' },

  // ── Register (customer) ─────────────────────────────────────────────────────────────
  { id: 'P10', key: 'register.root', template: 'work-list', seats: ['OWN', 'SO', 'BO', 'FIN', 'ENG', 'SOLO', 'PERS'], census: 'page' },
  { id: 'P11', key: 'register.commitments', template: 'table', seats: ['OWN'], census: 'page' },
  // Stage 3: the demo set seats no Finance at Northwind; the gate's FinOps (coverage-finops) reads the same view.
  { id: 'P11a', key: 'register.commitments#view:accounting', template: 'table', seats: ['FO', 'SOLO'], census: 'state', fold: 'table200',
    set: { filled: { max: 0 }, columns: 4, charts: 'none' } },
  { id: 'P12', key: 'register.commitment', template: 'record', seats: ['OWN', 'TRD'], census: 'page' },
  { id: 'P12v', key: 'register.commitment#verify', template: 'record', seats: ['TRD'], census: 'state',
    set: { charts: 'none', figuresBeforeFold: 0 },
    override: { controls: { kind: 'max', max: 5 }, fold: 'title', proseBeforeAction: false,
      why: 'plan §4.3 and §8, V26: verify mode is read term by term before Confirm, so the act follows every term (≤ 5 controls: Download, tick, Confirm, Cancel, back)' } },
  { id: 'P13', key: 'register.commitmentNew', template: 'flow', seats: ['FO'], census: 'page', set: { prose: 25 } },
  { id: 'P14', key: 'register.commitmentEdit', template: 'flow', seats: ['FO'], census: 'page', set: { controls: { kind: 'max', max: 12 }, prose: 40 },
    decision: 'Round 4 · Part 1 (plan §4, lane E): with the Order Form inside "More details" the edit still draws 10 controls at 1440 — label, provider, kind, amount, currency, starts, ends, the More details summary, Save, Cancel — so the flow\'s max is 12' },
  { id: 'P14t', key: 'register.commitmentEdit#term', template: 'flow', seats: ['FO'], census: 'state', set: { controls: { kind: 'max', max: 9 }, prose: 40 } },
  { id: 'P15', key: 'register.spend', template: 'table', seats: ['ENG', 'FO'], census: 'page', fold: 'table200',
    set: { filled: { max: 0 }, chips: { perRow: 0 }, columns: 4, charts: 'none' } },
  { id: 'P15p', key: 'register.spend#tab:price', template: 'table', seats: ['FO'], census: 'state', fold: 'table200',
    set: { filled: { max: 0 }, chips: { perRow: 0 }, charts: 'none' } },
  { id: 'P16', key: 'register.reports', template: 'table', seats: ['OWN'], census: 'page', fold: 'table200',
    set: { columns: 4, charts: 'none' } },
  /* Round 4 · Part 2 (debt #84): in the Departments experience the table gets the chip row Commitments
     has (All · Üretim · Ticaret · No department) above it. Finance at Anadolu Enerji reads it, on the
     whole-company reports ("No department", `?dept=none`). */
  { id: 'P16d', key: 'register.reports', template: 'table', seats: [A('FIN', { dept: 'none' })], census: 'state',
    set: { columns: 4, charts: 'none' },
    override: { controls: { kind: 'table', outside: 7, perRow: 1, rows: 10 }, fold: 'action',
      why: 'the Round 4 plan, Part 2 (founder, 11 Oct 2026): "department chip on Commitments, Spend, Reports" (debt #84) — four chips plus Email me weekly, Generate and the page\'s own control are seven outside the rows, and the chip row puts the table 241 px down at 1440 (slot-6 report, 12 Oct 2026: 7 > 6, 41 px past 200 px); the fold falls back to the template\'s (the primary action inside the first screen). Moving the chips into the toolbar row is L-REGISTER\'s, if the founder wants the table back above 200 px. OVERRIDE_MAX 9, orchestrator, pending the founder\'s line' },
    decision: 'debt register #84: the Departments experience on Reports (founder-approved Round 4 plan, Part 2)' },

  // ── Market (customer) ───────────────────────────────────────────────────────────────
  { id: 'P17', key: 'market.root', template: 'table',
    seats: ['SO', A('BO', { i: 'openai_gc' }), A('BO', { i: 'vertex_gsu' }), 'OWN', 'SOLO'], census: 'page', set: { charts: 'none' } },
  { id: 'P17h', key: 'market.root#tab:history', template: 'table', seats: ['OWN'], census: 'state', set: { charts: 'none' } },
  { id: 'P17m', key: 'market.root#tab:money', template: 'table', seats: ['OWN'], census: 'state', set: { charts: 'none' } },
  { id: 'P18', key: 'market.transferNew', template: 'flow', seats: ['SO'], census: 'page' },
  { id: 'P19', key: 'market.document', template: 'document', seats: ['OWN'], census: 'page' },

  // ── Settings (T5; the six sections as A4 §3.2 draws them) ─────────────────────────────
  { id: 'P20', key: 'settings.root', template: 'settings', seats: ['OWN', 'PERS'], census: 'page', set: { filled: { max: 0 } } },
  { id: 'P20c', key: 'settings.root#tab:company', template: 'settings', seats: ['OWN', 'BO'], census: 'state', set: { filled: { max: 0 } } },
  { id: 'P20p', key: 'settings.root#tab:people', template: 'settings', seats: ['OWN', 'SOLO'], census: 'state', set: { filled: { max: 0 } } },
  { id: 'P20n', key: 'settings.root#tab:connections', template: 'settings', seats: ['OWN'], census: 'state', set: { filled: { max: 0 } } },
  { id: 'P20m', key: 'settings.root#tab:payments', template: 'settings', seats: ['OWN', 'BO'], census: 'state', set: { filled: { max: 0 } } },
  { id: 'P20a', key: 'settings.root#tab:agreements', template: 'settings', seats: ['BO'], census: 'state', set: { filled: { max: 0 } } },
  { id: 'P20s', key: 'settings.root#tab:security', template: 'settings', seats: ['OWN'], census: 'state', set: { filled: { max: 0 } } },

  // ── Desk ──────────────────────────────────────────────────────────────────────────────
  { id: 'P21', key: 'desk.root', template: 'work-list', seats: ['DESK', 'DL'], census: 'page', set: { chips: { perRow: 0 }, prose: 12 } },
  { id: 'P22', key: 'desk.transfers', template: 'table', seats: ['DESK'], census: 'page',
    set: { controls: { kind: 'table', outside: 2, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 0, charts: 'none' } },
  { id: 'P23', key: 'desk.deals', template: 'table', seats: ['DL'], census: 'page',
    set: { controls: { kind: 'table', outside: 4, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 0, charts: 'none' } },
  // Round 3 · Stage 6 (lane B): Deals › Enquiries, the /contact messages.
  { id: 'P23e', key: 'desk.deals#tab:enquiries', template: 'table', seats: ['DL'], census: 'state',
    set: { controls: { kind: 'table', outside: 4, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 0, charts: 'none' },
    decision: 'founder line, 9/10 Oct 2026 round 3: the /contact messages, a tab of Deals (Stage 6)' },
  { id: 'P24', key: 'desk.providers', template: 'table', seats: ['DESK'], census: 'page',
    set: { controls: { kind: 'table', outside: 3, perRow: 1, rows: 10 }, prose: 0, charts: 'none' } },
  { id: 'P24p', key: 'desk.providers#tab:people', template: 'table', seats: ['DESK'], census: 'state',
    set: { controls: { kind: 'table', outside: 3, perRow: 1, rows: 10 }, prose: 0, columns: 4, charts: 'none' } },
  { id: 'P25', key: 'desk.rates', template: 'table', seats: ['DL'], census: 'page',
    set: { controls: { kind: 'table', outside: 5, perRow: 0, rows: 10 }, chips: { perRow: 0 }, prose: 0, charts: 'none' } },
  { id: 'P26', key: 'desk.reports', template: 'table', seats: ['CEO', 'OFIN', 'DL'], census: 'page',
    set: { chips: { perRow: 0 }, prose: 12, columns: 3, charts: 'none' },
    override: { controls: { kind: 'table', outside: 6, perRow: 1, rows: 16 }, rows: 16,
      why: 'plan §4.6, Q-F1: the Weekly review is one table of plain-named figures in three short groups (≤ 16 rows)' } },

  // ── Compliance ────────────────────────────────────────────────────────────────────────
  { id: 'P27', key: 'compliance.root', template: 'work-list', seats: ['HC', 'COMP'], census: 'page', set: { filled: { max: 0 } } },
  { id: 'P28', key: 'compliance.members', template: 'table', seats: ['HC'], census: 'page',
    set: { controls: { kind: 'table', outside: 4, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 5, charts: 'none' } },
  { id: 'P29', key: 'compliance.records', template: 'examiner', seats: ['HC'], census: 'page',
    set: { controls: { kind: 'max', max: 8 } } },
  /* Round 4 · Part 2 (L-COMPLY): Records › Halts, where a halt past the member notice window carries
     its chip ("Past the member notice window") beside its state — one chip a row at most (examiner). */
  { id: 'P29h', key: 'compliance.records#tab:halts', template: 'examiner', seats: ['HC'], census: 'state',
    decision: 'Round 4 · Part 2: the halts view\'s notice-window chip (CB4 disclosure), measured on its own' },

  // ── Admin ─────────────────────────────────────────────────────────────────────────────
  { id: 'P30', key: 'admin.root', template: 'work-list', seats: ['OPS'], census: 'page' },
  { id: 'P31', key: 'admin.orgs', template: 'table', seats: ['OPS'], census: 'page',
    set: { controls: { kind: 'table', outside: 4, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 15, charts: 'none' },
    decision: 'Round 4 · Part 1: the bootstrap door "Create organisation" is outline; its sheet (S60) holds the one filled submit' },
  { id: 'P31p', key: 'admin.orgs#tab:people', template: 'table', seats: ['OPS'], census: 'state',
    set: { controls: { kind: 'table', outside: 4, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 15, charts: 'none' } },
  { id: 'P32', key: 'admin.rules', template: 'table', seats: ['OPS'], census: 'page',
    set: { controls: { kind: 'table', outside: 3, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 0, charts: 'none' },
    decision: 'Round 4 · Part 1: the bootstrap door "Add instrument rule" is outline; its sheet (S61) holds the one filled submit' },
  { id: 'P33', key: 'admin.audit', template: 'examiner', seats: ['OPS'], census: 'page',
    set: { controls: { kind: 'table', outside: 4, perRow: 2, rows: 10 }, filled: { max: 0 }, prose: 12, columns: 5 } },

  // ── Index ─────────────────────────────────────────────────────────────────────────────
  { id: 'P34', key: 'index.root', template: 'work-list', seats: ['IA', 'OM'], census: 'page' },
  { id: 'P35', key: 'index.seriesList', template: 'table', seats: ['IA'], census: 'page',
    set: { controls: { kind: 'table', outside: 1, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 0, charts: 'none' },
    decision: 'Round 4 · Part 1: the bootstrap door "New series" is outline and the one control outside the rows; its sheet (S62) holds the one filled submit' },
  { id: 'P36', key: 'index.inputs', template: 'table', seats: ['IA'], census: 'page',
    set: { controls: { kind: 'table', outside: 2, perRow: 1, rows: 10 }, filled: { max: 0 }, prose: 0, charts: 'none' } },
  { id: 'P37', key: 'index.rules', template: 'table', seats: ['IA'], census: 'page',
    set: { controls: { kind: 'table', outside: 3, perRow: 1, rows: 10 }, prose: 0, columns: 4, charts: 'none' } },
  { id: 'P38', key: 'index.governance', template: 'table', seats: ['OM', 'OI'], census: 'page', fold: 'title',
    set: { filled: { max: 0 }, chips: { perRow: 0 }, charts: 'none' },
    decision: 'V26: Governance takes A6\'s template, T2 folds (six folds, one status line each)' },

  // ── Provider ──────────────────────────────────────────────────────────────────────────
  { id: 'P39', key: 'provider.root', template: 'work-list', seats: ['AO'], census: 'page', set: { filled: { max: 0 }, chips: { perRow: 0 }, prose: 12 } },
  { id: 'P40', key: 'provider.briefing', template: 'card', seats: ['AO'], census: 'page',
    decision: 'V26: Briefing takes A6\'s template, T6',
    override: { controls: null, filled: { exactly: false }, prose: null, columns: null,
      why: 'BUILD-SPEC-W3-7 §7.1 P40: Briefing is unchanged in W6 and not budgeted until it is reworked (debt 67). Its month boxes draw only when the anonymity rule clears; the walkthrough seed never clears it, so their BUDGET_DEBT row was deleted (Round 3 gate, 10 Oct 2026: the gate read 0 boxes, "inside again")' } },
  { id: 'P41', key: 'provider.record', template: 'table', seats: ['AO'], census: 'page',
    set: { controls: { kind: 'table', outside: 5, perRow: 1, rows: 10 }, chips: { perRow: 0 }, charts: 'none' },
    decision: 'V26: Your record takes A6\'s template, T2 folds (four folds, plus Sign)' },

  // ── Regulator ─────────────────────────────────────────────────────────────────────────
  { id: 'P42', key: 'regulator', template: 'examiner', seats: ['REG'], census: 'page',
    set: { controls: { kind: 'max', max: 6 }, filled: { max: 0 }, rows: 10 } },

  // ── named additions (V25: ≤ 4, each a decision taken after the 24 Sep plan) ──────────
  { id: 'A1', key: 'auth.mfa', template: 'card', seats: ['OUT'], census: 'addition', set: { filled: { exactly: false } },
    decision: 'V19, SEC-011, D2: two-step sign-in is required, and /mfa is its step 2 (measured in its no-challenge state)' },
  /* Round 4 · Part 2 (debt #47, founder Q-F7): /mfa's two new states. `?recovery=1` is "Lost your
     phone?"; signed out with no live challenge it draws A1's expired sentence under its own title (its
     form — the consent tick, Start recovery, Back to the code — needs the password step's challenge,
     which no seat of this registry holds: e2e/journeys/recovery.spec.ts counts it). `?cancel=<token>`
     is the recovery mail's cancel link: one sentence, one button; the page never reads the token. */
  { id: 'A1r', key: 'auth.mfa', template: 'card', seats: ['OUT'], query: { recovery: '1' }, census: 'state', set: { filled: { exactly: false } },
    decision: 'debt register #47 (founder Q-F7, recovery from a lost phone): /mfa?recovery=1, a state of the same page' },
  { id: 'A1c', key: 'auth.mfa', template: 'card', seats: ['OUT'], query: { cancel: 'gate-unknown-recovery-cancel' }, census: 'state',
    decision: 'debt register #47 (founder Q-F7): /mfa?cancel=<token>, the recovery mail\'s cancel link — one sentence, one button' },
  { id: 'A2', key: 'account.security', template: 'settings', seats: ['OWN', 'DESK'], census: 'addition',
    decision: 'SEC-036: every seat, staff included, has its own sign-in and security page' },
  { id: 'A3', key: 'account.confirm', template: 'card', seats: ['OWN'], census: 'addition',
    decision: 'SEC-036: the step-up "Confirm it\'s you" page' },
  { id: 'A4', key: 'index.series', template: 'record', seats: ['IA'], census: 'addition',
    set: { controls: { kind: 'beforeFold', max: 8 } },
    decision: 'A6 §0.3.1, V32: the series page stays a page, because it hosts the chart workspace' },

  // ── exempt (V25): not counted, not budgeted, still swept by smoke.spec ───────────────
  { id: 'X1', key: 'admin.tools', template: 'table', seats: [], census: 'exempt',
    decision: 'V25, V32: Test tools answers 404 in production (A6 §0.3)' },
  { id: 'X2', key: 'auth.resetLegacy', template: 'card', seats: [], census: 'exempt',
    decision: 'V25, SEC-003: a forwarder — old reset mail links must land' },
  // Round 3 · Stage 3: the demo set seeds no proof pack, so the sweep opens it on an id that names none — its not-found sentence.
  { id: 'X3', key: 'market.evidence', template: 'record', seats: [], census: 'exempt',
    decision: 'V25: a forwarder — a 308 to its transfer sheet since W2-L5' },

  // ── sheets (T3 unless noted; BUILD-SPEC-W3-7 §7.2 numbering) ────────────────────────────
  // Market (S01–S07)
  { id: 'S01', key: 'market.root#sheet:transfer', template: 'record', seats: ['TRD', 'OWN'], census: 'sheet' },
  { id: 'S02', key: 'market.root#sheet:transfer:slice', template: 'record', seats: ['OWN'], census: 'sheet' },
  { id: 'S03', key: 'market.root#sheet:transfer:bad-id', template: 'record', seats: ['OWN'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 2 }, filled: { max: 0 }, chips: { beforeFold: 0, page: 0 }, figuresBeforeFold: 0, charts: 'none' } },
  { id: 'S04', key: 'market.root#sheet:request', template: 'record', seats: ['BO'], census: 'sheet' },
  /* A read-only view (facts, the range strip, the chart and two folds): it has no act, so it draws
     no filled button and no next-step sentence. A7 §11.4 gives it "≤ 1" filled, not T3's "exactly
     1, or a reason"; `max: 0` holds today's none (W7 close, 26 Sep 2026). Its range tabs are words
     since Round 4 ("Quarter · Half year · Year"; debt 77 closed), so rule 9's no-digit tab holds. */
  { id: 'S05', key: 'market.root#sheet:activity', template: 'record', seats: ['BO'], census: 'sheet',
    set: { filled: { max: 0 }, chips: { beforeFold: 0, page: 0 } } },
  { id: 'S06', key: 'market.root#sheet:ask', template: 'flow', seats: ['BO'], census: 'sheet' },
  // Round 3 · Stage 6 (lane C, row by lane B): "Capacities you follow", the seller's switches.
  /* Each switch saves itself (components/market/follow-switch.tsx): the sheet has no act, so no
     filled button — `max: 0` holds that (the Round 3 gate, 10 Oct 2026, gave it its marker). */
  { id: 'S06f', key: 'market.root#sheet:follow', template: 'record', seats: ['SO'], census: 'sheet', set: { filled: { max: 0 }, charts: 'none' },
    decision: 'founder line, 9/10 Oct 2026 round 3: capacities I follow (Stage 6) — open instruments, one switch each' },
  // Round 3 · Stage 5: the real Buy sheet on the posted Azure offer (one submit); S07 stays the not-offered sentence.
  { id: 'S07b', key: 'market.root#sheet:buy', template: 'flow', seats: ['BO'], census: 'sheet',
    decision: 'founder line, 9/10 Oct 2026 round 3: Buy is one sheet with one submit (Stage 5, ADR-0015); T4, the legal act excluded' },
  { id: 'S07', key: 'market.root#sheet:buy:not-offered', template: 'flow', seats: ['BO'], census: 'sheet',
    set: { controls: { kind: 'max', max: 2 }, filled: { max: 0 } } },
  // Spend and Reports (S08–S12)
  { id: 'S08', key: 'register.spend#sheet:group', template: 'record', seats: ['ENG'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S09', key: 'register.spend#sheet:rules', template: 'record', seats: ['FO'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S10', key: 'register.reports#sheet:report', template: 'record', seats: ['OWN'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S11', key: 'register.reports#sheet:weekly', template: 'record', seats: ['OWN'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S12', key: 'register.reports#sheet:generate', template: 'record', seats: ['OWN'], census: 'sheet', set: { charts: 'none' } },
  // Settings (S13–S24; A4 §2.4)
  { id: 'S13', key: 'settings.root#sheet:verify', template: 'flow', seats: ['OWN'], census: 'sheet' },
  { id: 'S13e', key: 'settings.root#edit:details', template: 'settings', seats: ['OWN'], scope: 'main', census: 'sheet',
    set: { filled: { max: 1 } }, decision: 'A4 §2.4: the company details form opens in the section, "one form open ≤ 12"' },
  { id: 'S14', key: 'settings.root#sheet:invite', template: 'flow', seats: ['OWN'], census: 'sheet' },
  { id: 'S15', key: 'settings.root#sheet:roles', template: 'document', seats: ['OWN'], census: 'sheet' },
  /* Each grant's switch saves itself: the sheet has no single act, so no filled button (the S06f
     precedent; Round 4 · Part 1). */
  { id: 'S16', key: 'settings.root#sheet:authority', template: 'record', seats: ['OWN'], census: 'sheet', set: { charts: 'none', filled: { max: 0 } } },
  // Round 3 · Stage 3 (lane C): the Departments experience's sheets, as Anadolu Enerji's owner (scope anadolu-enerji).
  { id: 'S16d', key: 'settings.root#sheet:departments', template: 'flow', seats: ['OWN'], census: 'sheet', set: { charts: 'none' },
    decision: 'founder line, 9/10 Oct 2026 round 3: a company groups its people in departments (Stage 3)' },
  { id: 'S16e', key: 'settings.root#sheet:department', template: 'record', seats: ['OWN'], census: 'sheet', set: { charts: 'none' },
    decision: 'founder line, 9/10 Oct 2026 round 3: one department, its people (Stage 3)' },
  { id: 'S17', key: 'settings.root#sheet:member:bad-id', template: 'record', seats: ['OWN'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 2 }, filled: { max: 0 }, chips: { beforeFold: 0, page: 0 }, figuresBeforeFold: 0, charts: 'none' } },
  // A chooser of sources with no single act: no filled button (Round 4 · Part 1).
  { id: 'S18', key: 'settings.root#sheet:connect', template: 'flow', seats: ['OWN'], census: 'sheet', set: { filled: { max: 0 } } },
  { id: 'S19', key: 'settings.root#sheet:upload', template: 'flow', seats: ['OWN'], census: 'sheet' },
  { id: 'S22', key: 'settings.root#sheet:payout', template: 'flow', seats: ['OWN'], census: 'sheet' },
  /* A method is added on the processor's own page, never typed here (Round 4 · Part 3 · Stage A, lane L3b; ADR-0017 §3;
     CONNECT LIST row 20: "on the processor's own add-method page (`/go/payment-method`, …)"). So the sheet's way to add
     one is a door — the plain anchor <VendorDoor>, an outline Button (components/market/vendor-door.tsx) — not a filled
     submit, and with no method on file (the gate seed's BO seat) it draws no filled button: the S16 and S18 precedent.
     A `set`, not an override: OVERRIDE_MAX stands. Pending the founder's line: whether the door should be the sheet's
     one filled act instead (as the transfer sheet's payment-action door is). */
  { id: 'S23', key: 'settings.root#sheet:payment-method', template: 'flow', seats: ['BO'], census: 'sheet', set: { filled: { max: 0 } } },
  { id: 'S24', key: 'settings.root#sheet:read:finality', template: 'document', seats: ['OWN'], census: 'sheet' },
  { id: 'S24n', key: 'settings.root#sheet:read:nda', template: 'document', seats: ['BO'], census: 'sheet' },
  // The bell (S25): T1 in a sheet, every row outline, its count Home's
  { id: 'S25', key: 'register.root', template: 'work-list', seats: ['OWN', 'SO'], census: 'sheet', open: { click: '[data-inbox-trigger]' },
    set: { filled: { max: 0 } }, fold: 'title' },
  // Staff work lists' sheets (S26–S31; A5 §10.1)
  { id: 'S26', key: 'desk.root#sheet:transfer', template: 'record', seats: ['DESK'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S26a', key: 'desk.root#sheet:transfer:slice', template: 'record', seats: ['DESK'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S26b', key: 'desk.root#sheet:transfer:bad-id', template: 'record', seats: ['DESK'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 2 }, filled: { max: 0 }, chips: { beforeFold: 0, page: 0 }, figuresBeforeFold: 0, charts: 'none' } },
  { id: 'S26c', key: 'desk.transfers#sheet:transfer', template: 'record', seats: ['DESK'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S26d', key: 'desk.transfers#sheet:transfer:consent', template: 'record', seats: ['DESK'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27a', key: 'compliance.root#sheet:holds', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27b', key: 'compliance.root#sheet:kyb', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27c', key: 'compliance.root#sheet:payouts', template: 'record', seats: ['HC'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 6 }, figuresBeforeFold: 0, charts: 'none' } },
  { id: 'S28', key: 'compliance.records#sheet:halt-new', template: 'flow', seats: ['HC', 'OPS'], census: 'sheet', set: { prose: 40 } },
  { id: 'S29', key: 'compliance.records#sheet:halt', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  // Round 3 · Stage 6 (lane A's bootstrap forms; rows by lane B, which owns this file).
  { id: 'S60', key: 'admin.orgs#sheet:new-org', template: 'flow', seats: ['OPS'], census: 'sheet',
    decision: 'founder line, 9/10 Oct 2026 round 3: ops creates a provider organisation for an existing account (Stage 6 bootstrap)' },
  { id: 'S61', key: 'admin.rules#sheet:new-rule', template: 'flow', seats: ['OPS'], census: 'sheet',
    decision: 'founder line, 9/10 Oct 2026 round 3: ops adds an instrument rule (Stage 6 bootstrap)' },
  { id: 'S62', key: 'index.seriesList#sheet:new-series', template: 'flow', seats: ['IA'], census: 'sheet',
    decision: 'founder line, 9/10 Oct 2026 round 3: the index admin creates a series (Stage 6 bootstrap)' },
  { id: 'S30', key: 'index.root#sheet:pack', template: 'record', seats: ['IA'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 6 }, prose: 40, figuresBeforeFold: 1, charts: 'none' } },
  { id: 'S31', key: 'provider.root#sheet:request', template: 'record', seats: ['AO'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 6 }, prose: 40, figuresBeforeFold: 1, charts: 'none' } },
  { id: 'S31a', key: 'provider.root#sheet:request:slice', template: 'record', seats: ['AO'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 6 }, prose: 40, figuresBeforeFold: 1, charts: 'none' } },
  // Round 4 · Part 2 (carve-out as consent, 0609): the same sheet over a slice consented under an applied
  // standing carve-out — the gate's exhibit (db/seed/gate-exhibits.ts). S31's set: the sentence
  // [data-carve-out-recorded] stands where the Consent/Refuse act would be, so the sheet has fewer
  // controls, not more.
  { id: 'S31c', key: 'provider.root#sheet:request:carve-out', template: 'record', seats: ['AO'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 6 }, prose: 40, figuresBeforeFold: 1, charts: 'none' } },
  // Staff merges' record sheets (S32–S45; A6 §10). The flow sheets S35–S38, S40 and the intake
  // sheet S45 landed with their VARIANTS rows in Round 4 · Part 2 (#73), at the end of this list.
  { id: 'S32', key: 'desk.deals#sheet:deal', template: 'record', seats: ['DL'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S33', key: 'desk.deals#sheet:lead', template: 'record', seats: ['DL'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S33e', key: 'desk.deals#sheet:enquiry', template: 'record', seats: ['DL'], census: 'sheet', set: { charts: 'none' },
    decision: 'founder line, 9/10 Oct 2026 round 3: one /contact message over Deals › Enquiries (Stage 6)' },
  { id: 'S34', key: 'desk.providers#sheet:provider', template: 'record', seats: ['DESK'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S34a', key: 'desk.providers#sheet:provider:bad-id', template: 'record', seats: ['DESK'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 2 }, filled: { max: 0 }, chips: { beforeFold: 0, page: 0 }, figuresBeforeFold: 0, charts: 'none' } },
  { id: 'S39', key: 'compliance.members#sheet:member', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S41', key: 'admin.orgs#sheet:org', template: 'record', seats: ['OPS'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S42', key: 'admin.orgs#sheet:person', template: 'record', seats: ['OPS'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S43', key: 'admin.rules#sheet:rule', template: 'record', seats: ['OPS'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S44', key: 'index.series#sheet:day', template: 'record', seats: ['IA'], census: 'sheet', set: { charts: 'none' } },
  // Round 3 · Stage 5: the desk lead's Broker statement over Reports (S45 stays the intake sheet's).
  { id: 'S46', key: 'desk.reports#sheet:statement', template: 'flow', seats: ['DL'], census: 'sheet',
    decision: 'founder line, 9/10 Oct 2026 round 3: the Broker statement, signed once by the desk lead (Stage 5)' },

  /* THE SHEET DEBT, PAID (Round 4 · Part 2, W2b, L-GATE; debt register #73): the twenty-three kinds
     `SHEET_DEBT` held, each as the seat that acts on it, on the row e2e/routes.ts names (the gate seed's
     own, db/seed/gate-exhibits.ts, where nothing else seeds one). Form sheets are T4 flows, records T3. */
  // Desk (S35, S36): Add a rate, Add a person who can consent.
  { id: 'S35', key: 'desk.rates#sheet:add', template: 'flow', seats: ['DL'], census: 'sheet' },
  { id: 'S36', key: 'desk.providers#sheet:new-person', template: 'flow', seats: ['DESK'], census: 'sheet' },
  // Compliance (S40, S27d–S27k): Record a rule change; To do's eight record kinds.
  { id: 'S40', key: 'compliance.records#sheet:rule-change', template: 'flow', seats: ['HC'], census: 'sheet' },
  { id: 'S27d', key: 'compliance.root#sheet:waitlist', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27e', key: 'compliance.root#sheet:sanctions', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27f', key: 'compliance.root#sheet:provenance', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27g', key: 'compliance.root#sheet:tm', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27h', key: 'compliance.root#sheet:appeals', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27i', key: 'compliance.root#sheet:ladder', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27j', key: 'compliance.root#sheet:lift', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S27k', key: 'compliance.root#sheet:terms', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  // Round 4 · Part 3 · Stage A (lane L3a; founder F7): the two-person "refund now" on a day-28 collection.
  { id: 'S27l', key: 'compliance.root#sheet:refund', template: 'record', seats: ['HC'], census: 'sheet', set: { charts: 'none' } },
  // Settings › Connections (S20, S21): one billing source; Add a provider account.
  { id: 'S20', key: 'settings.root#sheet:source', template: 'record', seats: ['OWN'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S21', key: 'settings.root#sheet:provider-account', template: 'flow', seats: ['OWN'], census: 'sheet' },
  // Index (S45, S37, S38, S47–S53): one transfer in; a proposal; Propose a change…; Governance's seven forms.
  { id: 'S45', key: 'index.inputs#sheet:intake', template: 'record', seats: ['IA'], census: 'sheet',
    set: { controls: { kind: 'beforeFold', max: 6 }, prose: 40, figuresBeforeFold: 1, charts: 'none' } },
  { id: 'S37', key: 'index.rules#sheet:proposal', template: 'record', seats: ['IA'], census: 'sheet', set: { charts: 'none' } },
  { id: 'S38', key: 'index.rules#sheet:propose', template: 'flow', seats: ['IA'], census: 'sheet' },
  { id: 'S47', key: 'index.governance#sheet:entity', template: 'flow', seats: ['IA'], census: 'sheet' },
  { id: 'S48', key: 'index.governance#sheet:attestation', template: 'flow', seats: ['IA'], census: 'sheet' },
  { id: 'S49', key: 'index.governance#sheet:conflict', template: 'flow', seats: ['IA'], census: 'sheet' },
  { id: 'S50', key: 'index.governance#sheet:barrier-test', template: 'flow', seats: ['IA'], census: 'sheet' },
  { id: 'S51', key: 'index.governance#sheet:licence', template: 'flow', seats: ['IA'], census: 'sheet' },
  { id: 'S52', key: 'index.governance#sheet:fallback', template: 'flow', seats: ['OM'], census: 'sheet' },
  { id: 'S53', key: 'index.governance#sheet:cessation', template: 'flow', seats: ['OM'], census: 'sheet' },
]

// ── debt and totals ──────────────────────────────────────────────────────────────────

/** A measured rule a debt row lifts — or `unmeasured`: the row cannot be opened at all, because
 *  the gate seed gives its path no id (see `BUDGET_DEBT`). */
export type DebtMeasure = 'controls' | 'filled' | 'chips' | 'boxes' | 'zeroBoxes' | 'prose' | 'columns' | 'rows' | 'words' | 'tabDigits' | 'unmeasured'

export type DebtRow = { id: string; seat: SeatCode; measure: DebtMeasure; ceiling: number; debt: number; why: string }

/** What W7 measured and did not fix (≤ 8 rows; each has a docs/debt-register.md row). A debt row
 *  lets `measure` reach `debt` instead of `ceiling` for its row and seat; the gate fails when the
 *  measured value is back inside the ceiling, until the row is deleted — debt only shrinks.
 *
 *  `unmeasured` is the other kind. The row's path takes an id from the gate seed and the seed has
 *  none, so e2e/journeys/budgets.spec.ts finds "cannot be measured" for that row and seat. The debt
 *  row counts that one finding: ceiling 0, debt 1, and a `why` that names the missing seed row in
 *  plain words (`registryProblems` checks all three, and that the path does wait on the seed). The
 *  journey holds the finding — prints it in its table, never asserts it — in report mode and in
 *  full mode alike. An unmeasured row is never measured, so it is never stale: the "inside again:
 *  delete the BUDGET_DEBT row" check (`findings()`, e2e/fixtures/measure.ts) never reaches it. It
 *  is deleted by hand, with its debt-register line, in the change that gives the seed its row;
 *  from then on the sheet is measured like any other. */
/* Empty since Round 4 · Part 1 (founder: "no debt left behind"): S05's range tabs became words
   (debt 77), the series page's kind and revision became words (D6, debt 89), and the gate seed
   gained the five rows the unmeasured sheets waited on (debt 90: S04, S27a, S27b, S29, S30). The
   machinery stays, so a measured debt can still be named here — and only shrinks. */
export const BUDGET_DEBT: readonly DebtRow[] = []
export const BUDGET_DEBT_MAX = 8

export type TotalKey = 'controls' | 'words' | 'chips'

/** §12. The first report run of W7 writes `measuredOn` and `measured`, and each ceiling becomes
 *  min(plan, ⌈measured × 1.05⌉). Until then the ceilings are the plan's targets. Lowered by hand
 *  when a run prints "lower TOTALS.ceilings.<key> to N"; NEVER raised without a founder line here. */
export const TOTALS: {
  measuredOn: string | null
  measured: Record<TotalKey, number> | null
  ceilings: Record<TotalKey, number>
  plan: Record<TotalKey, number>
  sep24: Record<TotalKey, number>
} = {
  /* RAISED by the founder's line, 18 Oct 2026 (go-live phase 1; the round's gate): "Raise to measured + 5%". The gate
     measured controls 386 and words 5906 at EN 1440, primary seats — the four legal pages (counted since 12 Oct) and the
     rebuilt landing (parts 1–9) — so controls 355 → ⌈386 × 1.05⌉ = 406 and words 4986 → ⌈5906 × 1.05⌉ = 6202, both under
     the plan. Chips (90) stayed under its ceiling, so 93 stands: a ceiling only rises where the measure passed it. */
  measuredOn: '2026-10-18',
  measured: { controls: 386, words: 5906, chips: 90 },
  ceilings: { controls: 406, words: 6202, chips: 93 },
  plan: { controls: 500, words: 6500, chips: 400 },
  sep24: { controls: 994, words: 17280, chips: 1273 },
}

/** Below this share of a ceiling the gate prints "lower the ceiling to N" (not a failure). */
export const RATCHET_HINT = 0.9

// ── words on screen (w7-hold-line.md §7.4) ─────────────────────────────────────────────

export type Pattern = { source: string; flags: string }

/** What composition can still put on screen: text from data, a role word from another namespace, a
 *  variant not taken. The catalogues are judged by tests/unit/messages/plain-words.test.ts. */
export const SCREEN_WORDS: Readonly<Record<'every' | 'officer' | 'company', Record<'en' | 'tr', readonly Pattern[]>>> = {
  /* Answer 3 (no demo switch) and Q-F1 ("Weekly review", never "Friday"). Case-sensitive on the
     capital so the method version `desk-friday-v0` (a rule-7 code) never matches. */
  every: {
    en: [{ source: '\\bdemos?\\b', flags: 'i' }, { source: '\\bFriday\\b', flags: '' }, { source: 'friday (sheet|five)', flags: 'i' }],
    tr: [
      { source: '(?<![\\p{L}\\p{N}])demo(?![\\p{L}\\p{N}])', flags: 'iu' },
      { source: '(?<![\\p{L}])Cuma(?![\\p{L}])', flags: 'u' },
      { source: 'cuma (tablosu|sayfası)', flags: 'iu' },
    ],
  },
  /* D12: no officer or role word reaches a personal or one-person account. */
  officer: {
    en: [{ source: '\\bofficers?\\b', flags: 'i' }],
    tr: [{ source: 'yetkili(si|niz|leri)', flags: 'iu' }],
  },
  /* D12: a personal account never reads "company" or "organisation". */
  company: {
    en: [{ source: '\\b(company|companies|organi[sz]ations?)\\b', flags: 'i' }],
    tr: [{ source: '(?<![\\p{L}])(şirket|kuruluş)', flags: 'iu' }],
  },
}

/** The patterns a seat is held to in a locale. */
export function screenWords(code: SeatCode, locale: 'en' | 'tr'): Pattern[] {
  const out = [...SCREEN_WORDS.every[locale]]
  if (code === 'SOLO' || code === 'PERS') out.push(...SCREEN_WORDS.officer[locale])
  if (code === 'PERS') out.push(...SCREEN_WORDS.company[locale])
  return out
}

// ── helpers ──────────────────────────────────────────────────────────────────────────

const SPECS = new Map(ROUTES.map((s) => [s.key, s]))

export function specOf(key: string): RouteSpec {
  const spec = SPECS.get(key)
  if (!spec) throw new Error(`e2e/budgets: ${key} is not a key e2e/routes.ts emits`)
  return spec
}

export function scopeOf(row: PageBudget): 'main' | 'sheet' {
  return row.scope ?? (row.census === 'sheet' ? 'sheet' : 'main')
}

function patch(base: Budget, p: BudgetPatch | undefined): Budget {
  if (!p) return base
  const { filled, chips, ...rest } = p as BudgetPatch & { why?: string }
  delete (rest as { why?: string }).why
  return {
    ...base,
    ...(rest as Partial<Budget>),
    filled: { ...base.filled, ...filled },
    chips: { ...base.chips, ...chips },
  }
}

/** The row's budget: its template, then `set`, then `fold`, then `override`. */
export function budgetOf(row: PageBudget): Budget {
  let b = patch(TEMPLATE_BUDGETS[row.template], row.set)
  if (row.fold) b = { ...b, fold: row.fold }
  b = patch(b, row.override)
  if (b.charts === 'chart-routes' && !CHART_ROUTES.has(row.key)) b = { ...b, charts: 'none' }
  if (b.columns === 5 && COLUMN_SIX.some((c) => c.key === row.key)) b = { ...b, columns: 6 }
  return b
}

/** The debt row that lets `row` × `seat` reach past its ceiling on `measure`, if any. */
export function debtFor(row: PageBudget, seat: SeatCode, measure: DebtMeasure) {
  return BUDGET_DEBT.find((d) => d.id === row.id && d.seat === seat && d.measure === measure)
}

/** Rows filtered by `BUDGETS_ONLY=P10,S01` (ids or keys), for a local run. */
export function selectedRows(only: string | undefined): readonly PageBudget[] {
  const want = (only ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const measured = PAGE_BUDGETS.filter((r) => r.census !== 'exempt')
  return want.length === 0 ? measured : measured.filter((r) => want.includes(r.id) || want.includes(r.key))
}

// ── load-time checks (they throw, as `buildRoutes()` does) ───────────────────────────────

const lim = (n: number | null): number => (n === null ? Infinity : n)

/** Every way `p` would loosen `base` (an empty list means equal or tighter). */
export function loosenings(base: Budget, p: BudgetPatch): string[] {
  const out: string[] = []
  const num = ['boxes', 'zeroBoxes', 'figuresBeforeFold', 'prose', 'columns', 'rows'] as const
  for (const k of num) if (k in p && lim(p[k] as number | null) > lim(base[k])) out.push(k)
  if (p.filled) {
    if (p.filled.max !== undefined && p.filled.max > base.filled.max) out.push('filled.max')
    /* "exactly 1" → "≤ 1" is looser — except on a T6 card, whose one action is conditional on
       some pages (an unknown token, no sign-in challenge, a signed-out series): BUILD-SPEC-W3-7
       §7.1 writes those "≤ 1", and T6's "exactly" is the header's "Request access" otherwise. */
    if (p.filled.exactly === false && base.filled.exactly && p.filled.max !== 0 && !base.filled.header) out.push('filled.exactly')
    if (p.filled.orReason === true && !base.filled.orReason) out.push('filled.orReason')
  }
  if (p.chips) for (const k of ['perRow', 'page', 'beforeFold'] as const) if (k in p.chips && lim(p.chips[k] ?? null) > lim(base.chips[k])) out.push(`chips.${k}`)
  if ('controls' in p) {
    const a = base.controls
    const b = p.controls ?? null
    if (a !== null && b === null) out.push('controls')
    else if (a !== null && b !== null) {
      if (a.kind !== b.kind) out.push('controls.kind')
      else for (const [k, v] of Object.entries(b)) if (k !== 'kind' && typeof v === 'number' && v > Number((a as Record<string, unknown>)[k])) out.push(`controls.${k}`)
    }
  }
  if (p.charts === 'chart-routes' && base.charts === 'none') out.push('charts')
  if (p.tabs && p.tabs !== base.tabs && p.tabs === 'one-level') out.push('tabs')
  if (p.codes === false && base.codes) out.push('codes')
  if (p.legalExcluded === true && !base.legalExcluded) out.push('legalExcluded')
  if (p.proseBeforeAction === true && !base.proseBeforeAction) out.push('proseBeforeAction')
  if (p.fold && p.fold !== base.fold) out.push('fold')
  return out
}

function seatAdmitted(spec: RouteSpec, code: SeatCode): string | null {
  const s: Seat = SEATS[code]
  if ('signedOut' in s) return spec.allowed === 'anyone' ? null : 'a signed-out seat on a signed-in page'
  if (spec.allowed === 'anyone') return null
  if ('solo' in s || 'personal' in s) {
    if (spec.scope && spec.params) return 'a one-person or personal seat on another tenant\'s row'
    return spec.allowed.includes('owner') ? null : 'an owner seat the page refuses'
  }
  if (!spec.allowed.includes(s.role)) return `${s.role} is refused here`
  const email = spec.scope ? SCOPED_SEATS[spec.scope]?.[s.role] : DEFAULT_SEATS[s.role]
  return email ? null : `no seeded ${s.role} seat${spec.scope ? ` in ${spec.scope}` : ''}`
}

/** Every problem with the registry, or []. Exported so the census test can run it on a synthetic
 *  list (its negative controls); the module runs it on itself at load. */
export function registryProblems(rows: readonly PageBudget[], debt: readonly DebtRow[] = BUDGET_DEBT): string[] {
  const out: string[] = []
  const ids = new Set<string>()
  let overrides = 0
  for (const r of rows) {
    if (ids.has(r.id)) out.push(`${r.id}: two rows share the id`)
    ids.add(r.id)
    const spec = SPECS.get(r.key)
    if (!spec) {
      out.push(`${r.id}: ${r.key} is not a key e2e/routes.ts emits`)
      continue
    }
    if (spec.retired) out.push(`${r.id}: ${r.key} is retired (it answers 308 to ${spec.retired.to})`)
    if (spec.handler || spec.locale !== 'both') out.push(`${r.id}: ${r.key} is not a page`)
    if (!TEMPLATES.includes(r.template)) out.push(`${r.id}: ${r.template} is not a template`)
    switch (r.census) {
      case 'page': case 'addition': case 'exempt':
        if (spec.variant) out.push(`${r.id}: census ${r.census} names the variant ${r.key}`)
        if (spec.skip) out.push(`${r.id}: ${r.key} is skipped by the sweep (${spec.skip})`)
        break
      case 'sheet':
        if (r.open) {
          if (spec.variant) out.push(`${r.id}: a sheet opened by a click names the page it opens on, not ${r.key}`)
        } else if (spec.variant !== 'sheet') out.push(`${r.id}: census sheet names ${r.key}, which is not a sheet variant`)
        break
      case 'state':
        if (spec.variant !== 'tab' && !r.query && !r.seats.some((s) => seatQuery(s))) out.push(`${r.id}: census state names ${r.key}, which is neither a tab variant nor a page with a query`)
        break
    }
    if (r.census === 'exempt' ? r.seats.length !== 0 : r.seats.length === 0) out.push(`${r.id}: ${r.census === 'exempt' ? 'an exempt row is not measured' : 'a measured row needs a seat'}`)
    if (r.census === 'addition' && !r.decision) out.push(`${r.id}: an addition carries its decision`)
    if (r.phoneFold && !r.decision) out.push(`${r.id}: a phone fold carries its decision`)
    for (const s of r.seats) {
      const why = seatAdmitted(spec, seatCode(s))
      if (why) out.push(`${r.id}: seat ${seatCode(s)} on ${r.key} — ${why}`)
    }
    if (r.set) {
      const loose = loosenings(TEMPLATE_BUDGETS[r.template], r.set)
      if (loose.length) out.push(`${r.id}: \`set\` loosens ${loose.join(', ')} — move it to \`override\` with the decision that allows it`)
    }
    if (r.override) {
      overrides++
      if (!r.override.why) out.push(`${r.id}: an override cites its decision (why)`)
    }
  }
  if (overrides > OVERRIDE_MAX) out.push(`${overrides} rows carry a looser override; at most ${OVERRIDE_MAX}`)
  if (debt.length > BUDGET_DEBT_MAX) out.push(`BUDGET_DEBT has ${debt.length} rows; at most ${BUDGET_DEBT_MAX}`)
  for (const d of debt) {
    const r = rows.find((x) => x.id === d.id)
    if (!r) out.push(`BUDGET_DEBT ${d.id}: no row carries that id`)
    else if (!r.seats.some((s) => seatCode(s) === d.seat)) out.push(`BUDGET_DEBT ${d.id}: ${d.seat} is not one of its seats`)
    if (!(d.debt > d.ceiling)) out.push(`BUDGET_DEBT ${d.id}: the debt must exceed the ceiling`)
    if (!d.why.trim()) out.push(`BUDGET_DEBT ${d.id} · ${d.measure}: a debt row says why`)
    if (d.measure === 'unmeasured') {
      /* Held, never measured, never stale (see BUDGET_DEBT): it counts the one "cannot be
         measured" finding, and only a path that waits on a seed query can miss its id. */
      if (d.ceiling !== 0 || d.debt !== 1) out.push(`BUDGET_DEBT ${d.id} · unmeasured: ceiling 0 and debt 1 (the one finding it holds), not ${d.ceiling} and ${d.debt}`)
      const spec = r ? SPECS.get(r.key) : undefined
      if (spec && !Object.values(spec.params ?? {}).some((p) => 'query' in p)) out.push(`BUDGET_DEBT ${d.id} · unmeasured: ${spec.key} takes no id from the seed, so it can always be opened`)
    }
  }
  for (const k of CHART_ROUTES) if (!SPECS.has(k)) out.push(`CHART_ROUTES names ${k}, which e2e/routes.ts does not emit`)
  for (const c of COLUMN_SIX) if (!SPECS.has(c.key)) out.push(`COLUMN_SIX names ${c.key}, which e2e/routes.ts does not emit`)
  return out
}

const PROBLEMS = registryProblems(PAGE_BUDGETS)
if (PROBLEMS.length) throw new Error(`e2e/budgets:\n  ${PROBLEMS.join('\n  ')}`)
