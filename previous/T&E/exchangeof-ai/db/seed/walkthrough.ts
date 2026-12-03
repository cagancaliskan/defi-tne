/* The walkthrough scenario's last step (P6).

   Every area seed has already run, in `SEED_ORDER`. This file does not add exhibits of its
   own — the story is the areas' rows — it makes the scenario's promises TRUE and says so:

     1. PINS. The four parked clocks the demo narrates (amber hold 2h, RFQ deadline 30h,
        report link 13 days, first-payout hold 6h) are re-parked relative to CLOCK_EPOCH if
        anything moved them, and the report link's rate-limit bucket is emptied so the first
        page the demo opens can never be refused by an earlier run (review P5-J#1).
     2. CHECKS. The preconditions the walkthrough needs are asserted, and the seed FAILS with
        the broken one named rather than leaving a demo to discover it on stage: the demo set
        itself (eight organisations, twenty people, a Trader, Anadolu Enerji's departments, the
        personal account at T1 — and under `gate` one seat per role), Series A published with
        its prints in the window, the Northwind reservation's tenor inside Series A's bucket,
        Anadolu Enerji eligible to be matched, the Azure authority's inbox, the pending waitlist
        entry, the pending payout-destination change, the TR↔TR slice, the clock.
     3. A TABLE of what was checked, printed with the credentials table above it.

   In the `default` scenario it runs the checks only (never a write), and a failed check is
   a warning: the default fixture is for developers, not for the stage. `walkthrough` and
   `gate` pin and fail (scenario.ts `isStaged`). Idempotent: a second run changes nothing.
   Every instant is an offset from the epoch (WALKTHROUGH in scenario.ts).

   SINCE STAGE 3 (the demo set) the amber hold, the sealed RFQ and the first-payout hold have no
   row: their organisations are gone. `pinParkedClocks` still names all four — a pin that finds
   no row moves nothing — so the journeys' isolation fixture keeps one door.

   ON THE REAL DATE (MOCK_CLOCK≠1; round 3, Part 4a) the epoch is the most recent weekday 09:00
   UTC (a weekend or a Monday before 09:00 rolls back to the Friday; `epochAt`, #83) and
   the seed's clock pin is scaffolding that db/seed/index.ts removes after the run, so the
   clock check accepts "no row" (and, while the seed is still running, its own pin at the
   epoch) instead of demanding the demo's pin. The parked clocks age with the real date from
   then on; `pnpm walkthrough --repark` re-pins them from "now" before a demo.

   THE GATE'S SIX ROWS (Round 4 · Part 1, lane R1). Under `gate` the seed also writes one row for
   each budget sheet the demo set cannot open (e2e/routes.ts), and this file checks each one: an
   open request for prices from Anadolu Enerji (S04), an amber hold waiting for review (S27a), the
   applicant's pending company check with no members (S27b), a halt in force on an instrument with
   no listing (S29), a settled TR↔TR proof pack (S30) and one /contact question (P23e, S33e). */
import { ALL_ROLES } from '../../lib/auth/roles'
import { demoClockOn } from '../../lib/clock'
import { DEMO_ORGS, DEMO_SEATS, DEPARTMENTS } from './demo-set'
import { id } from './ids'
import type { SeedContext } from './index'
import { epoch, fromEpoch, hoursAfter, isStaged, WALKTHROUGH } from './scenario'

export const SEED_NAME = 'walkthrough'

type Check = { what: string; ok: boolean; detail: string }

const HOUR = 3_600_000

type PinSql = SeedContext['sql']

/** The four parked clocks the demo narrates, re-parked relative to `base` (default: the
 *  epoch), and the report link's rate-limit bucket emptied. Only rows still in the state the
 *  story narrates are touched (an unreviewed amber hold, an open RFQ, an unrevoked link, an
 *  unpaid held settlement): a row a journey has legitimately moved on is data, not a clock,
 *  and is left alone. Shared by this seed, the journeys' isolation fixture
 *  (e2e/fixtures/isolation.ts) and `pnpm walkthrough --repark` (base = now on the real date),
 *  so "the walkthrough clocks" means one thing. Idempotent. */
export async function pinParkedClocks(sql: PinSql, base: Date = epoch()): Promise<{ moved: number; bucketRows: number }> {
  const at = (hours: number) => hoursAfter(base, hours)
  const amber = await sql`
    UPDATE compliance.screen_review SET due_at = ${at(WALKTHROUGH.parked.amberHoldDueHours)}
     WHERE listing_id = ${id(WALKTHROUGH.rows.amberListing)} AND reviewed_at IS NULL
       AND due_at <> ${at(WALKTHROUGH.parked.amberHoldDueHours)}`
  const rfq = await sql`
    UPDATE market.rfq SET deadline_at = ${at(WALKTHROUGH.parked.rfqDeadlineHours)}
     WHERE tenant_id = ${id(WALKTHROUGH.rows.openRfqBuyer)} AND state = 'open'
       AND deadline_at <> ${at(WALKTHROUGH.parked.rfqDeadlineHours)}`
  const link = await sql`
    UPDATE register.report_run SET expires_at = ${at(WALKTHROUGH.parked.reportLinkDaysLeft * 24)}
     WHERE id = ${id(WALKTHROUGH.rows.reportLatest)} AND revoked_at IS NULL
       AND expires_at <> ${at(WALKTHROUGH.parked.reportLinkDaysLeft * 24)}`
  const hold = await sql`
    UPDATE market.settlement SET first_settlement_hold_until = ${at(WALKTHROUGH.parked.payoutHoldHours)}
     WHERE listing_id = ${id('listing:transfers:hold')} AND payout_at IS NULL
       AND first_settlement_hold_until IS NOT NULL AND first_settlement_hold_until <> ${at(WALKTHROUGH.parked.payoutHoldHours)}`
  const bucket = await sql`DELETE FROM ops.rate_limit_bucket WHERE bucket_key = ${`report_link:${id(WALKTHROUGH.rows.reportLatest)}`}`
  return { moved: amber.count + rfq.count + link.count + hold.count, bucketRows: bucket.count }
}

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const pinning = isStaged(ctx.scenario)
  const checks: Check[] = []
  const check = (what: string, ok: boolean, detail: string) => checks.push({ what, ok, detail })

  // ── 1 · pins ──────────────────────────────────────────────────────────────────────────
  if (pinning) {
    const { moved, bucketRows } = await pinParkedClocks(sql)
    log(`  walkthrough: parked clocks re-pinned (${moved} moved), report-link bucket cleared (${bucketRows} row${bucketRows === 1 ? '' : 's'})`)
  }

  // ── 2 · checks ────────────────────────────────────────────────────────────────────────
  const clockRow = (await sql<{ now_at: Date }[]>`SELECT now_at FROM ops.clock_override`)[0]
  if (demoClockOn()) {
    check('clock pinned to CLOCK_EPOCH', clockRow?.now_at.getTime() === ctx.epoch.getTime(), clockRow ? clockRow.now_at.toISOString() : 'no override row')
  } else {
    // No row is the real date. The seed's own pin at the epoch is still in place while it
    // runs (db/seed/index.ts removes it after the last refresh); any other row is a leftover.
    check('clock: the real date (no demo-clock pin left)', !clockRow || clockRow.now_at.getTime() === ctx.epoch.getTime(), clockRow ? `seed pin ${clockRow.now_at.toISOString()}, removed at the end` : 'no override row')
  }

  const linkRow = (await sql<{ expires_at: Date; revoked_at: Date | null }[]>`SELECT expires_at, revoked_at FROM register.report_run WHERE id = ${id(WALKTHROUGH.rows.reportLatest)}`)[0]
  const linkDays = linkRow ? (linkRow.expires_at.getTime() - ctx.epoch.getTime()) / (24 * HOUR) : null
  const bucketRows = (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.rate_limit_bucket WHERE bucket_key = ${`report_link:${id(WALKTHROUGH.rows.reportLatest)}`}`)[0].n
  check('report link: 13 days left, not revoked, not rate-limited', linkDays === WALKTHROUGH.parked.reportLinkDaysLeft && !linkRow?.revoked_at && bucketRows === 0, `${linkDays ?? 'missing'} days, bucket rows ${bucketRows}`)

  // ── the demo set ─────────────────────────────────────────────────────────────────────
  const cast = (await sql<{ orgs: number; people: number; traders: number; departments: number; placed: number; personal: string | null }[]>`
    SELECT (SELECT count(*)::int FROM core.tenant WHERE id = ANY(${DEMO_ORGS.map((o) => id(`tenant:${o.key}`))}::uuid[])) AS orgs,
           (SELECT count(*)::int FROM auth.member WHERE user_id = ANY(${DEMO_SEATS.map((p) => id(`user:${p.key}`))}::uuid[])) AS people,
           (SELECT count(*)::int FROM auth.member WHERE organization_id = ${id('tenant:northwind')} AND role = 'trader') AS traders,
           (SELECT count(*)::int FROM core.department WHERE tenant_id = ${id('tenant:anadolu-enerji')} AND archived_at IS NULL) AS departments,
           (SELECT count(*)::int FROM core.member_department WHERE tenant_id = ${id('tenant:anadolu-enerji')}) AS placed,
           (SELECT kyb_tier::text FROM core.tenant WHERE id = ${id('tenant:personal-tr')} AND account_kind = 'personal') AS personal`)[0]
  check('demo set: eight organisations, twenty people, a Trader at Northwind',
    cast.orgs === DEMO_ORGS.length && cast.people === DEMO_SEATS.length && cast.traders === 1,
    `${cast.orgs} orgs · ${cast.people} people · ${cast.traders} trader`)
  check('Anadolu Enerji in departments, people placed', cast.departments === DEPARTMENTS.length && cast.placed > 0, `${cast.departments} departments · ${cast.placed} placed`)
  check('the personal account: identity checked (T1)', cast.personal === 'T1', cast.personal ?? 'missing')
  if (ctx.scenario === 'gate') {
    const seated = new Set((await sql<{ role: string }[]>`SELECT DISTINCT role FROM auth.member`).map((r) => r.role))
    const missing = ALL_ROLES.filter((r) => !seated.has(r))
    check('gate: one seat for every role', missing.length === 0, missing.length ? `no seat: ${missing.join(', ')}` : `${ALL_ROLES.length} roles`)

    // The budget gate's sheets (header): one seeded row each.
    const g = (await sql<{ rfq: number; hold: number; kyb: number; members: number; halt: number; listings: number; pack: number; settled: string | null; lead: number }[]>`
      SELECT (SELECT count(*)::int FROM market.rfq WHERE id = ${id('rfq:gate:anadolu-enerji:openai-gc')} AND tenant_id = ${id('tenant:anadolu-enerji')} AND state = 'open') AS rfq,
             (SELECT count(*)::int FROM compliance.screen_review WHERE listing_id = ${id('listing:transfers:gate-hold')} AND reviewed_at IS NULL) AS hold,
             (SELECT count(*)::int FROM compliance.kyb_check WHERE tenant_id = ${id('tenant:gate-applicant')} AND status = 'pending') AS kyb,
             (SELECT count(*)::int FROM auth.member WHERE organization_id = ${id('tenant:gate-applicant')}) AS members,
             (SELECT count(*)::int FROM ops.halt WHERE id = ${id('halt:gate:neocloud-listings')} AND scope = 'instrument_listings' AND restored_at IS NULL) AS halt,
             (SELECT count(*)::int FROM market.listing WHERE instrument_rule_id = ${id('instrument_rule:neocloud_top')}) AS listings,
             (SELECT count(*)::int FROM market.slice s JOIN market.evidence_pack e ON e.slice_id = s.id WHERE s.listing_id = ${id('listing:transfers:gate-pack')}) AS pack,
             (SELECT s.state::text FROM market.slice s WHERE s.listing_id = ${id('listing:transfers:gate-pack')} LIMIT 1) AS settled,
             (SELECT count(*)::int FROM core.lead WHERE id = ${id('lead:gate:contact-question')} AND kind = 'contact' AND interest = 'question' AND handled_at IS NULL AND invited_at IS NULL) AS lead`)[0]
    check('gate S04: Anadolu Enerji\'s open request for prices', g.rfq === 1, `${g.rfq} open`)
    check('gate S27a: an amber hold waiting for review', g.hold === 1, `${g.hold} unreviewed`)
    check('gate S27b: the applicant\'s company check pending, no members', g.kyb === 1 && g.members === 0, `${g.kyb} pending · ${g.members} members`)
    check('gate S29: a halt in force on an instrument with no listing', g.halt === 1 && g.listings === 0, `${g.halt} in force · ${g.listings} listings`)
    check('gate S30: a settled TR↔TR trade with its proof pack', g.pack === 1 && g.settled === 'settled', `${g.pack} pack · ${g.settled ?? 'no slice'}`)
    check('gate P23e/S33e: one /contact question, new', g.lead === 1, `${g.lead}`)
  }

  // Series A: published, its prints inside the window, and the demo's print will land in its bucket.
  const seriesA = (await sql<{ state: string; prints: number; published: number; oldest: Date | null; newest: Date | null }[]>`
    SELECT s.state::text AS state,
           (SELECT count(*)::int FROM index.market_reference r
             WHERE r.instrument = s.instrument AND r.region = s.region AND r.data_class = s.data_class
               AND r.basis = 'desk_brokered' AND r.is_print) AS prints,
           (SELECT count(DISTINCT p.as_of)::int FROM index.series_point p WHERE p.series_id = s.id AND p.published_at IS NOT NULL) AS published,
           (SELECT min(r.tenor_start) FROM index.market_reference r WHERE r.instrument = s.instrument AND r.region = s.region AND r.data_class = s.data_class AND r.is_print) AS oldest,
           (SELECT max(r.tenor_start) FROM index.market_reference r WHERE r.instrument = s.instrument AND r.region = s.region AND r.data_class = s.data_class AND r.is_print) AS newest
      FROM index.series s WHERE s.id = ${id(WALKTHROUGH.seriesA.key)}`)[0]
  const [fromDay, toDay] = WALKTHROUGH.seriesA.printWindowDays
  const inWindow = !!seriesA?.oldest && !!seriesA?.newest
    && seriesA.oldest.getTime() >= fromEpoch(fromDay).getTime() - 24 * HOUR && seriesA.newest.getTime() <= fromEpoch(toDay).getTime() + 24 * HOUR
  check('Series A: published, a chart of ten days, prints inside epoch −28…−3 d',
    seriesA?.state === 'published' && seriesA.prints === WALKTHROUGH.seriesA.seededPrints && seriesA.published >= WALKTHROUGH.seriesA.publishedDays && inWindow,
    seriesA ? `${seriesA.state}, ${seriesA.prints} prints, ${seriesA.published} published days` : 'series missing')

  const ptu = (await sql<{ ends_on: string; region: string | null; data_class: string | null; verified: boolean }[]>`
    SELECT to_char(ends_on, 'YYYY-MM-DD') AS ends_on, region, data_class, verified_at IS NOT NULL AS verified
      FROM register.commitment WHERE id = ${id(WALKTHROUGH.slice.commitment)}`)[0]
  // The demo settles around epoch + 5 d; the print's tenor runs from there to expires_on.
  const tenorDays = ptu ? Math.round((Date.parse(`${ptu.ends_on}T00:00:00Z`) - fromEpoch(5).getTime()) / (24 * HOUR)) : null
  check('Northwind Azure PTU: westeurope · D2, verified, tenor inside 6-12 at settlement',
    !!ptu && ptu.region === 'westeurope' && ptu.data_class === 'D2' && ptu.verified
      && tenorDays !== null && tenorDays >= WALKTHROUGH.seriesA.minTenorDays && tenorDays <= WALKTHROUGH.seriesA.maxTenorDays,
    ptu ? `ends ${ptu.ends_on}, ~${tenorDays} days at settlement` : 'commitment missing')

  const buyer = (await sql<{ pm: number; nda: number; mirror: number; azure: number }[]>`
    SELECT (SELECT count(*)::int FROM market.buyer_payment_method WHERE tenant_id = ${id(WALKTHROUGH.slice.buyer)} AND active AND verified_at IS NOT NULL) AS pm,
           (SELECT count(*)::int FROM market.buyer_nda_acceptance WHERE tenant_id = ${id(WALKTHROUGH.slice.buyer)} AND version = 'nda-v1') AS nda,
           (SELECT count(*)::int FROM core.acknowledgement WHERE tenant_id = ${id(WALKTHROUGH.slice.buyer)} AND kind = 'mirror_intermediation_ban') AS mirror,
           (SELECT count(*)::int FROM register.provider_account WHERE tenant_id = ${id(WALKTHROUGH.slice.buyer)} AND provider = 'azure_foundry' AND revoked_at IS NULL) AS azure`)[0]
  check('Anadolu Enerji (the buyer): payment method, NDA, mirror acknowledgement, Azure account',
    buyer.pm > 0 && buyer.nda > 0 && buyer.mirror > 0 && buyer.azure > 0,
    `pm ${buyer.pm} · nda ${buyer.nda} · mirror ${buyer.mirror} · azure ${buyer.azure}`)

  const inbox = (await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM market.consent_request c JOIN market.consent_authority a ON a.id = c.authority_id
      JOIN auth."user" u ON u.id = a.provider_user_id
     WHERE u.email = ${WALKTHROUGH.users.azureAuthority} AND c.state = 'sent'`)[0].n
  check('Azure account_owner: an unanswered consent request in the inbox', inbox > 0, `${inbox} sent`)

  const waitlist = (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM core.waitlist_entry WHERE id = ${id(WALKTHROUGH.rows.waitlistEntry)} AND approved_at IS NULL AND rejected_at IS NULL`)[0].n
  check('waitlist: one pending application', waitlist === 1, `${waitlist}`)

  const fourEyes = (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.four_eyes_action WHERE kind = 'payout_destination_change' AND approved_at IS NULL`)[0].n
  check('payouts: a payout-destination change awaiting its second signer', fourEyes > 0, `${fourEyes}`)

  const precheck = (await sql<{ state: string }[]>`SELECT state::text FROM market.listing WHERE id = ${id(WALKTHROUGH.rows.anadoluPrecheckListing)}`)[0]
  check('Anadolu Enerji TRY listing waiting for its precheck (kyb_cleared)', precheck?.state === 'kyb_cleared', precheck?.state ?? 'missing')
  /* Round 3 · Stage 4: the hourly listing_advance job takes every offer with nothing holding it
     to `listed`. This one is held — its source declaration is open for compliance's review
     (0402 g_listed) — so the job leaves it for the desk's precheck (e2e full-lifecycle step 14). */
  const review = (await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM compliance.provenance_declaration
     WHERE listing_id = ${id(WALKTHROUGH.rows.anadoluPrecheckListing)} AND manual_review AND decision IS NULL`)[0].n
  check('…its source declaration open for compliance\'s review (so the job leaves it)', review === 1, `${review}`)

  const tryBook = (await sql<{ state: string; book: string; currency: string }[]>`
    SELECT s.state::text AS state, l.book::text AS book, l.settlement_currency AS currency
      FROM market.slice s JOIN market.listing l ON l.id = s.listing_id WHERE l.id = ${id(WALKTHROUGH.rows.tryMatchListing)}`)[0]
  check('TR↔TR match in the TRY book', tryBook?.book === 'try_domestic' && tryBook.currency === 'TRY', tryBook ? `${tryBook.state} · ${tryBook.book} · ${tryBook.currency}` : 'missing')

  const northwindListed = (await sql<{ state: string }[]>`SELECT state::text FROM market.listing WHERE id = ${id('listing:northwind:azure-ptu')}`)[0]
  check('Northwind Azure PTU listing at listed', northwindListed?.state === 'listed', northwindListed?.state ?? 'missing')

  // ── 3 · the table ─────────────────────────────────────────────────────────────────────
  const width = Math.max(...checks.map((c) => c.what.length))
  log('')
  log(`  ┌─ walkthrough preconditions (${ctx.scenario}) ${'─'.repeat(Math.max(0, width - 22))}`)
  for (const c of checks) log(`  │ ${c.ok ? 'ok  ' : 'FAIL'} ${c.what.padEnd(width)}  ${c.detail}`)
  log(`  └${'─'.repeat(width + 12)}`)
  log('')

  const failed = checks.filter((c) => !c.ok)
  if (failed.length && pinning) {
    throw new Error(`walkthrough: ${failed.length} precondition(s) not met — ${failed.map((c) => `${c.what} (${c.detail})`).join('; ')}`)
  }
  if (failed.length) log(`  walkthrough: ${failed.length} precondition(s) not met in the default scenario (warning only)`)
}
