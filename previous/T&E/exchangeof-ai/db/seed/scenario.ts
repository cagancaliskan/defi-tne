/* Four scenarios, one clock.

   `default`      the demo set (db/seed/demo-set.ts: eight organisations, twenty people) for a
                  developer's database; the walkthrough's checks run and only warn.
   `walkthrough`  the demo (P6 owns db/seed/walkthrough.ts): the same data, the parked clocks
                  re-pinned, and a failed precondition fails the seed.
   `gate`         the walkthrough, plus one extra seat per role the demo set lacks
                  (`COVERAGE_SEATS`, keys `coverage-<role>`) so the end-of-round smoke sweep can
                  open every page as every role. e2e/fixtures/db.ts resets the e2e database to it;
                  the founder's demo never runs it (round 3, Stage 3).
   `production`   the REFERENCE SET for a live database and nothing else (Round 4 · Part 3, lane L8; ADR-0017 §3
                  decision 13): the instrument rules, the cited list rates and posted price points, the index licence
                  tiers — the fee schedules and methodology versions are migration 0014's — and no organisation, no
                  person, no synthetic FX, no `[EST]` row and no clock pin. Needs CONFIRM_SEED_PRODUCTION=1 in any tier
                  (db/seed/index.ts); then `pnpm te org create` makes the first real organisation.

   EVERY seeded timestamp is relative to the epoch. Nothing in db/seed may call
   `new Date()` for business time — a fixture built from wall time stops being a fixture
   the next morning. `ops.clock_override` is set to the epoch for the run so SQL agrees.

   THE EPOCH (round 3, plan "make it real" Part 4a). With the demo clock on (MOCK_CLOCK=1 —
   the tests, the e2e run, a pinned demo) it is CLOCK_EPOCH, 2026-09-14T09:00Z by default,
   exactly as before. On the real date it is the most recent 09:00 UTC at or before the
   moment the seed starts, so the fixture is "this morning's" and the app, running on the
   system clock, sees it as fresh; db/seed/index.ts then removes its pin when the run ends.

   A WEEKEND ROLLS BACK TO FRIDAY (round 4, debt register #83). The demo story is written for a
   working day: the daily FX table has no row for a Saturday or a Sunday, the usage fixtures are
   weekend-quiet by construction, and "this week" starts on a Monday. A seed whose most recent
   09:00 UTC falls on a Saturday or a Sunday is therefore dated the Friday 09:00 UTC before it
   (one or two days stale, the same story). Monday to Friday hold as they are; the demo clock
   (MOCK_CLOCK=1) is never rolled, a pinned CLOCK_EPOCH is exactly what the caller said.
   tests/unit/seed/weekend-story.test.ts pins both halves. */

/* eslint-disable no-restricted-syntax -- `new Date` is banned because a timestamp read from
   the AMBIENT clock is a fabricated observation (Invariant 9). This file does the opposite:
   it parses CLOCK_EPOCH and does arithmetic on it, so that no seeded row ever depends on
   what time it happens to be when the seed runs. Every other file in db/seed takes its
   instants from the four functions below and never constructs one. The ONE wall-clock read
   is `epoch()` on the real date (round 3): lib/clock's SystemClock, once per process, to find
   the most recent weekday 09:00 UTC (`epochAt`, #83) — marked where it happens. */

import { SystemClock } from '../../lib/clock'

export const SCENARIOS = ['default', 'walkthrough', 'gate', 'production'] as const
export type Scenario = (typeof SCENARIOS)[number]

export function scenario(): Scenario {
  const raw = (process.env.SEED_SCENARIO ?? 'default').trim()
  if (!(SCENARIOS as readonly string[]).includes(raw)) {
    throw new Error(`db/seed/scenario: SEED_SCENARIO must be one of ${SCENARIOS.join(', ')}, got ${JSON.stringify(raw)}`)
  }
  return raw as Scenario
}

/** The scenarios that pin the parked clocks and fail the seed on a broken precondition: the
 *  demo itself, and the gate (the demo plus the coverage seats). */
export function isStaged(s: Scenario): boolean {
  return s === 'walkthrough' || s === 'gate'
}

/** The demo clock's default epoch: Monday 14 September 2026, 09:00 UTC (ADR-20). */
export const DEFAULT_CLOCK_EPOCH = '2026-09-14T09:00:00Z'

const DAY_MS = 86_400_000
const SEED_HOUR_MS = 9 * 3_600_000

/** The epoch for an environment and a wall-clock reading (ms since 1970), pure: CLOCK_EPOCH
 *  (default 2026-09-14T09:00Z) when MOCK_CLOCK=1; otherwise the most recent 09:00 UTC at or
 *  before `nowMs` — 09:00:00 itself is "this morning", 08:59 is still yesterday's — and, when
 *  that instant is a Saturday or a Sunday, the Friday 09:00 UTC before it (#83). */
export function epochAt(env: Readonly<Record<string, string | undefined>>, nowMs: number): Date {
  if (env.MOCK_CLOCK === '1') {
    const raw = env.CLOCK_EPOCH ?? DEFAULT_CLOCK_EPOCH
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) throw new Error(`db/seed/scenario: CLOCK_EPOCH is not an instant: ${JSON.stringify(raw)}`)
    return d
  }
  if (!Number.isFinite(nowMs)) throw new Error(`db/seed/scenario: not a wall-clock reading: ${nowMs}`)
  const midnight = Math.floor(nowMs / DAY_MS) * DAY_MS
  const morning = midnight + SEED_HOUR_MS
  const recent = nowMs >= morning ? morning : morning - DAY_MS
  // getUTCDay(): 0 Sunday, 6 Saturday. Sunday is two days after Friday, Saturday one.
  const weekday = new Date(recent).getUTCDay()
  return new Date(weekday === 0 ? recent - 2 * DAY_MS : weekday === 6 ? recent - DAY_MS : recent)
}

/* Read once per process: every `fromEpoch` call in a seed run must agree, even one that
   straddles 09:00 UTC. Keyed on the two switches so a test that changes them gets a fresh one. */
let realEpoch: { key: string; at: Date } | undefined

/** The instant the whole fixture is built around. ADR-17 / ADR-20; round 3 Part 4a. */
export function epoch(): Date {
  const env = process.env
  if (env.MOCK_CLOCK === '1') return epochAt(env, Number.NaN)
  const key = `${env.MOCK_CLOCK ?? ''}|${env.CLOCK_EPOCH ?? ''}`
  if (realEpoch?.key !== key) {
    // WALL CLOCK, ALLOWED HERE ONLY (round 3): the real-date seed is dated "this morning".
    realEpoch = { key, at: epochAt(env, new SystemClock().now().getTime()) }
  }
  return new Date(realEpoch.at.getTime())
}

/** `days` before (negative) or after (positive) the epoch. */
export function fromEpoch(days: number, hours = 0): Date {
  return new Date(epoch().getTime() + days * DAY_MS + hours * 3_600_000)
}

/** `hours` after (or, negative, before) any instant — `pnpm walkthrough --repark` parks the
 *  clocks from "now" rather than from the epoch. Arithmetic on a given instant, never a read. */
export function hoursAfter(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * 3_600_000)
}

/** The same, as an ISO date string for a `date` column. */
export function dateFromEpoch(days: number): string {
  return fromEpoch(days).toISOString().slice(0, 10)
}

/** How many whole days an ISO date is from the epoch (negative = before). */
export function offsetOfDate(isoDate: string): number {
  const at = new Date(isoDate)
  if (Number.isNaN(at.getTime())) throw new Error(`db/seed/scenario: not a date: ${JSON.stringify(isoDate)}`)
  return Math.round((at.getTime() - epoch().getTime()) / DAY_MS)
}

/** Every date between two offsets from the epoch, inclusive — for the daily FX series. */
export function datesBetween(fromDays: number, toDays: number): string[] {
  const out: string[] = []
  for (let d = fromDays; d <= toDays; d++) out.push(dateFromEpoch(d))
  return out
}

/* ── the walkthrough scenario (P6) ────────────────────────────────────────────────────

   `pnpm db:reset --scenario=walkthrough` runs every area seed in `SEED_ORDER`
   (reference → tenants → auth → compliance → register → desk → market-seller →
   market-buyer → transfers → provider → index-area → report → admin) and then
   `db/seed/walkthrough.ts`, which checks — and where a clock has drifted, re-parks — the
   preconditions the 20-minute demo depends on. The constants below are the one place the
   seed, the journeys (e2e/journeys/full-lifecycle.spec.ts), `pnpm walkthrough` and the
   perimeter test read them from, so the story cannot say one thing while the data says
   another. Every instant is an offset from CLOCK_EPOCH. */

export const WALKTHROUGH = {
  /** The seeded seats the walkthrough signs in as, in the order they appear. */
  users: {
    northwindOwner: 'northwind-owner@northwind.example',
    northwindTrader: 'northwind-trader@northwind.example',
    desk: 'staff-desk@te-staff.example',
    deskLead: 'staff-desk-lead@te-staff.example',
    anadoluEnerjiOwner: 'anadolu-enerji-owner@anadolu-enerji.example',
    anadoluEnerjiBuyer: 'anadolu-enerji-buyer@anadolu-enerji.example',
    azureAuthority: 'provider-azure-authority@azure.example',
    azureEngineer: 'provider-azure-engineer@azure.example',
    opsAdmin: 'staff-ops-admin@te-staff.example',
    compliance: 'staff-compliance@te-staff.example',
    indexAdmin: 'index-admin@benchmark.example',
    oversight: 'oversight-chair@benchmark.example',
    regulator: 'regulator-reader@regulator.example',
    anadoluEnerjiSigning: 'anadolu-enerji-signing@anadolu-enerji.example',
    bosphorusOwner: 'bosphorus-owner@bosphorus.example',
    personalOwner: 'personal-tr-owner@personal-tr.example',
    /* RETIRED NAMES (Stage 3, the demo set). The journeys that sign in under these names are
       rewritten at the end-of-round gate; until then each points at the seat that now does the
       same job: Northwind's signer is its Trader, the buyer is Anadolu Enerji's, Bosphorus's
       owner buys alone, and the head of compliance is a coverage seat (SEED_SCENARIO=gate). */
    northwindSigning: 'northwind-trader@northwind.example',
    lakeshoreBuyer: 'anadolu-enerji-buyer@anadolu-enerji.example',
    bosphorusBuyer: 'bosphorus-owner@bosphorus.example',
    headCompliance: 'coverage-head_compliance@te-staff.example',
  },
  /** The live-print slice (ADR-20): Northwind's Azure PTU reservation → Anadolu Enerji. The
   *  price sits inside the seeded corridor and beside Series A's prints; the units are a slice,
   *  not the reservation. */
  slice: { units: '10', price: '96', commitment: 'commitment:northwind:azure-ptu', buyer: 'tenant:anadolu-enerji' },
  /** Series A (Azure PTU · West Europe · D2 · 6-12): PUBLISHED since Stage 3 (plan Part 1:
   *  "so the demo seller's capacity has a chart") — ten prints from ten pairs in four batches
   *  (db/seed/index-area.ts), published every day from epoch −10 to −1, and the demo's print
   *  joins the window when it lands. The print's tenor runs from settlement to the listing's
   *  expires_on (= the reservation's ends_on), so the reservation must end 181–365 days after
   *  the settlement lands — `db/seed/register.ts` gives it an eighteen-month term (ends epoch +
   *  320 d) and the demo settles around epoch + 5 d. */
  seriesA: { key: 'index:series:A', code: 'TE.azure_ptu.westeurope.D2.6-12', seededPrints: 10, publishedDays: 10, printWindowDays: [-28, -3] as const, minTenorDays: 181, maxTenorDays: 365 },
  /** The clocks the demo narrates, parked relative to the epoch (plan ADR-20). Since Stage 3 only
   *  the report link has a row; the amber hold, the sealed RFQ and the first-payout hold were
   *  exhibits of organisations the demo set dropped (plan Part 4b), so their pins find nothing
   *  and a demo creates them live. */
  parked: {
    amberHoldDueHours: 2, // compliance.screen_review.due_at − epoch (retired exhibit: no row)
    rfqDeadlineHours: 30, // market.rfq.deadline_at − epoch (retired exhibit: no row)
    reportLinkDaysLeft: 13, // register.report_run.expires_at − epoch (report_run:northwind:latest)
    payoutHoldHours: 6, // market.settlement.first_settlement_hold_until − epoch (retired exhibit: no row)
  },
  /** The demo's clock moves: +4 days (four business days from Monday 14 Sep), then +1 day. */
  clockMoves: ['4d', '1d'] as const,
  /** Rows the story reads by name. */
  rows: {
    reportLatest: 'report_run:northwind:latest',
    /** Retired exhibit (Stage 3): no row; kept so the parked-clock pin and the journeys compile. */
    amberListing: 'listing:seller-04:openai-gc-amber',
    anadoluPrecheckListing: 'listing:anadolu-enerji:azure-ptu-try',
    tryMatchListing: 'listing:transfers:try-match',
    azureInboxListing: 'listing:provider:northwind-pending',
    waitlistEntry: 'waitlist:cartwright',
    /** Retired exhibit (Stage 3): Lakeshore is not in the demo set, so no RFQ is pinned. */
    openRfqBuyer: 'tenant:lakeshore',
  },
} as const
