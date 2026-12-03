/* The compliance area's seed (P5-H build item 5). Runs fourth in SEED_ORDER — after
   `reference`/`tenants`/`auth`, before `register`/`market-seller`/etc. Deterministic ids,
   idempotent like every other area's seed.

   THE DEMO SET (round 3, plan Part 4b; Stage 3). What compliance shows in the demo is what the
   demo's organisations carry: a sanctions near-miss on Northwind awaiting its disposition, the
   rule-tuning log, and Northwind's payout-destination change waiting for its second signer.
   The one pending waitlist applicant is db/seed/auth.ts's (Cartwright, no organisation). Every
   exhibit that needed an organisation the demo set dropped is gone with it: the throwaway
   sanctions-hit and provenance tenants, the second waitlist applicant, the pending KYB on a
   buyer, the TM1/TM7 alerts, the ladder warning and its appeal, the concentration breach, the
   CB4 and the restored halts. A demo makes any of them live.

   THE GATE'S ROWS (SEED_SCENARIO=gate only; Round 4 · Part 1, lane R1). Two sheets of the budget
   gate wait on a row the demo set does not carry, so the gate seed writes one each:
     · S27b — the company check of `tenant:gate-applicant` (db/seed/tenants.ts), pending;
     · S29  — one halt in force: new listings of neocloud_top (an instrument with no listing in
              the set, so nothing a journey trades stops), called by the head of compliance's
              coverage seat a day before the epoch and disclosed three hours later (CB4). The
              halt.spec journey's own halt is newer, so Records › Halts still leads with it.
   The amber hold S27a waits on is written by db/seed/transfers.ts, after its listing exists
   (compliance.screen_review names a market.listing, and this file runs before the market's). */
import type { SeedContext } from './index'
import { id } from './ids'
import { dateFromEpoch, fromEpoch } from './scenario'

export const SEED_NAME = 'compliance'

function tenant(key: string): string {
  return id(`tenant:${key}`)
}
function user(seat: string): string {
  return id(`user:${seat}`)
}

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const t = (days: number, hours = 0) => fromEpoch(days, hours).toISOString()

  // ── a sanctions near-miss awaiting disposition ─────────────────────────────────────
  const northwind = tenant('northwind')
  await sql`
    INSERT INTO compliance.sanctions_screen (id, tenant_id, subject_type, subject_ref, lists, result, score, screened_at, delta_run)
    VALUES (${id('sanctions:near-miss-exhibit')}, ${northwind}, 'org', ${northwind}, ARRAY['OFAC']::compliance.sanctions_list[], 'near_miss', 0.7800, ${t(-1)}, true)
    ON CONFLICT (id) DO NOTHING
  `

  // ── tuning log ────────────────────────────────────────────────────────────────────
  await sql`
    INSERT INTO compliance.tm_tuning_log (id, rule, before, after, rationale, changed_by, at)
    VALUES (${id('tm-tuning:tm1-q3')}, 'TM1', ${sql.json({ listings: 4, windowDays: 7 })}, ${sql.json({ listings: 3, windowDays: 7 })},
            'Quarterly review: the four-listing threshold missed two structuring cases the desk flagged manually.', ${user('staff-compliance')}, ${t(-30)})
    ON CONFLICT (id) DO NOTHING
  `

  // ── a pending four-eyes payout change ─────────────────────────────────────────────
  /* NORTHWIND'S OWNER ASKS, COMPLIANCE APPROVES AND APPLIES (Wave 0, 24 Sep 2026). The
     exhibit used to be a request by `staff-compliance` on whichever account sorted first —
     a request compliance could make itself, with nothing in it. A change is the owner's to
     ask for (08 §6; `settings.payout.write` is owner-only), on Northwind's own account, and
     it carries what it asks for: the new reference, the holder and jurisdiction (Northwind's
     own, as TM4 requires), and the reference it replaces. The compliance seat can approve it,
     since it did not ask. */
  const northwindAccount = id('payout:northwind')
  const nwPayout = await sql<{ ref: string; holder: string; jurisdiction: string }[]>`
    SELECT a.processor_external_account_ref AS ref, t.display_name AS holder, t.jurisdiction
      FROM compliance.trusted_payout_account a JOIN core.tenant t ON t.id = a.tenant_id
     WHERE a.id = ${northwindAccount}`
  if (nwPayout[0]) {
    const payload = {
      processor_ref: `${nwPayout[0].ref}_2`,
      holder: nwPayout[0].holder,
      jurisdiction: nwPayout[0].jurisdiction.toUpperCase(),
      from_ref: nwPayout[0].ref,
      supersedes: [] as string[],
    }
    await sql`
      INSERT INTO ops.four_eyes_action (id, kind, subject_ref, requested_by, requested_at, note, payload)
      VALUES (${id('four-eyes:payout-exhibit')}, 'payout_destination_change', ${`payout_account:${northwindAccount}`},
              ${user('northwind-owner')}, ${t(-1)}, 'exhibit — moving payouts to a new account at the same bank', ${sql.json(payload)})
      ON CONFLICT (id) DO NOTHING
    `
  } else {
    log('  compliance: no Northwind payout account yet — the pending payout-change exhibit is skipped')
  }

  // ── the gate's pending company check and halt in force (header) ──────────────────────
  const gate = ctx.scenario === 'gate'
  if (gate) {
    await sql`
      INSERT INTO compliance.kyb_check (id, tenant_id, tier_requested, status, collected, bank_account_in_own_name, bank_jurisdiction, incorporation_date, created_at)
      VALUES (${id('kyb_check:gate-applicant')}, ${tenant('gate-applicant')}, 'T2'::core.kyb_tier, 'pending'::compliance.kyb_status, '{}'::jsonb,
              true, 'TR', ${dateFromEpoch(-900)}, ${t(-2)})
      ON CONFLICT (id) DO NOTHING
    `
    await sql`
      INSERT INTO ops.halt (id, scope, scope_ref, halted_by, trigger, halted_at, disclosed_to_members_at)
      VALUES (${id('halt:gate:neocloud-listings')}, 'instrument_listings'::ops.halt_scope, 'neocloud_top', ${user('coverage-head_compliance')},
              'The provider sent a notice about this capacity; new listings wait while we check it.', ${t(-1)}, ${t(-1, 3)})
      ON CONFLICT (id) DO NOTHING
    `
  }

  log(`  compliance: sanctions near-miss 1, tuning 1, payout-destination change awaiting its second signer 1${gate ? '; gate: a pending company check 1, a halt in force 1' : ''}`)
}
