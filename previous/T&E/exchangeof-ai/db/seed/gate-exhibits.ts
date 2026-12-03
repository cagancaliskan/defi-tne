/* The gate's exhibits for the sheets no other seed gives a row (Round 4 · Part 2, W2b, lane L-GATE;
   debt register #73). SEED_SCENARIO=gate only: the e2e database, never the founder's demo.

   WHY THIS FILE. Twenty-three sheet kinds the tree names had no `VARIANTS` row in e2e/routes.ts, so
   no sweep opened them (`SHEET_DEBT`, tests/perimeter/sheets-swept.test.ts). Most of them need no row
   of their own: a form sheet (Add a rate, Add a person, Record a rule change, the provider account,
   Propose a change, Governance's seven forms) takes no id, and five record sheets open a row the
   demo set already carries — the pending sign-up (`waitlist:cartwright`, db/seed/auth.ts), Northwind's
   sanctions near-miss (db/seed/compliance.ts) and TM6 alert (db/seed/register.ts), Anadolu Enerji's
   source declaration open for review (db/seed/market-seller.ts, WALKTHROUGH.rows.anadoluPrecheckListing),
   the pending methodology proposal and the proof pack an intake sheet reads (db/seed/index-area.ts,
   db/seed/transfers.ts). Three record sheets of Compliance › To do wait on a row nothing seeds:

     · `appeals` — a penalty appeal waiting for its decision;
     · `lift`    — a request to lift a penalty, waiting for its second person;
     · `terms`   — a terms check ("Ask us to check") waiting for compliance.

   and `ladder` reads a customer organisation's penalty record, which says more with a step on it.
   This file writes those, the same way Part 1's lane R1 wrote the gate rows of S04, S27a, S27b, S29
   and S30 (inside `if (ctx.scenario === 'gate')`, deterministic ids, idempotent):

     · `tenant:gate-penalised` — Kapadokya Bulut Bilişim A.Ş., a Turkish customer that sells, with
       one owner (a seat with no password: nobody signs in as it) and one penalty: a `warning` on
       the ladder, five days before the epoch, two red screens being the trigger. It is a company of
       its own so no journey's organisation carries a penalty, and no customer page of the demo
       draws one;
     · its appeal of that warning, filed by its owner two days before the epoch, due eight days after;
     · a request to lift the warning (`lift_suspension`, the appeal's lift), asked by the compliance
       officer a day before the epoch: the head of compliance (the gate's coverage seat, the S-rows'
       measuring seat) is its second person, so the sheet draws "Approve and apply";
     · a terms check on Northwind's unverified GPU-cluster commitment (`commitment:northwind:
       gpu-cluster`, which has its Order Form and every sell term entered — 0209), asked by Northwind's
       owner a day before the epoch. No journey reads that commitment; compliance.spec's member-file
       test computes Northwind's oldest open item from the database, so it stays right.

   None of those is a listing, a slice or a seat that signs in: the Market, the desk's Today, the
   buyer's quarter (db/seed/transfers.ts "THE EPOCH'S QUARTER") and every customer journey read
   exactly what they read before. Compliance › To do gains three rows (appeal, lift, terms), and
   Admin › Organisations one organisation.

   THE CARVE-OUT EXHIBIT (S31c; Round 4 · Part 2, carve-out as consent, 0609). The provider request
   sheet draws "Recorded under your standing carve-out" ([data-carve-out-recorded]) only for a slice
   whose consent was recorded under a signed, APPLIED standing carve-out, and nothing seeds one: the
   demo's azure intra_group carve-out (db/seed/provider.ts) is signed but not applied — desk.spec puts
   it into effect live and must find it pending. So, under `gate` only:

     · `carve_out_proposal:gate:azure:intra-group-try` — a second azure carve-out for the intra_group
       class of azure_ptu, capped at 4,150 TRY a quarter: signed by the consent authority (the row's
       shape is the demo's, one INSERT with its signature) and put into effect by the desk lead the way
       Admin › Rules does it (lib/actions/desk/providers.ts applyCarveOutHandler: azure_ptu's effective
       rule reads `consent_status = 'standing'`, the proposal is stamped `applied_at`). The rule flip is
       the real consequence of applying a carve-out, and it is what desk.spec's apply does to the e2e
       database anyway; the Market's instrument card then reads "Pre-approved by the provider";
     · `listing:gate:carve-out` — one PTU-month of Anadolu Enerji's reservation, TR↔TR, sold to the
       personal account (Nilay Aksoy — the seed's one intra-group pair: her card pays from the account
       Anadolu Enerji is paid into, db/seed/transfers.ts `intra-group`), matched by the desk on day −78
       (the quarter BEFORE the epoch's, so the Buy sheet's quarter count is untouched), its consent
       request sent two hours later and RECORDED UNDER THE CARVE-OUT in the same transaction
       (sendConsentRequest's covered branch: the letter is a notice, the slice is `consented` and
       funded), then executed and settled like `intra-group`, so no delivery waits on the provider's
       list and no state is overdue at the epoch. The cap is the exhibit's own amount, 1 × 4,150 TRY.
       What keeps another slice from being consented under it is NOT the class and NOT the quarter:
       market.carve_out_gap (0609) never reads the class, and this exhibit's own consent falls in the
       quarter BEFORE the epoch's, so the epoch's quarter has the whole 4,150 TRY of headroom. It is
       (a) the currency — every journey lists Northwind's USD commitment (currency_mismatch) — and
       (b) the amount: the other seeded TRY azure slices are 100 units, which gives cap_exceeded
       (tests/db/gate-exhibits.test.ts pins exactly that). LATENT EXPOSURE, for whoever writes the
       next journey: on the gate database, a TRY azure_ptu slice of 4,150 TRY or less whose consent
       is requested in the epoch's quarter (one unit at the corridor's 1,200 TRY floor, say) is
       consented at once under this carve-out, with no per-transaction letter. Give it more units,
       or list it in another currency.
       Only the consent request of this listing opens the S31c sheet (e2e/routes.ts
       `provider.root#sheet:request:carve-out`).

   THE REFUND-NOW EXHIBIT (Round 4 · Part 3 · Stage A, lane L3a; founder F7; 03 §5, Invariant 2). Compliance ›
   To do's `refund` sheet reads a collection at the refund clock's day 28 — executed, never paid out, never
   refunded (lib/queries/compliance/refund-now.ts) — and nothing seeds one: every settled exhibit was paid
   out. So, under `gate` only, `listing:gate:refund-now` — 100 PTU-months of Anadolu Enerji's reservation,
   TR↔TR, sold to Bosphorus like `gate-pack`, matched by the desk on day −82 (the quarter BEFORE the
   epoch's, so the Buy sheet's quarter count is untouched; tests/db/gate-quarter-buy.test.ts), its consent
   letter sent two hours later, consented by the provider the next day (the buyer's money collected: the
   settlement row), executed on day −79 and NEVER settled. The clock's day-28 mark is then stamped on
   the settlement (`refund_clock_stage = 'day28'`), exactly what lib/actions/transfers/core/refund-clock.ts
   writes once when a halt covers the payout on day 28 and refunds nothing (`refund.due_halted`, Sev-1).
   No halt is seeded with it: a seller halt on Anadolu Enerji would stop every payout of hers that the
   desk journeys settle live, and a settlement-run halt on Bosphorus the same — so the exhibit reads as
   the halt restored after the mark (the clock marks a stage once and never returns to it): the sheet
   draws "Not paid out by the refund deadline" and the two-person refund is its way out. The desk's
   Today carries one more row for it (an executed payout past its deadline), one row among the list's
   and never its filled button (the first counted row's, components/staff/staff-rows.tsx). Its 100 units
   at the TR price give the carve-out's `cap_exceeded`, like the other TRY azure slices (above).

   THE WEEKLY FIGURES (debt #66, L-DESK's hand-off). Desk › Reports › Weekly review draws a "Last week"
   column only when desk.weekly_figure holds a row for the Monday before the current week; without
   one it draws the footnote "Last week: not saved" and the budget sweep measures only that. So,
   under `gate` only, the eleven snapshot figures are saved under that Monday, recorded at 00:05 on
   the Monday the job would have run (the figures are [EST] round numbers, not a reading of the seed).

   NOT SEEDED, on purpose (L-PROVIDER's hand-off, debt #67). The provider rail draws Briefing only
   when the stranding curve clears the anonymity rule (lib/queries/provider/briefing.ts: at least
   five azure_ptu customers with a stranding forecast, none above the share cap). The gate has too
   few, and a cleared curve needs new customer organisations, commitments and forecasts that the
   Market, Register and Admin lists would then carry; provider.spec also reads the uncleared page.
   The budget sweep therefore measures a two-entry provider rail (Requests, Your record) and not
   one with Briefing in it. Recorded as not-measured for the debt register.

   e2e/routes.ts names every row by its seed id; tests/db/gate-exhibits.test.ts seeds `gate` on a
   clone twice and checks each exhibit, each `VARIANTS` id the 23 kinds open, the carve-out consent's
   basis, and that a second run adds nothing. */
import type { SeedContext } from './index'
import { id } from './ids'
import { dateFromEpoch, fromEpoch } from './scenario'

export const SEED_NAME = 'gate-exhibits'

/** The seed names every exhibit row goes by (e2e/routes.ts and the db test read them). */
export const GATE_EXHIBIT_NAMES = {
  tenant: 'tenant:gate-penalised',
  owner: 'user:gate-penalised-owner',
  member: 'member:gate-penalised-owner',
  warning: 'sanction_event:gate-penalised:warning',
  appeal: 'appeal:gate-penalised:warning',
  lift: 'four_eyes_action:gate-penalised:lift',
  termsCheck: 'verification_request:gate:northwind:gpu-cluster',
  termsCommitment: 'commitment:northwind:gpu-cluster',
  /* The carve-out exhibit (header): the applied carve-out, its signature, and the slice consented
     under it — its listing, commitment and Order Form. */
  carveOut: 'carve_out_proposal:gate:azure:intra-group-try',
  carveOutSignature: 'document:gate:azure:carve-out-intra-group-try',
  carveOutListing: 'listing:gate:carve-out',
  carveOutCommitment: 'commitment:anadolu-enerji:gate-carve-out',
  carveOutOrderForm: 'document:anadolu-enerji:gate-carve-out',
  /* The refund-now exhibit (header): the collection at the clock's day 28 — its listing, commitment
     and Order Form. The slice is the sheet's id; e2e/routes.ts finds it by the listing. */
  refundListing: 'listing:gate:refund-now',
  refundCommitment: 'commitment:anadolu-enerji:gate-refund-now',
  refundOrderForm: 'document:anadolu-enerji:gate-refund-now',
} as const

/** The carve-out exhibit's figures [EST], sized for the gate: one PTU-month at the TR↔TR book's
 *  price of the other gate exhibits, and a cap equal to exactly that amount (header: why). */
const CARVE_OUT = {
  units: '1.000000',
  price: '4150.0000000000',
  capPerQuarter: '4150.000000',
  /** The match, in the quarter before the epoch's (transfers.ts "THE EPOCH'S QUARTER"); the request
   *  two hours on, the execution and the settlement the days after — the demo's `intra-group` cadence. */
  matchDay: -78,
  executeDay: -76,
  settleDay: -75,
  /** The TR↔TR commitment's terms, the figures db/seed/transfers.ts gives every TR exhibit. */
  tr: { amount: '2580000.000000', committedRate: '6450.0000000000', floor: '1200.0000000000', ceiling: '6100.0000000000' },
} as const

/** The refund-now exhibit's figures: `gate-pack`'s (db/seed/transfers.ts) — 100 units at the TR↔TR
 *  book's price — on days in the quarter before the epoch's, after gate-pack's own clock steps
 *  (to day −83) and before the carve-out's (from day −78), so the business clock only moves forward
 *  inside this file. The collection is 81 days old at the epoch: long past the clock's day 28. */
const REFUND_NOW = {
  units: '100.000000',
  price: '4150.0000000000',
  matchDay: -82,
  consentDay: -81,
  executeDay: -79,
} as const

const PENALISED = {
  name: 'Kapadokya Bulut Bilişim A.Ş.',
  slug: 'gate-penalised',
  /* Not 'Deniz Kaya': e2e/fixtures/personal.ts makes a person of that name, and two people of one name
   on Admin › People and the compliance files would confuse whoever reads them (or the shots). */
  owner: { name: 'Selin Aydın', email: 'selin.aydin@kapadokya-bulut.example' },
} as const

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  if (ctx.scenario !== 'gate') return
  const t = (days: number, hours = 0) => fromEpoch(days, hours).toISOString()
  const N = GATE_EXHIBIT_NAMES
  const tenantId = id(N.tenant)
  const ownerId = id(N.owner)

  // ── the penalised seller: the organisation, then its one owner (no credential) ─────────────
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO auth.organization (id, name, slug, created_at)
      VALUES (${tenantId}, ${PENALISED.name}, ${PENALISED.slug}, ${t(-240)})
      ON CONFLICT (id) DO NOTHING
    `
    await tx`
      INSERT INTO core.tenant (
        id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address,
        registration_number, primary_timezone, seller_since, created_at, account_kind
      ) VALUES (
        ${tenantId}, ${PENALISED.slug}, ${PENALISED.name}, 'customer'::core.org_type, 'T2'::core.kyb_tier, 'TR', 'TR',
        ${sql.json({ line1: 'Uçhisar Caddesi 4', city: 'Nevşehir', postalCode: '50240', country: 'TR' })},
        'REG-GATE-PENALISED', 'Europe/Istanbul', ${dateFromEpoch(-200)}, ${t(-240)}, 'company'::core.account_kind
      )
      ON CONFLICT (id) DO NOTHING
    `
  })
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO auth."user" (id, name, email, email_verified, status, locale, role, created_at, updated_at)
      VALUES (${ownerId}, ${PENALISED.owner.name}, ${PENALISED.owner.email}, true, 'active', 'tr', 'viewer', ${t(-240)}, ${t(-240)})
      ON CONFLICT (id) DO NOTHING
    `
    await tx`
      INSERT INTO auth.member (id, organization_id, user_id, role, created_at)
      VALUES (${id(N.member)}, ${tenantId}, ${ownerId}, 'owner', ${t(-240)})
      ON CONFLICT (id) DO NOTHING
    `
  })

  // ── its penalty, its appeal, and the lift waiting for a second person ─────────────────────
  const warningId = id(N.warning)
  await sql`
    INSERT INTO compliance.sanction_event (id, tenant_id, step, trigger, evidence, authority_user_id, public, at)
    VALUES (${warningId}, ${tenantId}, 'warning'::compliance.sanction_step, 'Two offers screened red inside thirty days.',
            ${sql.json({ redScreens: 2, windowDays: 30 })}, ${id('user:staff-compliance')}, false, ${t(-5)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO compliance.appeal (id, tenant_id, sanction_event_id, filed_by, filed_at, due_at)
    VALUES (${id(N.appeal)}, ${tenantId}, ${warningId}, ${ownerId}, ${t(-2)}, ${t(8)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO ops.four_eyes_action (id, kind, subject_ref, requested_by, requested_at, note)
    VALUES (${id(N.lift)}, 'lift_suspension'::ops.four_eyes_kind, ${`sanction_event:${warningId}`}, ${id('user:staff-compliance')}, ${t(-1)},
            'The two prices were a currency mistake the seller corrected the same day.')
    ON CONFLICT (id) DO NOTHING
  `

  // ── a terms check waiting for compliance, on Northwind's GPU cluster ──────────────────────
  const commitment = (await sql<{ version: number; ready: boolean }[]>`
    SELECT c.version, (c.source_document_id IS NOT NULL AND c.data_quality::text <> 'verified'
                       AND NOT (c.terms_pending && ARRAY['committed_rate', 'model_locked']::text[])) AS ready
      FROM register.commitment c WHERE c.id = ${id(N.termsCommitment)}`)[0]
  if (!commitment?.ready) {
    throw new Error(`db/seed/gate-exhibits: ${N.termsCommitment} is ${commitment ? 'verified, without its Order Form, or missing a sell term' : 'missing'} — the terms-check exhibit needs an unverified commitment with its Order Form`)
  }
  await sql`
    INSERT INTO register.verification_request (id, tenant_id, commitment_id, commitment_version, requested_by, requested_at, state, party_name)
    SELECT ${id(N.termsCheck)}, c.tenant_id, c.id, c.version, ${id('user:northwind-owner')}, ${t(-1)}, 'open', t.display_name
      FROM register.commitment c JOIN core.tenant t ON t.id = c.tenant_id
     WHERE c.id = ${id(N.termsCommitment)}
       AND NOT EXISTS (SELECT 1 FROM register.verification_request v WHERE v.commitment_id = c.id AND v.state = 'open')
    ON CONFLICT (id) DO NOTHING
  `

  // ── last week's saved snapshot, so Weekly review draws its "Last week" column (header) ────
  // The Monday before the epoch's week, as lib/queries/desk/friday.ts `lastWeekStart` reads it (a
  // Monday: date_trunc('week') is ISO). Recorded 00:05 UTC on the epoch's Monday, as the job would
  // have run, and never after the epoch itself.
  await sql`
    INSERT INTO desk.weekly_figure (week_start, figure_code, reading, recorded_at)
    SELECT w.monday - 7, f.code, f.reading,
           LEAST(w.monday::timestamp AT TIME ZONE 'UTC' + interval '5 minutes', ${ctx.epoch}::timestamptz)
      FROM (SELECT date_trunc('week', ${ctx.epoch}::timestamptz AT TIME ZONE 'UTC')::date AS monday) w,
           (VALUES ('market.listings_attested', 9::numeric), ('market.slices_matched', 5), ('market.slices_consented', 4),
                   ('market.slices_executed', 3), ('market.slices_printed', 3), ('provider.consents_sent', 6),
                   ('provider.consents_received', 5), ('provider.median_days_to_consent', 3), ('provider.closed_slices', 3),
                   ('provider.providers_with_closed_slice', 2), ('monthly.fill_rate', 62.5)) AS f(code, reading)
    ON CONFLICT (week_start, figure_code) DO NOTHING
  `

  log(`  gate-exhibits: ${PENALISED.name} (one owner, a warning, its appeal, a lift waiting for a second person); a terms check on Northwind's GPU cluster; last week's saved figures`)

  await seedRefundNowExhibit(ctx)
  await seedCarveOutExhibit(ctx)
}

/* ── the refund-now exhibit (header: THE REFUND-NOW EXHIBIT) ────────────────────────────── */

/** SEED = PRODUCT PATH, like the carve-out's below: `createMatch`, `sendConsentRequest` (the
 *  per-transaction letter), the provider's `recordProviderResponse` — which collects the buyer's
 *  money and writes the settlement row — and `recordExecution`; then no settle, and the clock's
 *  day-28 mark stamped on the unreleased collection (header: why no halt). What is hand-entered is
 *  what a person enters before the lifecycle starts: the commitment, its Order Form, the listing
 *  already `listed`, the attestation. Idempotent: a listing that already carries a slice past
 *  `matched` is skipped (a slice left at `matched` by an interrupted run continues from the letter). */
async function seedRefundNowExhibit(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const N = GATE_EXHIBIT_NAMES
  const t = (days: number, hours = 0) => fromEpoch(days, hours).toISOString()
  const tenant = (slug: string) => id(`tenant:${slug}`)
  const user = (key: string) => id(`user:${key}`)
  const k = (s: string) => `seed:gate-exhibits:refund-now:${s}`

  const seller = 'anadolu-enerji'
  const buyer = 'bosphorus'
  const providerOrg = 'provider-azure'
  const listingId = id(N.refundListing)
  const commitmentId = id(N.refundCommitment)

  // ── the seller's commitment and its listing, as a person entered them (transfers.ts' shape) ─
  const sellerSigner = (await sql<{ user_id: string }[]>`
    SELECT user_id FROM auth.member WHERE organization_id = ${tenant(seller)} ORDER BY (role = 'signing_officer') DESC, (role = 'owner') DESC LIMIT 1`)[0]
  const buyerOfficer = (await sql<{ user_id: string }[]>`
    SELECT user_id FROM auth.member WHERE organization_id = ${tenant(buyer)} ORDER BY (role = 'buyer_officer') DESC, (role = 'owner') DESC LIMIT 1`)[0]
  if (!sellerSigner || !buyerOfficer) throw new Error(`db/seed/gate-exhibits: the refund-now exhibit needs a seat at ${seller} and at ${buyer}`)
  const day = REFUND_NOW.matchDay
  await sql`
    INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
    VALUES (${id(N.refundOrderForm)}, ${tenant(seller)}, 'commitment_order_form', ${`seed/${seller}/gate-refund-now.pdf`},
            ${'b'.repeat(64)}, 20480, 'application/pdf', ${sellerSigner.user_id}, ${t(-300)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO register.commitment (id, tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, rollover,
                                     source_document_id, committed_rate, committed_rate_unit, committed_rate_currency,
                                     data_quality, verified_by, verified_at)
    VALUES (${commitmentId}, ${tenant(seller)}, 'azure_foundry'::register.provider_kind, 'reserved_throughput',
            'Azure OpenAI PTU rezervasyonu — beşinci sipariş (TRY)', ${CARVE_OUT.tr.amount}, 'TRY',
            ${dateFromEpoch(-240)}, ${dateFromEpoch(200)}, 'forfeit', ${id(N.refundOrderForm)},
            ${CARVE_OUT.tr.committedRate}, 'PTU-month', 'TRY', 'verified', ${sellerSigner.user_id}, ${t(-230)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO market.listing (id, tenant_id, commitment_id, instrument_rule_id, state, units, units_available, unit,
                                divisible, price_mode_at_listing, constraints, economic_structure, committed_rate,
                                committed_rate_currency, expires_on, transfer_by, seller_kyb_tier, settlement_currency,
                                jurisdiction_pair, book, corridor_ceiling, corridor_floor, corridor_status,
                                corridor_reference_basis, corridor_computed_at, screen_band, screen_comparator_kind,
                                screened_at, intake_at, attested_at, kyb_cleared_at, consent_precheck_at, listed_at)
    VALUES (${listingId}, ${tenant(seller)}, ${commitmentId}, ${id('instrument_rule:azure_ptu')}, 'listed'::market.listing_state,
            ${REFUND_NOW.units}, ${REFUND_NOW.units}, 'PTU-month', false, 'desk', '{}'::jsonb, 'prepaid',
            ${CARVE_OUT.tr.committedRate}, 'TRY', ${dateFromEpoch(200)}, ${dateFromEpoch(150)}, 'T2', 'TRY',
            'TR-TR', 'try_domestic', ${CARVE_OUT.tr.ceiling}, ${CARVE_OUT.tr.floor}, 'open',
            -- NULL, not a comparator kind: this fixture states its ceiling and floor and computed no
            -- corridor from a reference (transfers.ts, the same column).
            NULL, ${t(day - 3)}, 'green'::market.screen_band, 'list_rate_equivalent',
            ${t(day - 3)}, ${t(day - 6)}, ${t(day - 5)}, ${t(day - 4)}, ${t(day - 3)}, ${t(day - 2)})
    ON CONFLICT (id) DO NOTHING
  `

  // ── the lifecycle, through the product's own operations, stopped before the payout ────────
  const existing = (await sql<{ id: string; state: string }[]>`
    SELECT id, state::text AS state FROM market.slice WHERE listing_id = ${listingId} ORDER BY matched_at LIMIT 1`)[0]
  if (existing && existing.state !== 'matched') {
    log(`  gate-exhibits: the refund-now collection (day 28, never paid out); its slice already present (${existing.state})`)
    return
  }

  const { loadClockOverride } = await import('@/lib/db/client')
  const { adapters } = await import('@/adapters')
  const match = await import('@/lib/actions/transfers/core/match')
  const consent = await import('@/lib/actions/transfers/core/consent')
  const execution = await import('@/lib/actions/transfers/core/execution')
  const setClock = async (at: Date) => {
    await sql.begin(async (tx) => {
      await tx`SELECT set_config('app.env', 'dev', true)`
      await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${at}, now())
               ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
    })
    await loadClockOverride()
  }
  const staffOrg = tenant('te-staff')
  const desk = { userId: user('staff-desk'), role: 'desk' as const, tenantId: staffOrg, orgType: 'te_staff' as const }
  const authority = { userId: user(`${providerOrg}-authority`), role: 'account_owner' as const, tenantId: tenant(providerOrg), orgType: 'provider' as const }
  const engineer = { userId: user(`${providerOrg}-engineer`), role: 'provider_engineer' as const, tenantId: tenant(providerOrg), orgType: 'provider' as const }
  const say = (step: string, s: { status: string; code?: string }, code?: string) => {
    if (s.status !== 'ok' || (code && s.code !== code)) throw new Error(`gate-exhibits seed: refund-now ${step} → ${JSON.stringify(s)}`)
  }

  const a = await adapters()
  await a.attestation.arm({ commitmentRef: commitmentId, instrument: 'azure_ptu', remaining: '100.000000', remainingUnit: 'PTU-month' })
  try {
    await setClock(fromEpoch(day))
    let sliceId: string
    if (existing) {
      sliceId = existing.id
    } else {
      const matched = await match.createMatch(
        { listingId, buyerTenantId: tenant(buyer), pricePerUnit: REFUND_NOW.price, priceMode: 'desk' },
        { ...desk, idempotencyKey: k('match') },
      )
      say('match', matched)
      sliceId = (matched as { data: { sliceId: string } }).data.sliceId
    }
    // The per-transaction letter — `consent_requested`, never `consented`: a slice consented at once
    // would be one the carve-out below covers, and the exhibit would be the wrong one (header).
    await setClock(fromEpoch(day, 2))
    say('consent request', await consent.sendConsentRequest({ sliceId, authorityId: id('consent_authority:azure') }, { ...desk, idempotencyKey: k('request') }), 'consent_requested')
    // The provider consents: the buyer's money is collected and the settlement row written.
    await setClock(fromEpoch(REFUND_NOW.consentDay))
    say('consent', await consent.recordProviderResponse({ sliceId, outcome: 'consented' }, { ...authority, idempotencyKey: k('consent') }), 'consented')
    await setClock(fromEpoch(REFUND_NOW.executeDay))
    say('execution', await execution.recordExecution(
      { sliceId, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: `${buyer}-azure-tenant` },
      { ...engineer, idempotencyKey: k('execute') },
    ))
    // The clock's day-28 mark, as refund-clock.ts stamps it once on a collection a halt kept from
    // the refund (header: THE REFUND-NOW EXHIBIT). Never paid out, never refunded: the sheet's row.
    const marked = await sql`
      UPDATE market.settlement SET refund_clock_stage = 'day28'
       WHERE slice_id = ${sliceId} AND payout_at IS NULL AND refunded_at IS NULL AND funds_collected_at IS NOT NULL`
    if (marked.count !== 1) throw new Error(`gate-exhibits seed: refund-now has no unreleased collection to mark (${marked.count} rows)`)
  } finally {
    await setClock(ctx.epoch)
  }
  log(`  gate-exhibits: the refund-now collection (${REFUND_NOW.units} PTU-month, TRY, executed on day ${REFUND_NOW.executeDay}, at the clock's day 28 and never paid out)`)
}

/* ── the carve-out exhibit (header: THE CARVE-OUT EXHIBIT) ──────────────────────────────── */

/** SEED = PRODUCT PATH (db/seed/transfers.ts): the slice is driven through the same operations the
 *  pages call — `createMatch`, then `sendConsentRequest`, whose covered branch records the consent
 *  under the applied carve-out, then `recordExecution` and `settle` — with the business clock moved
 *  the way `pnpm clock advance` moves it, and put back to the epoch at the end. What is hand-entered
 *  is what a person enters before the lifecycle starts: the carve-out as the provider signs it and
 *  the desk applies it, the commitment, the listing already `listed`, the attestation. Idempotent:
 *  the carve-out's rows are `ON CONFLICT DO NOTHING`, the apply is a no-op on a rule already
 *  standing, and a listing that already carries a slice is skipped (a slice left at `matched` by an
 *  interrupted run continues from the consent request). */
async function seedCarveOutExhibit(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const N = GATE_EXHIBIT_NAMES
  const t = (days: number, hours = 0) => fromEpoch(days, hours).toISOString()
  const tenant = (slug: string) => id(`tenant:${slug}`)
  const user = (key: string) => id(`user:${key}`)
  const k = (s: string) => `seed:gate-exhibits:carve-out:${s}`

  const seller = 'anadolu-enerji'
  const buyer = 'personal-tr'
  const providerOrg = 'provider-azure'
  const authorityUser = user(`${providerOrg}-authority`)
  const listingId = id(N.carveOutListing)
  const commitmentId = id(N.carveOutCommitment)
  const proposalId = id(N.carveOut)

  // ── the carve-out: signed by the consent authority, put into effect by the desk lead ───────
  // The row's shape is the demo's own (db/seed/provider.ts): one INSERT carrying its signature,
  // so no terms hash is stamped (0803 stamps it at a signing UPDATE; a row signed this way keeps a
  // NULL hash, exactly like the demo's). The class is the demo's: the buyer below is the one
  // intra-group pair the seed has.
  await sql`
    INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
    VALUES (${id(N.carveOutSignature)}, ${tenant(providerOrg)}, 'carve_out_signature', 'seed/provider-azure/gate-carve-out-intra-group-try.pdf',
            ${'e'.repeat(64)}, 4096, 'application/pdf', ${authorityUser}, ${t(-81)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO market.carve_out_proposal (id, provider, instrument, class, cap_per_quarter, cap_currency,
                                           evidence_pack_as_consent_record, proposed_by_tenant_id, proposed_by_user_id,
                                           proposed_at, signed_by_user_id, signed_at, signed_document_id,
                                           applied_at, applied_by_user_id, note)
    VALUES (${proposalId}, 'azure_foundry', 'azure_ptu', 'intra_group', ${CARVE_OUT.capPerQuarter}, 'TRY', true,
            ${tenant(providerOrg)}, ${authorityUser}, ${t(-82)}, ${authorityUser}, ${t(-81)}, ${id(N.carveOutSignature)},
            ${t(-80)}, ${user('staff-desk-lead')},
            'gate exhibit [EST] — a carve-out in effect, so one slice is consented under it (0609; S31c)')
    ON CONFLICT (id) DO NOTHING
  `
  // What Admin › Rules does when the desk puts a carve-out into effect (lib/actions/desk/providers.ts
  // applyCarveOutHandler): the provider's effective rule for the instrument reads `standing`.
  await sql`
    UPDATE market.instrument_rule
       SET consent_status = 'standing'::market.consent_status
     WHERE provider = 'azure_foundry'::register.provider_kind
       AND instrument = 'azure_ptu'::market.instrument_kind
       AND (effective_to IS NULL OR effective_to > ${t(-80)}::timestamptz)
       AND consent_status <> 'standing'::market.consent_status
  `

  // ── the seller's commitment and its listing, as a person entered them (transfers.ts' shape) ─
  const sellerSigner = (await sql<{ user_id: string }[]>`
    SELECT user_id FROM auth.member WHERE organization_id = ${tenant(seller)} ORDER BY (role = 'signing_officer') DESC, (role = 'owner') DESC LIMIT 1`)[0]
  const buyerOfficer = (await sql<{ user_id: string }[]>`
    SELECT user_id FROM auth.member WHERE organization_id = ${tenant(buyer)} ORDER BY (role = 'buyer_officer') DESC, (role = 'owner') DESC LIMIT 1`)[0]
  if (!sellerSigner || !buyerOfficer) throw new Error(`db/seed/gate-exhibits: the carve-out exhibit needs a seat at ${seller} and at ${buyer}`)
  const day = CARVE_OUT.matchDay
  await sql`
    INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
    VALUES (${id(N.carveOutOrderForm)}, ${tenant(seller)}, 'commitment_order_form', ${`seed/${seller}/gate-carve-out.pdf`},
            ${'b'.repeat(64)}, 20480, 'application/pdf', ${sellerSigner.user_id}, ${t(-300)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO register.commitment (id, tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, rollover,
                                     source_document_id, committed_rate, committed_rate_unit, committed_rate_currency,
                                     data_quality, verified_by, verified_at)
    VALUES (${commitmentId}, ${tenant(seller)}, 'azure_foundry'::register.provider_kind, 'reserved_throughput',
            'Azure OpenAI PTU rezervasyonu — grup içi devir, kalıcı istisna (TRY)', ${CARVE_OUT.tr.amount}, 'TRY',
            ${dateFromEpoch(-240)}, ${dateFromEpoch(200)}, 'forfeit', ${id(N.carveOutOrderForm)},
            ${CARVE_OUT.tr.committedRate}, 'PTU-month', 'TRY', 'verified', ${sellerSigner.user_id}, ${t(-230)})
    ON CONFLICT (id) DO NOTHING
  `
  await sql`
    INSERT INTO market.listing (id, tenant_id, commitment_id, instrument_rule_id, state, units, units_available, unit,
                                divisible, price_mode_at_listing, constraints, economic_structure, committed_rate,
                                committed_rate_currency, expires_on, transfer_by, seller_kyb_tier, settlement_currency,
                                jurisdiction_pair, book, corridor_ceiling, corridor_floor, corridor_status,
                                corridor_reference_basis, corridor_computed_at, screen_band, screen_comparator_kind,
                                screened_at, intake_at, attested_at, kyb_cleared_at, consent_precheck_at, listed_at)
    VALUES (${listingId}, ${tenant(seller)}, ${commitmentId}, ${id('instrument_rule:azure_ptu')}, 'listed'::market.listing_state,
            ${CARVE_OUT.units}, ${CARVE_OUT.units}, 'PTU-month', false, 'desk', '{}'::jsonb, 'prepaid',
            ${CARVE_OUT.tr.committedRate}, 'TRY', ${dateFromEpoch(200)}, ${dateFromEpoch(150)}, 'T2', 'TRY',
            'TR-TR', 'try_domestic', ${CARVE_OUT.tr.ceiling}, ${CARVE_OUT.tr.floor}, 'open',
            -- NULL, not a comparator kind: this fixture states its ceiling and floor and computed no
            -- corridor from a reference (transfers.ts, the same column).
            NULL, ${t(day - 3)}, 'green'::market.screen_band, 'list_rate_equivalent',
            ${t(day - 3)}, ${t(day - 6)}, ${t(day - 5)}, ${t(day - 4)}, ${t(day - 3)}, ${t(day - 2)})
    ON CONFLICT (id) DO NOTHING
  `

  // ── the lifecycle, through the product's own operations ───────────────────────────────────
  const existing = (await sql<{ id: string; state: string }[]>`
    SELECT id, state::text AS state FROM market.slice WHERE listing_id = ${listingId} ORDER BY matched_at LIMIT 1`)[0]
  if (existing && existing.state !== 'matched') {
    log(`  gate-exhibits: the carve-out (azure_ptu in effect, capped at TRY ${CARVE_OUT.capPerQuarter} a quarter); its slice already present (${existing.state})`)
    return
  }

  const { loadClockOverride } = await import('@/lib/db/client')
  const { adapters } = await import('@/adapters')
  const match = await import('@/lib/actions/transfers/core/match')
  const consent = await import('@/lib/actions/transfers/core/consent')
  const execution = await import('@/lib/actions/transfers/core/execution')
  const settlement = await import('@/lib/actions/transfers/core/settlement')
  const setClock = async (at: Date) => {
    await sql.begin(async (tx) => {
      await tx`SELECT set_config('app.env', 'dev', true)`
      await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${at}, now())
               ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
    })
    await loadClockOverride()
  }
  const staffOrg = tenant('te-staff')
  const desk = { userId: user('staff-desk'), role: 'desk' as const, tenantId: staffOrg, orgType: 'te_staff' as const }
  const engineer = { userId: user(`${providerOrg}-engineer`), role: 'provider_engineer' as const, tenantId: tenant(providerOrg), orgType: 'provider' as const }
  const say = (step: string, s: { status: string; code?: string }, code?: string) => {
    if (s.status !== 'ok' || (code && s.code !== code)) throw new Error(`gate-exhibits seed: carve-out ${step} → ${JSON.stringify(s)}`)
  }

  const a = await adapters()
  await a.attestation.arm({ commitmentRef: commitmentId, instrument: 'azure_ptu', remaining: '100.000000', remainingUnit: 'PTU-month' })
  try {
    await setClock(fromEpoch(day))
    let sliceId: string
    if (existing) {
      sliceId = existing.id
    } else {
      const matched = await match.createMatch(
        { listingId, buyerTenantId: tenant(buyer), pricePerUnit: CARVE_OUT.price, priceMode: 'desk' },
        { ...desk, idempotencyKey: k('match') },
      )
      say('match', matched)
      sliceId = (matched as { data: { sliceId: string } }).data.sliceId
    }
    // The covered branch: the request is a notice, the consent is recorded under the carve-out in
    // the same transaction and the slice is `consented` and funded — the answer is `consented`,
    // never `consent_requested`. Anything else means the carve-out does not cover (the audit row
    // names why), and the exhibit is wrong rather than quietly a per-transaction request.
    await setClock(fromEpoch(day, 2))
    say('consent under the carve-out', await consent.sendConsentRequest({ sliceId, authorityId: id('consent_authority:azure') }, { ...desk, idempotencyKey: k('request') }), 'consented')
    await setClock(fromEpoch(CARVE_OUT.executeDay))
    say('execution', await execution.recordExecution(
      { sliceId, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: `${buyer}-azure-tenant` },
      { ...engineer, idempotencyKey: k('execute') },
    ))
    await setClock(fromEpoch(CARVE_OUT.settleDay))
    say('settle', await settlement.settle({ sliceId }, { ...desk, idempotencyKey: k('settle') }))
  } finally {
    await setClock(ctx.epoch)
  }
  log(`  gate-exhibits: the carve-out (azure_ptu in effect, capped at TRY ${CARVE_OUT.capPerQuarter} a quarter) and one slice consented under it, settled`)
}
