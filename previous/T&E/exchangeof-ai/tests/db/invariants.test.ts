/* The introspection test the plan asks for: every invariant that is supposed to be a named
   object in the database IS one, by name. A CHECK that is silently dropped in a later
   migration, or a trigger that a rewrite forgets to re-create, fails here rather than in
   production. Each entry cites the invariant it carries. */
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'

const db = testDatabase('invariants')

const CONSTRAINTS: [string, string, string][] = [
  ['market.settlement', 'settlement_payout_within_28_days', 'Invariant 2 — payout ≤ 28 days after funds collected'],
  ['market.settlement', 'settlement_payout_never_netted', 'Invariant 2 — payout = abs(transfer), never netted'],
  ['market.slice', 'slice_consent_before_execution', 'Invariant 3 — consented_at < executed_at'],
  ['market.slice', 'slice_execution_before_settlement', 'Invariant 3 — executed_at < settled_at'],
  ['market.slice', 'slice_delivery_is_immediate', 'Invariant 4 — no forward delivery'],
  ['market.listing', 'listing_delivery_is_immediate', 'Invariant 4 — no forward delivery'],
  ['market.listing', 'listing_try_book', 'Invariant 7 — TR-TR ⇔ TRY'],
  ['market.listing', 'listing_book_matches_pair', 'Invariant 7 — try_domestic ⇔ TR-TR'],
  ['market.listing', 'listing_desk_never_principal', 'Invariant 10 — T&E is never a principal'],
  ['index.market_reference', 'market_reference_desk_brokered_evidence', 'Invariant 11 — a print needs its evidence'],
  ['index.market_reference', 'market_reference_non_negative_unless_print', 'ADR-13 — negative prints, non-negative posted'],
  ['index.series_point', 'series_point_threshold', 'Invariant 20 — 5 / 3 / 0.40 / 0.30'],
  ['index.series_point', 'series_point_one_revision', 'Invariant 20 — one revision'],
  ['index.series_point', 'series_point_revision_window', 'Invariant 20 — inside 48 hours, before lock'],
  ['desk.deal', 'baseline_before_engagement', 'Invariant 19 — no engagement without a frozen baseline'],
  ['desk.deal', 'deal_fee_rate_band', 'Invariant 19 — fee rate between 5% and 25%'],
  ['desk.recovery_event', 'recovery_evidence_uri_present', 'Invariant 19 — a recovery has evidence'],
  ['desk.fee_invoice', 'desk_fee_invoice_not_issued_while_blocked', 'Invariant 19 — a >1% recompute blocks the invoice'],
  ['register.provider_account', 'read_only_scopes', 'Invariant 16 — no write-capable connector'],
  ['register.commitment_spread', 'spread_provision_iff_fee', 'Invariant 18 — provision ⇔ termination fee'],
  ['ledger.journal_line', 'journal_line_debit_xor_credit', '05 §4.4 — a line is a debit or a credit'],
  ['ops.four_eyes_action', 'four_eyes_two_people', '08 §11 — four eyes means four eyes'],
  ['compliance.sanction_event', 'sanction_lift_needs_four_eyes', '08 §3.4 — a suspension is lifted by two'],
  ['ops.audit_event', 'audit_hash_is_hex', 'ADR-05 — the chain is sha256 hex'],
  ['core.subscription', 'subscription_never_below_floor', '06-v2 §1 — never below the tier floor'],
  ['core.tenant', 'tenant_tier_is_for_customers', 'integrity.md §5 choice 19 — only customers tier up'],
  ['market.execution_confirmation', 'execution_three_operations', '20 §3 — all three operations'],
  ['market.fee_assessment', 'fee_provider_share_cap', '19 §4 rung 5 — provider share ≤ half the seller fee'],
]

const EXCLUDES: [string, string][] = [
  ['register.price_point', 'price_point_no_overlap'],
  ['register.instrument_list_rate', 'instrument_list_rate_no_overlap'],
  ['market.instrument_rule', 'instrument_rule_no_overlap'],
  ['market.fee_schedule', 'fee_schedule_no_overlap'],
  ['index.market_reference', 'market_reference_no_overlap'],
]

const TRIGGERS: [string, string, string][] = [
  ['market.listing', 'listing_transition', 'ADR-01 — the listing matrix'],
  ['market.slice', 'slice_transition', 'ADR-01 — the slice matrix, and no exit after executed'],
  ['market.listing', 'listing_party_is_customer', 'Invariant 10 — staff cannot trade'],
  ['market.listing', 'listing_commitment_listable', 'R2 — promotional credits are never listable'],
  ['market.slice', 'slice_capacity', '08 §2.3 — the listing cap and Mode 1'],
  ['market.match', 'match_price_within_corridor', '20 §5 — the price lives inside the corridor'],
  ['market.settlement', 'settlement_payout_allowed', 'Invariant 22 — halts and recon breaks stop a payout'],
  ['market.consent_instrument', 'consent_instrument_authority', '19 §5 — verbal comfort is not consent'],
  ['market.quote', 'quote_validity_from_reveal', 'ADR-12 — 48 hours from reveal'],
  ['market.fee_waiver', 'fee_waiver_cap', '20 §6 — the first three, ever'],
  ['ops.audit_event', 'audit_event_chain', 'ADR-05 — chain linkage under a row lock'],
  ['ledger.journal_line', 'journal_balanced', '05 §4.4 — balanced at COMMIT'],
  ['ledger.journal_line', 'journal_line_currency', '05 §4.4 — one currency per entry'],
  ['auth.member', 'member_barrier_exclusivity', 'ADR-09 — no shared personnel'],
  ['index.series_point', 'series_point_three_flagged_days', 'Invariant 20 — three flagged days suspend'],
  ['index.series_point', 'series_point_publish_guard', 'GOV1 — the entity record before the first unflagged point'],
  ['index.oversight_decision', 'oversight_decision_composition', 'ADR-16 — a constituted committee'],
  ['compliance.provenance_declaration', 'provenance_credit_broker', '08 §2.3 — a credit broker is not a seller'],
  ['compliance.kyb_check', 'kyb_check_apply_tier', '08 §2.1 — the tier and the T2 bank rule'],
  ['compliance.trusted_payout_account', 'trusted_payout_account_change', '08 §6 — four eyes and a re-KYB'],
  ['register.commitment', 'commitment_revision_snapshot', 'PRD §2.3.3 — versioned terms'],
  ['desk.deal', 'deal_stage_forward_only', '05 §3 — stages move forward, except closed_lost'],
  ['core.subscription', 'subscription_design_partner_cap', 'integrity.md §5 choice 23 — at most six'],
  ['ops.clock_override', 'clock_override_dev_only', 'ADR-17 — the clock is dev-only'],
]

const FUNCTIONS: [string, string][] = [
  ['ops.now', 'ADR-17 — the only time source in a default, a CHECK or a trigger'],
  ['ops.today', 'ADR-17'],
  ['core.current_tenant', 'Invariant 14 — the RLS boundary, failing closed'],
  ['core.current_user', 'integrity.md §1.14'],
  ['core.current_role', 'integrity.md §1.14'],
  ['market.print', 'ADR-03 — the one door through the barrier'],
  ['index.assert_publishable', 'GOV1'],
  ['ops.refresh_all', 'integrity.md §1.10 — the nightly refresh'],
  ['core.tier_floor', '06-v2 §1'],
]

describe('named constraints', () => {
  it.each(CONSTRAINTS)('%s has %s (%s)', async (qualified, name) => {
    const [schema, table] = qualified.split('.')
    const rows = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = ${schema} AND t.relname = ${table} AND c.conname = ${name} AND c.contype = 'c'
    `
    expect(rows[0].n).toBe(1)
  })
})

describe('EXCLUDE constraints', () => {
  it.each(EXCLUDES)('%s has %s', async (qualified, name) => {
    const [schema, table] = qualified.split('.')
    const rows = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = ${schema} AND t.relname = ${table} AND c.conname = ${name} AND c.contype = 'x'
    `
    expect(rows[0].n).toBe(1)
  })
})

describe('triggers', () => {
  it.each(TRIGGERS)('%s has %s (%s)', async (qualified, name) => {
    const [schema, table] = qualified.split('.')
    const rows = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_trigger tg
        JOIN pg_class t ON t.oid = tg.tgrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = ${schema} AND t.relname = ${table} AND tg.tgname = ${name} AND NOT tg.tgisinternal
    `
    expect(rows[0].n).toBe(1)
  })

  it('keeps the journal balance trigger DEFERRABLE INITIALLY DEFERRED', async () => {
    const [row] = await db.migrator<{ deferrable: boolean; initdeferred: boolean }[]>`
      SELECT tg.tgdeferrable AS deferrable, tg.tginitdeferred AS initdeferred
        FROM pg_trigger tg JOIN pg_class t ON t.oid = tg.tgrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = 'ledger' AND t.relname = 'journal_line' AND tg.tgname = 'journal_balanced'
    `
    expect(row.deferrable).toBe(true)
    expect(row.initdeferred).toBe(true)
  })
})

describe('functions', () => {
  it.each(FUNCTIONS)('%s exists (%s)', async (qualified) => {
    const [schema, name] = qualified.split('.')
    const rows = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = ${schema} AND p.proname = ${name}
    `
    expect(rows[0].n).toBeGreaterThanOrEqual(1)
  })

  it('makes market.print SECURITY DEFINER (ADR-03)', async () => {
    const [row] = await db.migrator<{ prosecdef: boolean }[]>`
      SELECT p.prosecdef FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'market' AND p.proname = 'print'
    `
    expect(row.prosecdef).toBe(true)
  })
})

/* Invariant 14 names the tenant policies on the tables that carry a `tenant_id`: `tenant_rw`,
   or `party_rw` where two tenants are parties. Until 0020 those were the only tables under
   RLS, so "every RLS table" and "every tenant_id table" were the same population and this
   block could say either. 0020_tenant_read_perimeter.sql put RLS on a second one — relations
   with no tenant_id, where a tenant reads a row only as a party to it (ledger.journal_entry,
   market.fee_invoice, the state events) or does not read it at all (ops.halt, ops.job,
   compliance.tm_alert). Demanding `tenant_rw` there would mean handing every customer a
   policy on the halt register, which is the opposite of what 0020 does.

   So the naming rule is asserted over the population the invariant names, and the perimeter
   rule is asserted over the rest — and that second assertion is the stronger one: a
   privilege app_tenant holds must be a privilege some policy admits, so a grant can never be
   left behind quietly returning rows that nobody classified. */
describe('policies', () => {
  const RLS_SCHEMAS = ['core', 'register', 'desk', 'market', 'compliance', 'ledger', 'index', 'ops']
  /* W2-L7 (0049, DECISIONS-SPEC J25): a person's identity is the one tenant-scoped table whose
     tenant policy is named for being READ-ONLY — `tenant_r`, FOR SELECT; the tenant never writes
     the row itself (core.save_personal_identity, SECURITY DEFINER, does). The same record as
     tests/db/grants-rls-coverage.test.ts `PERSON_TABLES`. Each entry must stay SELECT-only. */
  const READ_ONLY_TENANT_POLICY: Record<string, string> = { 'core.personal_identity': 'tenant_r' }
  /* REGULATOR-BLIND BY DESIGN. Every RLS table below needs `reg_r` (ADR-10: the regulator reads the records) — except the
     two named here, each with the decision that put it out of the regulator's reach. The rule is turned around for them:
     a table named here must NOT carry `reg_r`, so a later GRANT fails this test until its decision changes.
       · core.two_step_recovery (0112): a person's lost-phone recovery — who, when, the consent tick, the 72-hour hold —
         a security event, not a market record. The founder's decision, 18 Oct 2026 (the round's gate; ADR-0017 §2):
         "No, exempt that table".
       · ops.secret_envelope (1302): the secret store's ciphertext, a vault and not a record — no runtime role holds any
         privilege on it, the regulator included (1302 §3, "WHY NO SELECT, NOT EVEN FOR STAFF OR THE REGULATOR"; ADR-0017
         §3 decision 9, rule 14; tests/db/grants-rls-coverage.test.ts names it in EXEMPT with the same reason). */
  const REGULATOR_BLIND = new Map([
    ['core.two_step_recovery', 'the founder, 18 Oct 2026: a recovery is a security event, not a market record'],
    ['ops.secret_envelope', '1302 / ADR-0017 §3 decision 9: the vault; no runtime role reads it'],
  ])

  it('gives every RLS table the policies its role set needs', async () => {
    const rows = await db.migrator<{ schema: string; table: string; tenant_scoped: boolean; policies: string[] }[]>`
      SELECT n.nspname AS schema, c.relname AS table,
             EXISTS (
               SELECT 1 FROM pg_attribute a
                WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND a.attnum > 0 AND NOT a.attisdropped
             ) AS tenant_scoped,
             array_agg(p.polname::text ORDER BY p.polname) AS policies
        FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = ANY(${RLS_SCHEMAS})
       GROUP BY 1, 2, 3
    `
    expect(rows.length).toBeGreaterThan(30)
    for (const r of rows) {
      expect(r.policies, `${r.schema}.${r.table} has no migrator policy`).toContain('migrator_all')
      if (REGULATOR_BLIND.has(`${r.schema}.${r.table}`)) expect(r.policies, `${r.schema}.${r.table} is regulator-blind by the founder's decision`).not.toContain('reg_r')
      else expect(r.policies, `${r.schema}.${r.table} has no regulator policy`).toContain('reg_r')
      // `core.tenant` is the root of the boundary and is keyed by `id`, not `tenant_id`.
      if (!r.tenant_scoped && !(r.schema === 'core' && r.table === 'tenant')) continue
      const readOnly = READ_ONLY_TENANT_POLICY[`${r.schema}.${r.table}`]
      const tenantPolicy = r.policies.includes('tenant_rw') || r.policies.includes('party_rw') || (readOnly !== undefined && r.policies.includes(readOnly))
      expect(tenantPolicy, `${r.schema}.${r.table} has neither tenant_rw nor party_rw`).toBe(true)
    }
    for (const [rel, polname] of Object.entries(READ_ONLY_TENANT_POLICY)) {
      const [schema, table] = rel.split('.')
      const cmds = await db.migrator<{ cmd: string }[]>`
        SELECT p.polcmd::text AS cmd
          FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = ${schema} AND c.relname = ${table} AND p.polname = ${polname}`
      expect(cmds.map((x) => x.cmd), `${rel} ${polname} is FOR SELECT only`).toEqual(['r'])
    }
  })

  it('never leaves app_tenant a privilege no policy admits (0020 perimeter)', async () => {
    const rows = await db.migrator<{ rel: string; priv: string }[]>`
      SELECT n.nspname || '.' || c.relname AS rel, v.priv
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN (VALUES ('SELECT', 'r'), ('INSERT', 'a'), ('UPDATE', 'w'), ('DELETE', 'd')) AS v(priv, cmd)
       WHERE n.nspname = ANY(${RLS_SCHEMAS})
         AND c.relkind IN ('r', 'p')
         AND c.relrowsecurity
         AND has_table_privilege('app_tenant', c.oid, v.priv)
         AND NOT EXISTS (
           SELECT 1 FROM pg_policy p
            WHERE p.polrelid = c.oid
              AND p.polcmd IN ('*', v.cmd)
              AND ('app_tenant'::regrole = ANY (p.polroles) OR p.polroles = ARRAY[0::oid])
         )
       ORDER BY 1, 2
    `
    expect(rows.map((r) => `${r.rel} ${r.priv}`)).toEqual([])
  })

  it('gives the two-sided market tables party_rw rather than tenant_rw', async () => {
    const rows = await db.migrator<{ table: string; policies: string[] }[]>`
      SELECT c.relname AS table, array_agg(p.polname ORDER BY p.polname) AS policies
        FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'market' AND c.relname IN ('slice', 'match', 'settlement', 'evidence_pack', 'fee_assessment')
       GROUP BY 1
    `
    expect(rows).toHaveLength(5)
    for (const r of rows) expect(r.policies, r.table).toContain('party_rw')
  })
})

describe('no business timestamp defaults to wall-clock now()', () => {
  it('uses ops.now() everywhere instead (ADR-17)', async () => {
    const rows = await db.migrator<{ qualified: string; column_name: string; expr: string }[]>`
      SELECT n.nspname || '.' || c.relname AS qualified, a.attname AS column_name,
             pg_get_expr(d.adbin, d.adrelid) AS expr
        FROM pg_attrdef d
        JOIN pg_class c ON c.oid = d.adrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
       WHERE n.nspname IN ('core','register','desk','market','compliance','ledger','index','ops')
    `
    // The two exceptions are infrastructure clocks, not business time: when a migration
    // ran, and when somebody set the dev clock. Neither is ever shown to a user, and
    // neither may move when `pnpm clock advance` does.
    const INFRASTRUCTURE = new Set(['ops.schema_migration.applied_at', 'ops.clock_override.set_at'])
    const offenders = rows
      .filter((r) => !INFRASTRUCTURE.has(`${r.qualified}.${r.column_name}`))
      .filter((r) => /\bnow\(\)/.test(r.expr) && !r.expr.includes('ops.now()'))
    expect(offenders.map((o) => `${o.qualified}.${o.column_name} = ${o.expr}`)).toEqual([])
  })
})
