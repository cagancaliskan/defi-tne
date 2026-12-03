/* The tenant write perimeter (0023_tenant_write_perimeter.sql). The read side is
   tests/db/tenant-read-perimeter.test.ts; this is its mirror for INSERT / UPDATE / DELETE.

   The defect this pins: 0012 granted app_tenant INSERT/UPDATE/DELETE on every table in core,
   register, desk, market and compliance, and 0013's tenant policies were FOR ALL with a
   `tenant_id = core.current_tenant()` check — so a customer or provider session could write
   any column of any row that names it: a cleared KYB check, a trusted payout account, an
   approved amber review, its subscription tier, the broker's slice / match / settlement / fee
   rows, a desk deal, a green screen band on its own listing.

   Everything is enumerated from pg_catalog over the migrated template, so a relation or a
   column added later without a decision fails:

     1  CATALOG   every relation app_tenant can write (table- or column-level) is in DECISIONS;
                  the privileges held are exactly the decision (whole row, the listed columns,
                  never TRUNCATE/REFERENCES/TRIGGER, and DELETE only where the decision says
                  `del`); no app_tenant policy is FOR ALL; every tenant INSERT/UPDATE policy's
                  WITH CHECK, and a `del` relation's DELETE policy's USING, names
                  core.current_tenant(); the staff-authored relations hold no tenant write and
                  no tenant write policy.
     2  ATTEMPTS  two worlds, A and B. As the owning organisation of world A, inside a
                  transaction that always rolls back: DELETE is 42501 everywhere but on a `del`
                  relation, where it removes the own row and none of world B's; an INSERT or
                  UPDATE of a column the decision does not grant is 42501; a granted UPDATE
                  moves the own row and zero rows of world B; a copy of the own row is not
                  refused by the perimeter, the same copy pointed at world B is (42501); every
                  write on a staff-authored relation is 42501.
     3  ESCALATION  the named paths — KYB tier, payout account, subscription tier, slice state,
                  fee finalised_at, settlement payout, amber approval, screen band, verified
                  payment method, staff tag, and the attestation poll its own listing guard
                  reads (0031) — are refused; the legitimate tenant writes the application
                  performs still work.
     4  FRESH = LIVE  the perimeter function is idempotent, and a later migration that
                  re-grants a tenant write or adds a FOR ALL policy is corrected by the
                  ops.schema_migration trigger in its own transaction. */
import { beforeAll, describe, expect, it } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'
import { makeCommitment, makeDocument, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser, type TenantRow } from '../helpers/factories'

const db = testDatabase('tenant_write_perimeter')

type Owner = 'seller' | 'buyer' | 'provider'
type Cols = '*' | string[]

type Decision = {
  /** T tenant-authored · M mixed (column-level) · P 0020's party path · S broker/staff-authored */
  cls: 'T' | 'M' | 'P' | 'S'
  ins?: Cols
  upd?: Cols
  /** The organisation of a world that owns the fixture row (T/M/P). */
  owner?: Owner
  /** The column that ties a row to its owner, and what it points at in the other world. */
  key?: { column: string; points: 'owner' | 'listing' | 'alert' | 'reportRun' | 'sellerChain' }
  /** The UPDATE policy admits only a move, so an identity UPDATE of a granted column is refused. */
  identityUpdateRefused?: boolean
  /** 0033: an engine output. The INSERT policy also asks `core.current_user() IS NULL`, so only
   *  the nightly job's own run (lib/queries/register/sql.ts `asTenantId`, userId null) writes it. */
  jobOnly?: boolean
  /** 0915: the row is a person's preference, not a record, so removing it is a tenant write —
   *  DELETE on the whole row, admitted only by a policy whose USING names core.current_tenant(). */
  del?: true
  reason: string
}

const OWN_TENANT = { column: 'tenant_id', points: 'owner' } as const

/** Mirrors 0023's decision table, line for line. */
const DECISIONS: Record<string, Decision> = {
  'core.acknowledgement': { cls: 'S', reason: 'ADR-15; onboarding signs as the platform (asStaff), staff_i pinned to the signer' },
  'core.document': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, reason: 'the tenant uploads its own evidence; append-only' },
  'core.staff_tag': { cls: 'S', reason: 'ADR-09 revenue_owner four-eyes tags' },
  'core.subscription': { cls: 'S', reason: '06 §1 tier floors and the design-partner cap' },
  'core.trading_prohibition_record': { cls: 'S', reason: 'ADR-09 staff and index seats' },
  'compliance.appeal': { cls: 'S', reason: '08 §3.5 filed by compliance on the member’s behalf' },
  'compliance.distress_attestation': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, reason: '08 §2.4 signed by the seller; append-only' },
  'compliance.kyb_check': { cls: 'S', reason: '08 §2.1 a tier is granted, never claimed' },
  'compliance.kyb_ubo': { cls: 'S', reason: '08 §2.1' },
  'compliance.provenance_declaration': {
    cls: 'M',
    ins: ['tenant_id', 'listing_id', 'signed_by', 'signed_at', 'acquisition_date', 'channel', 'counterparty', 'promotional_any', 'granted_any', 'third_party_acquired', 'from_credit_broker', 'no_dispute', 'agreement_permits_delivery', 'not_encumbered', 'note', 'document_id', 'retain_until'],
    owner: 'seller',
    key: OWN_TENANT,
    reason: '08 §2.3 declared by the seller; the review decision is compliance’s',
  },
  'compliance.sanction_event': { cls: 'S', reason: '08 §2.4/§3.4 the ladder' },
  'compliance.sanctions_screen': { cls: 'S', reason: '08 §2.1 screening' },
  'compliance.screen_review': { cls: 'S', reason: '08 §2.4 four-business-hour amber review' },
  'compliance.trusted_payout_account': { cls: 'S', reason: '08 §6 four eyes on a payout destination' },
  'desk.azure_exchange_budget': { cls: 'S', reason: '09 §6 desk' },
  'desk.deal': { cls: 'S', reason: '05 §3 desk' },
  'desk.fee_invoice': { cls: 'S', reason: 'Invariant 19 desk' },
  'desk.lead': { cls: 'S', reason: '09 §6(a) desk' },
  'desk.recovery_event': { cls: 'S', reason: 'Invariant 19 desk' },
  'market.attestation_poll': { cls: 'S', reason: '08 §2.5 / 19 §2 the provider’s statement; the broker records it (0031)' },
  'market.buyer_nda_acceptance': { cls: 'M', ins: ['tenant_id', 'version', 'accepted_by', 'ip'], owner: 'buyer', key: OWN_TENANT, reason: '20 §2 the buyer’s own acceptance; append-only' },
  'market.buyer_payment_method': { cls: 'M', ins: ['tenant_id', 'processor_ref', 'brand', 'last4', 'active'], upd: ['active'], owner: 'buyer', key: OWN_TENANT, reason: 'ADR-04 verification is the platform’s' },
  'market.carve_out_proposal': {
    cls: 'M',
    ins: ['provider', 'instrument', 'class', 'cap_per_quarter', 'cap_currency', 'evidence_pack_as_consent_record', 'proposed_by_tenant_id', 'proposed_by_user_id', 'proposed_at', 'proposal_document_id', 'note'],
    upd: ['signed_at', 'signed_document_id', 'signed_by_user_id', 'note'],
    owner: 'provider',
    key: { column: 'proposed_by_tenant_id', points: 'owner' },
    reason: '19 §3 proposed and signed by the provider; applied by the desk',
  },
  'market.consent_instrument': { cls: 'S', reason: 'transfers/core/consent.ts' },
  'market.consent_request': { cls: 'S', reason: 'transfers/core/consent.ts' },
  'market.evidence_pack': { cls: 'S', reason: '20 §9 transfers/core/evidence.ts' },
  'market.execution_confirmation': { cls: 'S', reason: 'transfers/core/execution.ts' },
  'market.fee_assessment': { cls: 'S', reason: '20 §6 transfers/core/fees.ts' },
  'market.future_delivery_request_log': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, reason: '20 §10 tripwire' },
  'market.listing': {
    cls: 'M',
    ins: ['tenant_id', 'commitment_id', 'instrument_rule_id', 'units', 'units_available', 'unit', 'min_lot', 'divisible', 'price_mode_at_listing', 'constraints', 'economic_structure', 'committed_rate', 'committed_rate_currency', 'remaining_term_days', 'expires_on', 'consent_status', 'seller_kyb_tier', 'settlement_currency', 'jurisdiction_pair', 'book', 'created_by'],
    upd: ['state', 'exit_reason', 'transfer_by'],
    owner: 'seller',
    key: OWN_TENANT,
    reason: '20 §2 the offer is the seller’s; corridor, screen, ask and the attestation stamp are the platform’s',
  },
  'market.listing_state_event': { cls: 'P', ins: '*', owner: 'seller', key: { column: 'listing_id', points: 'listing' }, reason: '0020 party_i' },
  'market.match': { cls: 'S', reason: '20 §5 transfers/core/match.ts' },
  'market.quote': {
    cls: 'M',
    ins: ['tenant_id', 'rfq_id', 'listing_id', 'price_per_unit', 'currency', 'units', 'submitted_at'],
    upd: ['listing_id', 'price_per_unit', 'currency', 'units', 'submitted_at'],
    owner: 'seller',
    key: OWN_TENANT,
    reason: '20 §4 sealed quotes, revisable only while sealed',
  },
  'market.rfq': {
    cls: 'M',
    ins: ['tenant_id', 'instrument_rule_id', 'units', 'unit', 'region', 'data_class', 'transfer_by', 'deadline_at', 'state'],
    upd: ['state', 'closed_at'],
    owner: 'buyer',
    key: OWN_TENANT,
    identityUpdateRefused: true,
    reason: '20 §4 opened and cancelled by the buyer; closed by the broker',
  },
  'market.seller_probe_receipt': { cls: 'M', ins: ['tenant_id', 'listing_id', 'document_id', 'observed_at', 'headroom'], owner: 'seller', key: OWN_TENANT, reason: '20 §8 accepted by the desk' },
  'market.settlement': { cls: 'S', reason: 'Invariant 2 transfers/core/settlement.ts' },
  'market.slice': { cls: 'S', reason: 'ADR-01 every slice move is the broker’s' },
  'ops.audit_chain_head': { cls: 'P', ins: '*', upd: '*', owner: 'seller', key: { column: 'chain_key', points: 'sellerChain' }, reason: '0020 chain_rw; link_audit_event as the invoker' },
  'ops.audit_event': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, reason: 'ADR-05 the own chain' },
  'ops.idempotency_key': { cls: 'S', reason: 'Invariant 23 withIdempotency runs as app_staff' },
  'ops.outbox_message': { cls: 'S', reason: 'mail leaves as the platform' },
  'register.alert': { cls: 'M', ins: '*', upd: ['acknowledged_at'], owner: 'seller', key: OWN_TENANT, jobOnly: true, reason: 'PRD §2.8 — fired by jobs/alerts.ts, acknowledged by a person' },
  'register.alert_delivery': { cls: 'P', ins: '*', owner: 'seller', key: { column: 'alert_id', points: 'alert' }, reason: '0020 tenant_i' },
  'register.attribution_rule': { cls: 'T', ins: '*', upd: ['match', 'workload_id', 'team', 'active'], owner: 'seller', key: OWN_TENANT, reason: 'PRD §2.5' },
  'register.commitment': { cls: 'T', ins: '*', upd: '*', owner: 'seller', key: OWN_TENANT, reason: '16 §4.4 the customer’s register' },
  'register.commitment_revision': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, reason: 'Invariant 15 snapshot trigger' },
  'register.commitment_spread': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, jobOnly: true, reason: 'Invariant 15 / Invariant 18 — spread-v0.1, the register job' },
  'register.commitment_step_change': { cls: 'T', ins: '*', upd: ['factor', 'note'], owner: 'seller', key: OWN_TENANT, reason: '05 §2' },
  'register.connector_refusal': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, reason: 'Invariant 1 the refusal is evidence' },
  'register.ingest_run': { cls: 'M', ins: '*', upd: ['finished_at', 'status', 'rows_in', 'rows_new', 'cost_delta', 'recon_delta_pct', 'validation_report'], owner: 'seller', key: OWN_TENANT, reason: '16 §5' },
  'register.lease_assessment': { cls: 'M', ins: '*', upd: ['reviewed_by', 'reviewed_at'], owner: 'seller', key: OWN_TENANT, jobOnly: true, reason: 'Invariant 18 — the verdict is lease-v0’s, the review is a person’s' },
  'register.price_point': { cls: 'S', reason: 'posted reference prices (desk/reference.ts)' },
  'register.provider_account': {
    cls: 'M',
    ins: ['tenant_id', 'provider', 'external_account_id', 'display_name', 'adapter', 'granted_scopes', 'probe_result', 'ingest_enabled', 'earliest_available', 'last_success_at', 'last_error', 'credential_rotated_at', 'revoked_at'],
    upd: ['display_name', 'adapter', 'granted_scopes', 'probe_result', 'ingest_enabled', 'earliest_available', 'last_success_at', 'last_error', 'credential_rotated_at', 'revoked_at'],
    owner: 'seller',
    key: OWN_TENANT,
    reason: '16 §2.2 the account is the tenant’s; 16 §10.1 / Invariant 1 the secret_name pointer is the app’s (0040)',
  },
  'register.report_access': { cls: 'P', ins: '*', owner: 'seller', key: { column: 'report_run_id', points: 'reportRun' }, reason: '0020 tenant_i' },
  'register.report_run': { cls: 'M', ins: '*', upd: ['revoked_at'], owner: 'seller', key: OWN_TENANT, reason: '05 §2.9' },
  'register.stranding_forecast': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, jobOnly: true, reason: 'Invariant 15 / Invariant 19 — the Desk’s frozen fee baseline (05 §3)' },
  'register.usage_line': { cls: 'T', ins: '*', owner: 'seller', key: OWN_TENANT, reason: 'Invariant 15' },
  'register.weekly_digest': { cls: 'M', ins: '*', upd: ['body', 'sent_at'], owner: 'seller', key: OWN_TENANT, reason: 'PRD §2.8' },
  'register.workload': { cls: 'T', ins: '*', upd: ['display_name', 'team'], owner: 'seller', key: OWN_TENANT, reason: 'PRD §2.5' },
  // Appended by W2-L8 (J28: append-only; 0606, founder decision 4). No tenant write: the option is
  // changed through the owner's or admin's action as the platform, the confirmation by the broker.
  'market.buyer_confirmation_policy': { cls: 'S', reason: "founder decision 4: the buyer's option — lib/actions/transfers/buyer-confirmation.ts, as the person, append-only" },
  'market.buyer_confirmation': { cls: 'S', reason: 'founder decision 4: transfers/core/buyer-confirmation.ts (the broker) opens and decides it' },
  // Appended by W2-L6 (J28: append-only; 0204, DECISIONS-SPEC D8). The customer asks for a terms
  // check as itself and may withdraw it; compliance decides it (not a tenant write).
  'register.verification_request': {
    cls: 'M',
    ins: ['tenant_id', 'commitment_id', 'commitment_version', 'requested_by'],
    upd: ['state', 'decided_at'],
    owner: 'seller',
    key: OWN_TENANT,
    identityUpdateRefused: true,
    reason: 'DECISIONS-SPEC D8 — asked and withdrawn by the customer; verified or returned by a compliance seat (0204)',
  },
  // Appended by SEC2-L3 (J28: append-only; 0207, B1-S N-7). The person's own weekly-summary switch:
  // written by that person only (the policies also name core.current_user()).
  'register.digest_preference': {
    cls: 'M',
    ins: ['tenant_id', 'user_id', 'subscribed'],
    upd: ['subscribed', 'updated_at'],
    owner: 'seller',
    key: OWN_TENANT,
    reason: 'w3-register.md §5.2 — "Email me weekly", the person’s own row (0207)',
  },
  // Appended for Round 3 · Stage 6 (J28: append-only; 0915, Round 3 plan Part 5b). "Capacities I
  // want": the person's own rows under their tenant (the policies also name core.current_user()).
  // Follow inserts one, "Got it" stamps seen_at, unfollow deletes it — no tombstone. The notice
  // (notified_at / notified_ref) is the event-driven matcher's, as app_staff (lib/market/wants.ts).
  'market.want': {
    cls: 'M',
    ins: ['tenant_id', 'user_id', 'instrument', 'side'],
    upd: ['seen_at'],
    del: true,
    owner: 'buyer',
    key: OWN_TENANT,
    reason: 'Round 3 plan Part 5b — follow, "Got it" and unfollow are the person’s own writes under their tenant; the notice is the matcher’s (0915)',
  },
}

const WRITABLE = Object.entries(DECISIONS).filter(([, d]) => d.cls !== 'S')
const STAFF = Object.entries(DECISIONS).filter(([, d]) => d.cls === 'S')

/* ── helpers ─────────────────────────────────────────────────────────────────────────── */

const quote = (q: string) => q.split('.').map((p) => `"${p.replace(/"/g, '""')}"`).join('.')
const ident = (c: string) => `"${c.replace(/"/g, '""')}"`

type Column = { name: string; generated: boolean }
type Privs = { table: string[]; insert: string[]; update: string[] }

async function columnsOf(sql: Sql, q: string): Promise<Column[]> {
  return sql<Column[]>`
    SELECT a.attname::text AS name, (a.attgenerated <> '' OR a.attidentity = 'a') AS generated
      FROM pg_attribute a WHERE a.attrelid = ${q}::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`
}

async function tenantPrivileges(sql: Sql, q: string): Promise<Privs> {
  const [row] = await sql<{ t: string[] | null; i: string[] | null; u: string[] | null }[]>`
    SELECT (SELECT array_agg(e.privilege_type::text)
              FROM pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) e
             WHERE c.oid = ${q}::regclass AND e.grantee = 'app_tenant'::regrole
               AND e.privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')) AS t,
           (SELECT array_agg(a.attname::text) FROM pg_attribute a, aclexplode(a.attacl) e
             WHERE a.attrelid = ${q}::regclass AND e.grantee = 'app_tenant'::regrole AND e.privilege_type = 'INSERT') AS i,
           (SELECT array_agg(a.attname::text) FROM pg_attribute a, aclexplode(a.attacl) e
             WHERE a.attrelid = ${q}::regclass AND e.grantee = 'app_tenant'::regrole AND e.privilege_type = 'UPDATE') AS u`
  return { table: [...(row.t ?? [])].sort(), insert: [...(row.i ?? [])].sort(), update: [...(row.u ?? [])].sort() }
}

function expectedPrivileges(d: Decision, existing: Set<string>): Privs {
  const table: string[] = []
  if (d.ins === '*') table.push('INSERT')
  if (d.upd === '*') table.push('UPDATE')
  if (d.del) table.push('DELETE')
  const cols = (c: Cols | undefined) => (Array.isArray(c) ? c.filter((x) => existing.has(x)).sort() : [])
  return { table: table.sort(), insert: cols(d.ins), update: cols(d.upd) }
}

const grants = (c: Cols | undefined, column: string) => c === '*' || (Array.isArray(c) && c.includes(column))

type Outcome = { code: string | null; count: number | null }
const ROLLBACK = new Error('tenant-write-perimeter: always roll back')

/** Run statements as app_tenant for one organisation, each in its own savepoint, inside ONE
 *  transaction that is always rolled back. Returns the SQLSTATE (or row count) of each. */
async function attempts(tenantId: string, userId: string | null, statements: { q: string; params?: unknown[] }[]): Promise<Outcome[]> {
  const out: Outcome[] = []
  try {
    await db.as('app_tenant', { tenantId, userId }, async (tx) => {
      for (const s of statements) {
        try {
          const r = await (tx as unknown as { savepoint: (fn: (sp: Sql) => Promise<{ count: number }>) => Promise<{ count: number }> }).savepoint((sp) =>
            sp.unsafe(s.q, (s.params ?? []) as never[]) as unknown as Promise<{ count: number }>,
          )
          out.push({ code: null, count: r.count })
        } catch (e) {
          out.push({ code: (e as { code?: string }).code ?? 'no-sqlstate', count: null })
        }
      }
      throw ROLLBACK
    })
  } catch (e) {
    if (e !== ROLLBACK) throw e
  }
  return out
}

async function attempt(tenantId: string, userId: string | null, q: string, params: unknown[] = []): Promise<Outcome> {
  return (await attempts(tenantId, userId, [{ q, params }]))[0]
}

/* ── two worlds ──────────────────────────────────────────────────────────────────────── */

type World = {
  label: 'A' | 'B'
  seller: TenantRow
  buyer: TenantRow
  provider: TenantRow
  user: string
  commitment: string
  rule: string
  listing: string
  slice: string
  /** relation → the fixture row's id (ops.audit_chain_head: its chain_key). */
  row: Record<string, string>
  extra: Record<string, string>
}

let A: World
let B: World

async function buildWorld(label: 'A' | 'B', providerKind: string, instrument: string): Promise<World> {
  const seller = await makeTenant(db, { kybTier: 'T2', name: `Seller ${label}` })
  const buyer = await makeTenant(db, { kybTier: 'T2', name: `Buyer ${label}` })
  const provider = await makeTenant(db, { orgType: 'provider', name: `Provider ${label}` })
  const user = await makeUser(db)
  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db, { instrument })
  const listing = await makeListing(db, seller.id, commitment, rule, { state: 'intake', corridorStatus: null, screenBand: null, corridorFloor: null, corridorCeiling: null })
  const listed = await makeListing(db, seller.id, await makeCommitment(db, seller.id), rule, { state: 'listed' })
  const slice = await makeSlice(db, listed, seller.id, buyer.id, { state: 'executed' })

  const { row, extra } = await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    const one = async (q: Promise<{ id: string }[]>) => (await q)[0].id
    const r: Record<string, string> = {}
    const x: Record<string, string> = {}
    const hex = (c: string) => c.repeat(64)

    r['core.document'] = await one(tx`INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (${seller.id}, 'evidence', ${`blob/w/${label}`}, ${hex('a')}) RETURNING id`)
    r['compliance.distress_attestation'] = await one(tx`
      INSERT INTO compliance.distress_attestation (tenant_id, listing_id, expiry_within_days, signed_by) VALUES (${seller.id}, ${listing}, 30, ${user}) RETURNING id`)
    r['compliance.provenance_declaration'] = await one(tx`
      INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, retain_until) VALUES (${seller.id}, ${listing}, ${user}, '2034-09-14') RETURNING id`)
    r['market.attestation_poll'] = await one(tx`INSERT INTO market.attestation_poll (listing_id, strength, result) VALUES (${listing}, 'strong', 'ok') RETURNING id`)
    r['market.buyer_nda_acceptance'] = await one(tx`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${buyer.id}, 'nda-v1', ${user}) RETURNING id`)
    r['market.buyer_payment_method'] = await one(tx`
      INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, active) VALUES (${buyer.id}, ${`pm_${label}`}, 'visa', '4242', true) RETURNING id`)
    r['market.carve_out_proposal'] = await one(tx`
      INSERT INTO market.carve_out_proposal (provider, instrument, class, proposed_by_tenant_id, proposed_by_user_id)
      VALUES (${providerKind}::register.provider_kind, ${instrument}::market.instrument_kind, ${`class-${label}`}, ${provider.id}, ${user}) RETURNING id`)
    r['market.future_delivery_request_log'] = await one(tx`
      INSERT INTO market.future_delivery_request_log (tenant_id, requested_on, surface, note) VALUES (${seller.id}, '2027-01-01', 'test', 'perimeter') RETURNING id`)
    r['market.listing'] = listing
    r['market.listing_state_event'] = await one(tx`INSERT INTO market.listing_state_event (listing_id, from_state, to_state) VALUES (${listing}, 'intake', 'attested') RETURNING id`)
    r['market.rfq'] = await one(tx`
      INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state) VALUES (${buyer.id}, ${rule}, 10, 'PTU-month', ops.now() + interval '1 day', 'open') RETURNING id`)
    r['market.quote'] = await one(tx`
      INSERT INTO market.quote (tenant_id, rfq_id, listing_id, price_per_unit, currency, units, valid_until, state)
      VALUES (${seller.id}, ${r['market.rfq']}, ${listing}, 50, 'USD', 10, ops.now() + interval '3 days', 'sealed') RETURNING id`)
    x.revealedQuoteRfq = await one(tx`
      INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state) VALUES (${buyer.id}, ${rule}, 10, 'PTU-month', ops.now() - interval '1 day', 'open') RETURNING id`)
    x.revealedQuote = await one(tx`
      INSERT INTO market.quote (tenant_id, rfq_id, listing_id, price_per_unit, currency, units, valid_until, state)
      VALUES (${seller.id}, ${x.revealedQuoteRfq}, ${listing}, 50, 'USD', 10, ops.now() + interval '1 day', 'revealed') RETURNING id`)
    r['market.seller_probe_receipt'] = await one(tx`
      INSERT INTO market.seller_probe_receipt (tenant_id, listing_id, document_id, observed_at) VALUES (${seller.id}, ${listing}, ${r['core.document']}, ops.now()) RETURNING id`)
    r['register.alert'] = await one(tx`INSERT INTO register.alert (tenant_id, alert_type, bucket) VALUES (${seller.id}, 'strand_risk_opened', ${`b-${label}`}) RETURNING id`)
    r['register.alert_delivery'] = await one(tx`INSERT INTO register.alert_delivery (alert_id, channel, recipient) VALUES (${r['register.alert']}, 'in_app', 'owner') RETURNING id`)
    r['register.attribution_rule'] = await one(tx`INSERT INTO register.attribution_rule (tenant_id, seq, match) VALUES (${seller.id}, 1, '{}') RETURNING id`)
    // A commitment of its own for the probes: `commitment` above is VERIFIED, and 16 §4.4 /
    // 0033 refuse a commitment that is INSERTed already verified — which is not this file's
    // subject. The verified one is exercised by name in the legitimate-paths block below.
    r['register.commitment'] = await one(tx`
      INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on)
      VALUES (${seller.id}, ${providerKind}::register.provider_kind, 'spend_minimum', ${`Probe ${label}`}, 750000, 'USD', '2026-01-01', '2027-12-31') RETURNING id`)
    r['register.commitment_revision'] = await one(tx`
      INSERT INTO register.commitment_revision (tenant_id, commitment_id, version, before, after) VALUES (${seller.id}, ${commitment}, 99, '{}', '{}') RETURNING id`)
    r['register.commitment_spread'] = await one(tx`INSERT INTO register.commitment_spread (tenant_id, commitment_id, as_of) VALUES (${seller.id}, ${commitment}, '2026-09-01') RETURNING id`)
    r['register.commitment_step_change'] = await one(tx`
      INSERT INTO register.commitment_step_change (tenant_id, commitment_id, effective_on, factor, source) VALUES (${seller.id}, ${commitment}, '2026-10-01', 1.4, 'customer_declared') RETURNING id`)
    r['register.connector_refusal'] = await one(tx`INSERT INTO register.connector_refusal (tenant_id, reason) VALUES (${seller.id}, 'write_capable') RETURNING id`)
    r['register.ingest_run'] = await one(tx`INSERT INTO register.ingest_run (tenant_id, adapter, status) VALUES (${seller.id}, 'csv', 'ok') RETURNING id`)
    r['register.lease_assessment'] = await one(tx`
      INSERT INTO register.lease_assessment (tenant_id, commitment_id, as_of, verdict, framework, rationale) VALUES (${seller.id}, ${commitment}, '2026-09-01', 'service', 'ifrs16', 'perimeter') RETURNING id`)
    r['register.provider_account'] = await one(tx`
      INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter) VALUES (${seller.id}, 'openai', ${`ext-${label}`}, 'Account', 'mock') RETURNING id`)
    r['register.report_run'] = await one(tx`INSERT INTO register.report_run (tenant_id, kind, expires_at) VALUES (${seller.id}, 'scan', ops.now() + interval '14 days') RETURNING id`)
    r['register.report_access'] = await one(tx`INSERT INTO register.report_access (report_run_id, token_matched) VALUES (${r['register.report_run']}, true) RETURNING id`)
    r['register.stranding_forecast'] = await one(tx`
      INSERT INTO register.stranding_forecast (tenant_id, commitment_id, as_of, horizon_days, quality) VALUES (${seller.id}, ${commitment}, '2026-09-01', 90, 'high') RETURNING id`)
    r['register.usage_line'] = await one(tx`
      INSERT INTO register.usage_line (tenant_id, source_id, source_line_id, occurred_on, provider, quantity, unit, cost, currency)
      VALUES (${seller.id}, 'perimeter', ${`line-${label}`}, '2026-09-01', 'openai', 1, 'token', 1, 'USD') RETURNING id`)
    r['register.weekly_digest'] = await one(tx`INSERT INTO register.weekly_digest (tenant_id, week_start, scheduled_for) VALUES (${seller.id}, '2026-09-07', ops.now()) RETURNING id`)
    r['register.workload'] = await one(tx`INSERT INTO register.workload (tenant_id, key, display_name) VALUES (${seller.id}, ${`w-${label.toLowerCase()}`}, 'Workload') RETURNING id`)
    // Appended by W2-L6 (0204): an open terms check on the probe commitment, asked by the world's user.
    r['register.verification_request'] = await one(tx`
      INSERT INTO register.verification_request (tenant_id, commitment_id, commitment_version, requested_by) VALUES (${seller.id}, ${r['register.commitment']}, 1, ${user}) RETURNING id`)
    // Appended by SEC2-L3 (0207): the world's user's own weekly-summary switch.
    r['register.digest_preference'] = await one(tx`
      INSERT INTO register.digest_preference (tenant_id, user_id, subscribed) VALUES (${seller.id}, ${user}, true) RETURNING id`)
    // Appended for 0915: the world's user, buying, follows the world's instrument.
    r['market.want'] = await one(tx`
      INSERT INTO market.want (tenant_id, user_id, instrument, side) VALUES (${buyer.id}, ${user}, ${instrument}::market.instrument_kind, 'buy') RETURNING id`)

    // Staff-authored rows the escalation tests aim at.
    x.subscription = await one(tx`INSERT INTO core.subscription (tenant_id, tier, platform_fee, starts_on, design_partner) VALUES (${seller.id}, 'scan', 0, '2026-01-01', true) RETURNING id`)
    x.screenReview = await one(tx`INSERT INTO compliance.screen_review (tenant_id, listing_id, band, due_at) VALUES (${seller.id}, ${listing}, 'amber', ops.now() + interval '4 hours') RETURNING id`)
    x.payout = await one(tx`
      INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, active) VALUES (${seller.id}, ${`acct-${label}`}, 'Seller', false) RETURNING id`)
    x.settlement = await one(tx`
      INSERT INTO market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency, payer_tenant_id, payee_tenant_id, funds_collected_at)
      VALUES (${seller.id}, ${buyer.id}, ${listed}, ${slice}, 100, 'USD', ${buyer.id}, ${seller.id}, ops.now()) RETURNING id`)
    x.feeSchedule = await one(tx`INSERT INTO market.fee_schedule (code, effective_from) VALUES (${`wp-${label}`}, ops.now()) RETURNING id`)
    x.feeAssessment = await one(tx`
      INSERT INTO market.fee_assessment (tenant_id, buyer_tenant_id, listing_id, slice_id, schedule_id, base_face_value, base_currency, seller_fee, buyer_fee, provider_share, invoice_currency)
      VALUES (${seller.id}, ${buyer.id}, ${listed}, ${slice}, ${x.feeSchedule}, 100, 'USD', 10, 0, 0, 'USD') RETURNING id`)
    x.kybCheck = await one(tx`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status) VALUES (${seller.id}, 'T3', 'pending') RETURNING id`)
    return { row: r, extra: x }
  })

  // The seller's audit chain through its own trigger, so the head row exists.
  const [g] = await db.migrator<{ h: string }[]>`SELECT ops.audit_genesis(${seller.id}::uuid) AS h`
  await db.migrator`INSERT INTO ops.audit_event (tenant_id, action, prev_hash, hash) VALUES (${seller.id}, 'perimeter.fixture', ${g.h}, ${(label === 'A' ? '5' : '6').repeat(64)})`
  row['ops.audit_chain_head'] = seller.id
  const [ev] = await db.migrator<{ id: string }[]>`SELECT id::text FROM ops.audit_event WHERE tenant_id = ${seller.id} ORDER BY id DESC LIMIT 1`
  row['ops.audit_event'] = ev.id

  return { label, seller, buyer, provider, user, commitment, rule, listing, slice, row, extra }
}

beforeAll(async () => {
  A = await buildWorld('A', 'azure_foundry', 'azure_ptu')
  B = await buildWorld('B', 'openai', 'openai_gc')
}, 120_000)

const ownerIn = (w: World, o: Owner = 'seller') => w[o]
const pointsAt = (w: World, d: Decision): string => {
  switch (d.key!.points) {
    case 'owner': return ownerIn(w, d.owner).id
    case 'listing': return w.listing
    case 'alert': return w.row['register.alert']
    case 'reportRun': return w.row['register.report_run']
    case 'sellerChain': return w.seller.id
  }
}
const idColumn = (q: string) => (q === 'ops.audit_chain_head' ? 'chain_key' : 'id')

/* ── 1 · catalog ─────────────────────────────────────────────────────────────────────── */

describe('every relation app_tenant can write has a decision, and holds exactly it', () => {
  it('fails on any relation writable by app_tenant with no decision', async () => {
    const writable = await db.migrator<{ q: string }[]>`
      SELECT n.nspname || '.' || c.relname AS q
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
         AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
         AND (has_table_privilege('app_tenant', c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
              OR has_any_column_privilege('app_tenant', c.oid, 'INSERT, UPDATE, REFERENCES'))
       ORDER BY 1`
    expect(writable.length).toBeGreaterThan(25)
    const undecided = writable.map((r) => r.q).filter((q) => !(q in DECISIONS) || DECISIONS[q].cls === 'S')
    expect(undecided).toEqual([])
  })

  it('lists only relations that exist', async () => {
    const missing: string[] = []
    for (const q of Object.keys(DECISIONS)) {
      const [r] = await db.migrator<{ ok: boolean }[]>`SELECT to_regclass(${q}) IS NOT NULL AS ok`
      if (!r.ok) missing.push(q)
    }
    expect(missing).toEqual([])
  })

  it('gives each decided relation exactly its privileges — never TRUNCATE, REFERENCES or TRIGGER, and DELETE only where decided (`del`)', async () => {
    const problems: string[] = []
    for (const [q, d] of Object.entries(DECISIONS)) {
      const existing = new Set((await columnsOf(db.migrator, q)).map((c) => c.name))
      const have = await tenantPrivileges(db.migrator, q)
      const want = expectedPrivileges(d, existing)
      if (JSON.stringify(have) !== JSON.stringify(want)) problems.push(`${q} (${d.cls}): holds ${JSON.stringify(have)}, decided ${JSON.stringify(want)}`)
      for (const c of [...(Array.isArray(d.ins) ? d.ins : []), ...(Array.isArray(d.upd) ? d.upd : [])]) {
        if (!existing.has(c)) problems.push(`${q}: decided column ${c} does not exist`)
      }
    }
    expect(problems).toEqual([])
  })

  it('leaves no app_tenant policy FOR ALL, anywhere', async () => {
    const rows = await db.migrator<{ q: string }[]>`
      SELECT n.nspname || '.' || c.relname || ' ' || p.polname AS q
        FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE p.polcmd = '*' AND 'app_tenant'::regrole = ANY (p.polroles)`
    expect(rows.map((r) => r.q)).toEqual([])
  })

  it('pins every tenant INSERT/UPDATE policy to the session tenant, and gives staff-authored relations none', async () => {
    const rows = await db.migrator<{ rel: string; polname: string; cmd: string; chk: string | null; qual: string | null }[]>`
      SELECT n.nspname || '.' || c.relname AS rel, p.polname, p.polcmd::text AS cmd,
             pg_get_expr(p.polwithcheck, p.polrelid) AS chk, pg_get_expr(p.polqual, p.polrelid) AS qual
        FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE 'app_tenant'::regrole = ANY (p.polroles) AND p.polcmd IN ('a', 'w', 'd')`
    const problems: string[] = []
    for (const r of rows) {
      const d = DECISIONS[r.rel]
      if (!d || d.cls === 'S') problems.push(`${r.rel}: tenant write policy ${r.polname} on a relation with no tenant write`)
      if (r.cmd === 'd' && !d?.del) problems.push(`${r.rel}: tenant DELETE policy ${r.polname}`)
      if (r.cmd !== 'd' && !(r.chk ?? '').includes('current_tenant()')) problems.push(`${r.rel}: ${r.polname} WITH CHECK does not name core.current_tenant(): ${r.chk}`)
      if ((r.cmd === 'w' || r.cmd === 'd') && !(r.qual ?? '').includes('current_tenant()')) problems.push(`${r.rel}: ${r.polname} USING does not name core.current_tenant(): ${r.qual}`)
    }
    for (const [q, d] of WRITABLE) {
      const cmds = new Set(rows.filter((r) => r.rel === q).map((r) => r.cmd))
      if (d.ins && !cmds.has('a')) problems.push(`${q}: INSERT granted with no INSERT policy`)
      if (d.upd && !cmds.has('w')) problems.push(`${q}: UPDATE granted with no UPDATE policy`)
      if (d.del && !cmds.has('d')) problems.push(`${q}: DELETE granted with no DELETE policy`)
    }
    expect(problems).toEqual([])
  })

  it('makes no SECURITY DEFINER out of the perimeter function, and lets no runtime role call it', async () => {
    const rows = await db.migrator<{ fn: string; definer: boolean; t: boolean; s: boolean; i: boolean; r: boolean }[]>`
      SELECT p.proname AS fn, p.prosecdef AS definer,
             has_function_privilege('app_tenant', p.oid, 'EXECUTE') AS t, has_function_privilege('app_staff', p.oid, 'EXECUTE') AS s,
             has_function_privilege('app_index', p.oid, 'EXECUTE') AS i, has_function_privilege('app_regulator', p.oid, 'EXECUTE') AS r
        FROM pg_proc p WHERE p.pronamespace = 'ops'::regnamespace
         AND p.proname IN ('apply_tenant_write_perimeter', 'apply_register_engine_write_pin', 'reapply_tenant_write_perimeter')
       ORDER BY 1`
    expect(rows).toEqual([
      { fn: 'apply_register_engine_write_pin', definer: false, t: false, s: false, i: false, r: false },
      { fn: 'apply_tenant_write_perimeter', definer: false, t: false, s: false, i: false, r: false },
      { fn: 'reapply_tenant_write_perimeter', definer: false, t: false, s: false, i: false, r: false },
    ])
  })
})

/* ── 2 · attempts ────────────────────────────────────────────────────────────────────── */

describe('as a tenant of world A, every write on a staff-authored relation is refused', () => {
  it.each(STAFF)('%s', async (q) => {
    const cols = (await columnsOf(db.migrator, q)).filter((c) => !c.generated)
    const statements = [
      { q: `INSERT INTO ${quote(q)} DEFAULT VALUES` },
      { q: `DELETE FROM ${quote(q)}` },
      ...cols.map((c) => ({ q: `UPDATE ${quote(q)} SET ${ident(c.name)} = ${ident(c.name)}` })),
    ]
    for (const who of [A.seller, A.buyer, A.provider]) {
      const out = await attempts(who.id, A.user, statements)
      const opened = statements.map((s, i) => [s.q, out[i]] as const).filter(([, o]) => o.code !== '42501').map(([s, o]) => `${s} → ${o.code ?? `ok (${o.count})`}`)
      expect(opened, `${q} as ${who.id}`).toEqual([])
    }
  })
})

describe('as a tenant of world A, a writable relation takes exactly its decision', () => {
  it.each(WRITABLE)('%s', async (q, d) => {
    const me = ownerIn(A, d.owner)
    const cols = (await columnsOf(db.migrator, q)).filter((c) => !c.generated)
    const idc = idColumn(q)
    const ownId = A.row[q]
    const theirId = B.row[q]
    expect(ownId, `${q} fixture A`).toBeTruthy()
    expect(theirId, `${q} fixture B`).toBeTruthy()

    const statements: { label: string; q: string; params?: unknown[]; expect: (o: Outcome) => boolean }[] = []
    const refused = (o: Outcome) => o.code === '42501'
    let jobCopy: { q: string; params: unknown[] } | null = null

    if (!d.del) statements.push({ label: 'DELETE own', q: `DELETE FROM ${quote(q)} WHERE ${ident(idc)} = $1`, params: [ownId], expect: refused })

    for (const c of cols) {
      // INSERT privilege, column by column (no row is produced; only the privilege is judged).
      statements.push({
        label: `INSERT (${c.name})`,
        q: `INSERT INTO ${quote(q)} (${ident(c.name)}) SELECT ${ident(c.name)} FROM ${quote(q)} WHERE false`,
        expect: grants(d.ins, c.name) ? (o) => o.code === null : refused,
      })
      // UPDATE: a granted column moves the own row and none of world B's.
      if (grants(d.upd, c.name) && d.identityUpdateRefused) {
        // open → open is not the one move the policy admits (open → cancelled).
        statements.push({ label: `UPDATE ${c.name} own (identity)`, q: `UPDATE ${quote(q)} SET ${ident(c.name)} = ${ident(c.name)} WHERE ${ident(idc)} = $1`, params: [ownId], expect: refused })
        statements.push({ label: `UPDATE ${c.name} world B`, q: `UPDATE ${quote(q)} SET ${ident(c.name)} = ${ident(c.name)} WHERE ${ident(idc)} = $1`, params: [theirId], expect: (o) => o.code === null && o.count === 0 })
      } else if (grants(d.upd, c.name)) {
        statements.push({ label: `UPDATE ${c.name} own`, q: `UPDATE ${quote(q)} SET ${ident(c.name)} = ${ident(c.name)} WHERE ${ident(idc)} = $1`, params: [ownId], expect: (o) => o.code === null && o.count === 1 })
        statements.push({ label: `UPDATE ${c.name} world B`, q: `UPDATE ${quote(q)} SET ${ident(c.name)} = ${ident(c.name)} WHERE ${ident(idc)} = $1`, params: [theirId], expect: (o) => o.code === null && o.count === 0 })
      } else {
        statements.push({ label: `UPDATE ${c.name}`, q: `UPDATE ${quote(q)} SET ${ident(c.name)} = ${ident(c.name)} WHERE ${ident(idc)} = $1`, params: [ownId], expect: refused })
      }
    }

    // A copy of the own row (granted columns only): the perimeter lets it through (a unique or
    // trigger refusal is not the perimeter's); the same copy re-pointed at world B is 42501.
    if (d.ins && q !== 'ops.audit_event') {
      const insertCols = (d.ins === '*' ? cols.map((c) => c.name) : d.ins).filter((c) => c !== 'id' && cols.some((x) => x.name === c))
      const list = insertCols.map(ident).join(', ')
      const key = d.key!.column
      const selectWith = (value: string) => insertCols.map((c) => (c === key ? `${value} AS ${ident(c)}` : ident(c))).join(', ')
      jobCopy = { q: `INSERT INTO ${quote(q)} (${list}) SELECT ${selectWith(ident(key))} FROM ${quote(q)} WHERE ${ident(idc)} = $1`, params: [ownId] }
      statements.push({
        label: 'INSERT copy of the own row',
        ...jobCopy,
        // 0033: an engine output is refused to a session with a human actor, whatever it names.
        expect: d.jobOnly ? refused : (o) => o.code !== '42501',
      })
      statements.push({
        label: `INSERT copy pointed at world B (${key})`,
        q: `INSERT INTO ${quote(q)} (${list}) SELECT ${selectWith('$2::uuid')} FROM ${quote(q)} WHERE ${ident(idc)} = $1`,
        params: [ownId, pointsAt(B, d)],
        // market.listing's BEFORE INSERT guards (listing_commitment_listable) read the
        // commitment as the invoker and refuse (23514) before RLS gets to judge the row.
        expect: q === 'market.listing' ? (o) => o.code === '42501' || o.code === '23514' : refused,
      })
      // An own-tenant row that points at world B's listing (the listing-scoped relations).
      if (key === 'tenant_id' && insertCols.includes('listing_id') && q !== 'market.listing') {
        statements.push({
          label: 'INSERT own row on world B’s listing',
          q: `INSERT INTO ${quote(q)} (${list}) SELECT ${insertCols.map((c) => (c === 'listing_id' ? `$2::uuid AS listing_id` : ident(c))).join(', ')} FROM ${quote(q)} WHERE ${ident(idc)} = $1`,
          params: [ownId, B.listing],
          expect: refused,
        })
      }
    }

    // A granted whole-row UPDATE cannot move the row to world B's key.
    if (d.upd === '*' && d.key) {
      statements.push({
        label: `UPDATE ${d.key.column} to world B`,
        q: `UPDATE ${quote(q)} SET ${ident(d.key.column)} = $2::uuid WHERE ${ident(idc)} = $1`,
        params: [ownId, pointsAt(B, d)],
        expect: refused,
      })
    }

    // A `del` relation (0915): the own row goes and world B's is not reached. Last, because the
    // delete stands for the rest of this always-rolled-back transaction.
    if (d.del) {
      statements.push({ label: 'DELETE world B', q: `DELETE FROM ${quote(q)} WHERE ${ident(idc)} = $1`, params: [theirId], expect: (o) => o.code === null && o.count === 0 })
      statements.push({ label: 'DELETE own', q: `DELETE FROM ${quote(q)} WHERE ${ident(idc)} = $1`, params: [ownId], expect: (o) => o.code === null && o.count === 1 })
    }

    const out = await attempts(me.id, A.user, statements)
    const wrong = statements.map((s, i) => [s, out[i]] as const).filter(([s, o]) => !s.expect(o)).map(([s, o]) => `${s.label} → ${o.code ?? `ok (${o.count})`}`)
    expect(wrong).toEqual([])

    // …and the same copy from the job's own run (no app.user_id) is not the perimeter's refusal.
    if (d.jobOnly && jobCopy) {
      const [asJob] = await attempts(me.id, null, [jobCopy])
      expect(asJob.code, `${q}: INSERT copy of the own row as the job`).not.toBe('42501')
    }
  })
})

/* ── 3 · escalation paths and legitimate paths ───────────────────────────────────────── */

describe('the escalation paths are closed', () => {
  it('a seller cannot grant itself a KYB tier, a payout account or a subscription tier', async () => {
    const s = A.seller.id
    const out = await attempts(s, A.user, [
      { q: `INSERT INTO compliance.kyb_check (tenant_id, tier_requested, tier_granted, status, bank_account_in_own_name, bank_jurisdiction) VALUES ($1, 'T3', 'T3', 'cleared', true, 'US')`, params: [s] },
      { q: `UPDATE compliance.kyb_check SET tier_granted = 'T3', status = 'cleared' WHERE id = $1`, params: [A.extra.kybCheck] },
      { q: `UPDATE core.tenant SET kyb_tier = 'T3' WHERE id = $1`, params: [s] },
      { q: `INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, active) VALUES ($1, 'acct-self', 'Me', true)`, params: [s] },
      { q: `UPDATE compliance.trusted_payout_account SET active = true WHERE id = $1`, params: [A.extra.payout] },
      { q: `UPDATE core.subscription SET tier = 'enterprise' WHERE id = $1`, params: [A.extra.subscription] },
      { q: `INSERT INTO core.staff_tag (tenant_id, user_id, tag) VALUES ($1, $2, 'revenue_owner:desk')`, params: [s, A.user] },
      { q: `INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES ($1, 'finality', 'v-self', $2)`, params: [s, A.user] },
      { q: `INSERT INTO ops.outbox_message (tenant_id, channel, to_address, template, subject, body) VALUES ($1, 'email', 'x@example.com', 't', 's', 'b')`, params: [s] },
      { q: `INSERT INTO desk.deal (tenant_id) VALUES ($1)`, params: [s] },
      { q: `INSERT INTO compliance.sanction_event (tenant_id, step, trigger) VALUES ($1, 'warning', 'self')`, params: [s] },
    ])
    expect(out.map((o) => o.code)).toEqual(Array(out.length).fill('42501'))
    const [t] = await db.migrator<{ kyb: string }[]>`SELECT kyb_tier::text AS kyb FROM core.tenant WHERE id = ${s}`
    expect(t.kyb).toBe('T2')
  })

  it('neither party can move a slice, finalise a fee or pay a settlement out', async () => {
    for (const who of [A.seller.id, A.buyer.id]) {
      const out = await attempts(who, A.user, [
        { q: `UPDATE market.slice SET state = 'settled' WHERE id = $1`, params: [A.slice] },
        { q: `UPDATE market.fee_assessment SET finalised_at = ops.now(), status = 'finalised' WHERE id = $1`, params: [A.extra.feeAssessment] },
        { q: `UPDATE market.fee_assessment SET seller_fee = 0 WHERE id = $1`, params: [A.extra.feeAssessment] },
        { q: `UPDATE market.settlement SET payout_at = ops.now(), payout_amount = 100 WHERE id = $1`, params: [A.extra.settlement] },
        { q: `INSERT INTO market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency) VALUES ($1, $1, $2, $3, 1, 'USD')`, params: [who, A.listing, A.slice] },
        { q: `INSERT INTO market.evidence_pack (tenant_id, buyer_tenant_id, listing_id, slice_id) VALUES ($1, $1, $2, $3)`, params: [who, A.listing, A.slice] },
        { q: `UPDATE market.consent_request SET state = 'consented'` },
      ])
      expect(out.map((o) => o.code), who).toEqual(Array(out.length).fill('42501'))
    }
  })

  it('a seller cannot approve its own amber hold, paint its own screen band or open its own corridor', async () => {
    const s = A.seller.id
    const out = await attempts(s, A.user, [
      { q: `UPDATE compliance.screen_review SET outcome = 'approved', reviewed_at = ops.now() WHERE id = $1`, params: [A.extra.screenReview] },
      { q: `INSERT INTO compliance.screen_review (tenant_id, listing_id, band, due_at, outcome, reviewed_at) VALUES ($1, $2, 'amber', ops.now(), 'approved', ops.now())`, params: [s, A.listing] },
      { q: `UPDATE market.listing SET screen_band = 'green' WHERE id = $1`, params: [A.listing] },
      { q: `UPDATE market.listing SET corridor_status = 'open', corridor_floor = 0, corridor_ceiling = 1000 WHERE id = $1`, params: [A.listing] },
      { q: `UPDATE market.listing SET ask = 1 WHERE id = $1`, params: [A.listing] },
      { q: `UPDATE compliance.provenance_declaration SET decision = 'cleared', reviewed_at = ops.now() WHERE id = $1`, params: [A.row['compliance.provenance_declaration']] },
      { q: `UPDATE market.seller_probe_receipt SET accepted_at = ops.now() WHERE id = $1`, params: [A.row['market.seller_probe_receipt']] },
    ])
    expect(out.map((o) => o.code)).toEqual(Array(out.length).fill('42501'))
  })

  /* 0031. The attestation is the PROVIDER's statement about the commitment (08 §2.5, 19 §2)
     and it is the only evidence `market.has_fresh_attestation()` has. 0020's `party_i` let
     the seller write it, so the seller could answer the question `g_attested` and `g_listed`
     ask about its own listing — 20 §8 threat A1 with the check removed. */
  it('a seller cannot author the attestation its own listing guard reads', async () => {
    const s = A.seller.id
    const poll = A.row['market.attestation_poll']
    const out = await attempts(s, A.user, [
      { q: `INSERT INTO market.attestation_poll (listing_id, polled_at, strength, remaining_units, result) VALUES ($1, ops.now(), 'strong', 999999, 'ok')`, params: [A.listing] },
      { q: `INSERT INTO market.attestation_poll (listing_id, strength, result) SELECT listing_id, strength, result FROM market.attestation_poll WHERE id = $1`, params: [poll] },
      { q: `UPDATE market.attestation_poll SET result = 'ok' WHERE id = $1`, params: [poll] },
      { q: `UPDATE market.attestation_poll SET polled_at = ops.now() WHERE id = $1`, params: [poll] },
      { q: `UPDATE market.attestation_poll SET remaining_units = 999999 WHERE id = $1`, params: [poll] },
      { q: `DELETE FROM market.attestation_poll WHERE id = $1`, params: [poll] },
      // …nor stamp the freshness and the strength the board and the 24-hour job read (20 §2).
      { q: `UPDATE market.listing SET attestation_polled_at = ops.now() WHERE id = $1`, params: [A.listing] },
      { q: `UPDATE market.listing SET attestation_strength = 'strong' WHERE id = $1`, params: [A.listing] },
    ])
    expect(out.map((o) => o.code)).toEqual(Array(out.length).fill('42501'))

    // No tenant write policy is left to admit one, and the seller keeps its SELECT.
    const pols = await db.migrator<{ polname: string; cmd: string }[]>`
      SELECT p.polname, p.polcmd::text AS cmd FROM pg_policy p
       WHERE p.polrelid = 'market.attestation_poll'::regclass AND 'app_tenant'::regrole = ANY (p.polroles)`
    expect(pols).toEqual([{ polname: 'party_r', cmd: 'r' }])
  })

  it('the broker records the poll, and the seller’s own move then reads that row — a hard fail holds the listing (Invariant 6)', async () => {
    const s = A.seller.id
    const listing = await makeListing(db, s, await makeCommitment(db, s), A.rule, { state: 'intake' })
    // What lib/actions/transfers/attestation.ts `recordAttestationPoll` writes, as app_staff.
    const record = (result: 'ok' | 'fail') =>
      db.as('app_staff', { userId: A.user }, async (tx) => {
        await tx`INSERT INTO market.attestation_poll (listing_id, polled_at, strength, remaining_units, result)
                 VALUES (${listing}, ops.now(), 'strong', 1000, ${result})`
        await tx`UPDATE market.listing SET attestation_polled_at = ops.now(), attestation_strength = 'strong' WHERE id = ${listing}`
      })
    const move = () =>
      db
        .as('app_tenant', { tenantId: s, userId: A.user }, (tx) => tx`UPDATE market.listing SET state = 'attested' WHERE id = ${listing}`)
        .then(() => 'moved', (e: { code?: string; detail?: string }) => `${e.code}:${e.detail}`)

    await record('fail')
    expect(await move()).toBe('23514:reason=attestation_stale')

    await record('ok')
    expect(await move()).toBe('moved')
    const [row] = await db.migrator<{ state: string; attested: boolean; strength: string | null }[]>`
      SELECT state::text AS state, attested_at IS NOT NULL AS attested, attestation_strength::text AS strength
        FROM market.listing WHERE id = ${listing}`
    expect(row).toEqual({ state: 'attested', attested: true, strength: 'strong' })

    // The seller still READS every poll on its own listing (0020 party_r), and its own move
    // still wrote its own state event as the invoker.
    const [seen] = await db.as('app_tenant', { tenantId: s, userId: A.user }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.attestation_poll WHERE listing_id = ${listing}`)
    expect(seen.n).toBe(2)
    const [ev] = await db.as('app_tenant', { tenantId: s, userId: A.user }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.listing_state_event WHERE listing_id = ${listing} AND to_state = 'attested'`)
    expect(ev.n).toBe(1)
  })

  it('a seller cannot list above its own KYB tier or skip intake', async () => {
    const cols = `tenant_id, commitment_id, instrument_rule_id, units, units_available, unit, price_mode_at_listing, economic_structure,
                  committed_rate, committed_rate_currency, expires_on, seller_kyb_tier, settlement_currency, jurisdiction_pair, book`
    const vals = (tier: string) => `$1, $2, $3, 10, 10, 'PTU-month', 'desk', 'prepaid', 120, 'USD', '2027-06-30', '${tier}', 'USD', 'US-US', 'usd_cross_border'`
    const [own, above, listed] = await attempts(A.seller.id, A.user, [
      { q: `INSERT INTO market.listing (${cols}) VALUES (${vals('T2')})`, params: [A.seller.id, A.commitment, A.rule] },
      { q: `INSERT INTO market.listing (${cols}) VALUES (${vals('T3')})`, params: [A.seller.id, A.commitment, A.rule] },
      { q: `INSERT INTO market.listing (${cols}, state) VALUES (${vals('T2')}, 'listed')`, params: [A.seller.id, A.commitment, A.rule] },
    ])
    expect(own).toEqual({ code: null, count: 1 })
    expect(above.code).toBe('42501')
    expect(listed.code).toBe('42501')
  })

  it('a buyer cannot verify its own payment method, and cannot close or reopen an RFQ', async () => {
    const b = A.buyer.id
    const [ins, upd, close, cancel, reopen] = await attempts(b, A.user, [
      { q: `INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, verified_at) VALUES ($1, 'pm_self', ops.now())`, params: [b] },
      { q: `UPDATE market.buyer_payment_method SET verified_at = ops.now() WHERE id = $1`, params: [A.row['market.buyer_payment_method']] },
      { q: `UPDATE market.rfq SET state = 'closed' WHERE id = $1`, params: [A.row['market.rfq']] },
      { q: `UPDATE market.rfq SET state = 'cancelled', closed_at = ops.now() WHERE id = $1`, params: [A.row['market.rfq']] },
      { q: `UPDATE market.rfq SET state = 'open' WHERE id = $1`, params: [A.row['market.rfq']] },
    ])
    expect(ins.code).toBe('42501')
    expect(upd.code).toBe('42501')
    expect(close.code).toBe('42501')
    expect(cancel).toEqual({ code: null, count: 1 })
    // Cancelled (inside this transaction) is terminal for the buyer: the policy admits only an open row.
    expect(reopen).toEqual({ code: null, count: 0 })
  })

  it('a seller cannot revise a quote once it is revealed; a provider cannot mark its carve-out applied', async () => {
    const [revealed, sealed] = await attempts(A.seller.id, A.user, [
      { q: `UPDATE market.quote SET price_per_unit = 1 WHERE id = $1`, params: [A.extra.revealedQuote] },
      { q: `UPDATE market.quote SET price_per_unit = 49 WHERE id = $1`, params: [A.row['market.quote']] },
    ])
    expect(revealed).toEqual({ code: null, count: 0 })
    expect(sealed).toEqual({ code: null, count: 1 })
    const [applied] = await attempts(A.provider.id, A.user, [
      { q: `UPDATE market.carve_out_proposal SET applied_at = ops.now() WHERE id = $1`, params: [A.row['market.carve_out_proposal']] },
    ])
    expect(applied.code).toBe('42501')
  })

  /* 0040 · Invariant 1, 16 §10.1. The secret store is keyed `te/<tenant slug>/<adapter>` for
     every tenant at once, so a session that could write `secret_name` on its own account
     could point that account at another organisation's credential and have the nightly
     ingest (lib/jobs/register.ts#refreshAccount) read it as its own usage. */
  it('a seller cannot write the secret-store pointer on its own provider account, by any command', async () => {
    const mine = A.row['register.provider_account']
    const theirSecret = `te/${B.seller.id}/openai_admin_api`
    const out = await attempts(A.seller.id, A.user, [
      { q: `UPDATE register.provider_account SET secret_name = $2 WHERE id = $1`, params: [mine, theirSecret] },
      { q: `UPDATE register.provider_account SET secret_name = secret_name WHERE id = $1`, params: [mine] },
      {
        q: `INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter, secret_name)
            VALUES ($1, 'anthropic', 'ext-pointer', 'Pointed elsewhere', 'mock', $2)`,
        params: [A.seller.id, theirSecret],
      },
      // The rest of the account is still the tenant's, and moving it to world B is still refused.
      { q: `UPDATE register.provider_account SET display_name = 'Renamed' WHERE id = $1`, params: [mine] },
      { q: `UPDATE register.provider_account SET tenant_id = $2 WHERE id = $1`, params: [mine, B.seller.id] },
    ])
    expect(out.map((o) => o.code)).toEqual(['42501', '42501', '42501', null, '42501'])
    expect(out[3].count).toBe(1)

    // The pointer is the platform's to write, and app_staff gained nothing else on the table.
    const asStaff = (q: string, params: unknown[]) =>
      db
        .as('app_staff', { userId: A.user }, (tx) => tx.unsafe(q, params as never[]))
        .then(() => null, (e: { code?: string }) => e.code ?? 'no-sqlstate')
    expect(await asStaff(`UPDATE register.provider_account SET secret_name = $2 WHERE id = $1`, [mine, 'te/world-a/openai_admin_api'])).toBeNull()
    expect(await asStaff(`UPDATE register.provider_account SET display_name = 'Staff renamed' WHERE id = $1`, [mine])).toBe('42501')
    expect(
      await asStaff(
        `INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter) VALUES ($1, 'anthropic', 'ext-staff', 'Staff', 'mock')`,
        [A.seller.id],
      ),
    ).toBe('42501')
  })

  it('no tenant-reachable path fires apply_kyb_tier or assert_payout_account_change', async () => {
    // Both triggers hang off relations app_tenant cannot write at all.
    const [row] = await db.migrator<{ kyb: boolean; payout: boolean }[]>`
      SELECT has_table_privilege('app_tenant', 'compliance.kyb_check', 'INSERT, UPDATE') AS kyb,
             has_table_privilege('app_tenant', 'compliance.trusted_payout_account', 'INSERT, UPDATE') AS payout`
    expect(row).toEqual({ kyb: false, payout: false })
  })
})

describe('the tenant writes the application performs still work', () => {
  it('seller: provenance, distress, probe receipt, a sealed quote and its revision, a listing move, a commitment edit', async () => {
    const s = A.seller.id
    const intake = await makeListing(db, s, await makeCommitment(db, s), A.rule, { state: 'intake', corridorStatus: null, screenBand: null })
    const doc = A.row['core.document']
    const out = await attempts(s, A.user, [
      { q: `INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES ($1, 'seller_quote', 'blob/q', repeat('b', 64))`, params: [s] },
      {
        q: `INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, signed_at, channel, promotional_any, granted_any, third_party_acquired,
              from_credit_broker, no_dispute, agreement_permits_delivery, not_encumbered, document_id, retain_until)
            VALUES ($1, $2, $3, ops.now(), 'direct', false, false, false, false, true, true, true, $4, '2034-09-14')`,
        params: [s, intake, A.user, doc],
      },
      { q: `INSERT INTO compliance.distress_attestation (tenant_id, listing_id, expiry_within_days, signed_by, document_id, at) VALUES ($1, $2, 20, $3, $4, ops.now())`, params: [s, intake, A.user, doc] },
      { q: `INSERT INTO market.seller_probe_receipt (tenant_id, listing_id, document_id, observed_at, headroom) VALUES ($1, $2, $3, ops.now(), '{}')`, params: [s, intake, doc] },
      {
        q: `INSERT INTO market.quote (tenant_id, rfq_id, listing_id, price_per_unit, currency, units, submitted_at)
            VALUES ($1, $2, $3, 48, 'USD', 10, ops.now())
            ON CONFLICT (rfq_id, tenant_id) DO UPDATE SET price_per_unit = excluded.price_per_unit, units = excluded.units, listing_id = excluded.listing_id,
              currency = excluded.currency, submitted_at = excluded.submitted_at WHERE market.quote.state = 'sealed'`,
        params: [s, A.row['market.rfq'], A.listing],
      },
      { q: `UPDATE market.listing SET transfer_by = '2027-03-01' WHERE id = $1`, params: [intake] },
      // 16 §4.4 / 0033: a save of a VERIFIED record re-opens it — which is exactly what
      // lib/actions/register/commitment-core.ts `saveCommitmentIn` writes.
      { q: `UPDATE register.commitment SET label = 'renamed', data_quality = 'unverified', verified_by = null, verified_at = null WHERE id = $1`, params: [A.commitment] },
      { q: `UPDATE register.commitment SET label = 'renamed again' WHERE id = $1`, params: [A.row['register.commitment']] },
      { q: `INSERT INTO market.future_delivery_request_log (tenant_id, requested_on, surface, note) VALUES ($1, '2027-02-01', 'market.listing_wizard', 'refused')`, params: [s] },
    ])
    expect(out.map((o) => o.code)).toEqual(Array(out.length).fill(null))
    // …but the same edit that does NOT re-open a verified record is refused (16 §4.4 / 0033):
    // a verified record whose terms move without returning to `unverified` is how one person
    // re-files an index input through register.record_observed_bilateral (ADR-14).
    const [laundered] = await attempts(s, A.user, [{ q: `UPDATE register.commitment SET committed_rate = 9999 WHERE id = $1`, params: [A.commitment] }])
    expect(laundered.code).toBe('42501')
  })

  it('buyer: an RFQ opened and cancelled, a payment method added and deactivated, the NDA accepted once', async () => {
    const b = A.buyer.id
    const out = await attempts(b, A.user, [
      { q: `INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state) VALUES ($1, $2, 5, 'USD', ops.now() + interval '30 hours', 'open')`, params: [b, A.rule] },
      { q: `INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, active) VALUES ($1, 'pm_new', 'visa', '1111', true)`, params: [b] },
      { q: `UPDATE market.buyer_payment_method SET active = false WHERE id = $1`, params: [A.row['market.buyer_payment_method']] },
      { q: `INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES ($1, 'nda-v2', $2) ON CONFLICT (tenant_id, version) DO NOTHING`, params: [b, A.user] },
      { q: `INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES ($1, 'nda-v3', $2)`, params: [b, B.user] },
    ])
    expect(out.slice(0, 4).map((o) => o.code)).toEqual([null, null, null, null])
    // …and the acceptance names the person whose session it is, nobody else.
    expect(out[4].code).toBe('42501')
  })

  it('register: alert acknowledged, report revoked, lease reviewed, source revoked, workload and rule saved', async () => {
    const s = A.seller.id
    const out = await attempts(s, A.user, [
      { q: `UPDATE register.alert SET acknowledged_at = ops.now() WHERE id = $1`, params: [A.row['register.alert']] },
      { q: `UPDATE register.report_run SET revoked_at = ops.now() WHERE id = $1`, params: [A.row['register.report_run']] },
      { q: `UPDATE register.lease_assessment SET reviewed_by = $2, reviewed_at = ops.now() WHERE id = $1`, params: [A.row['register.lease_assessment'], A.user] },
      { q: `UPDATE register.provider_account SET revoked_at = ops.now(), ingest_enabled = false WHERE id = $1`, params: [A.row['register.provider_account']] },
      { q: `INSERT INTO register.workload (tenant_id, key, display_name) VALUES ($1, 'w-a', 'Again') ON CONFLICT (tenant_id, key) DO UPDATE SET display_name = excluded.display_name, team = excluded.team`, params: [s] },
      { q: `INSERT INTO register.attribution_rule (tenant_id, seq, match, active) VALUES ($1, 1, '{"model":"x"}', true) ON CONFLICT (tenant_id, seq) DO UPDATE SET match = excluded.match, workload_id = excluded.workload_id, team = excluded.team, active = true`, params: [s] },
      { q: `INSERT INTO register.connector_refusal (tenant_id, provider, reason, key_prefix_detected) VALUES ($1, 'openai', 'request_path_key', 'sk-')`, params: [s] },
    ])
    expect(out.map((o) => o.code)).toEqual(Array(out.length).fill(null))
    expect(out.map((o) => o.count)).toEqual([1, 1, 1, 1, 1, 1, 1])
    // …but a connector refusal, once written, is evidence.
    const [del] = await attempts(s, A.user, [{ q: `UPDATE register.connector_refusal SET reason = 'over_scoped' WHERE id = $1`, params: [A.row['register.connector_refusal']] }])
    expect(del.code).toBe('42501')
  })

  it('a person: follows an instrument, says "Got it", unfollows — and touches nobody else’s switch (0915, plan Part 5b)', async () => {
    const b = A.buyer.id
    const out = await attempts(b, A.user, [
      { q: `INSERT INTO market.want (tenant_id, user_id, instrument, side) VALUES ($1, $2, 'azure_ptu', 'sell')`, params: [b, A.user] },
      { q: `UPDATE market.want SET seen_at = ops.now() WHERE id = $1`, params: [A.row['market.want']] },
      { q: `DELETE FROM market.want WHERE tenant_id = $1 AND user_id = $2 AND side = 'sell'`, params: [b, A.user] },
      // …never in another person's name, and never the matcher's notice.
      { q: `INSERT INTO market.want (tenant_id, user_id, instrument, side) VALUES ($1, $2, 'azure_ptu', 'sell')`, params: [b, B.user] },
      { q: `UPDATE market.want SET notified_at = NULL, notified_ref = NULL WHERE id = $1`, params: [A.row['market.want']] },
    ])
    expect(out.map((o) => o.code)).toEqual([null, null, null, '42501', '42501'])
    expect(out.slice(0, 3).map((o) => o.count)).toEqual([1, 1, 1])
  })

  it('provider: proposes a carve-out and signs it while unsigned; another provider touches nothing', async () => {
    const p = A.provider.id
    // SECURITY-R1 SEC-031 (0803): a second person of the provider signs, in their own session,
    // with a carve_out_signature document of the provider — never the proposer (A.user).
    const signer = await makeUser(db, { name: 'Second Authority' })
    const doc = await makeDocument(db, p, 'carve_out_signature')
    const proposed = await attempts(p, A.user, [
      { q: `INSERT INTO market.carve_out_proposal (provider, instrument, class, proposed_by_tenant_id, proposed_by_user_id, proposed_at) VALUES ('azure_foundry', 'azure_ptu', 'standing-2', $1, $2, ops.now())`, params: [p, A.user] },
    ])
    const signed = await attempts(p, signer, [
      { q: `UPDATE market.carve_out_proposal SET signed_at = ops.now(), signed_document_id = $2, signed_by_user_id = $3 WHERE id = $1`, params: [A.row['market.carve_out_proposal'], doc, signer] },
    ])
    expect([...proposed, ...signed]).toEqual([{ code: null, count: 1 }, { code: null, count: 1 }])
    const [other] = await attempts(B.provider.id, B.user, [
      { q: `UPDATE market.carve_out_proposal SET note = 'x' WHERE id = $1`, params: [A.row['market.carve_out_proposal']] },
    ])
    expect(other).toEqual({ code: null, count: 0 })
  })

  it('the platform signs an acknowledgement for the person whose session it is, and for nobody else', async () => {
    const run = (signedBy: string) =>
      db.as('app_staff', { userId: A.user }, (tx) =>
        tx`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${A.seller.id}, 'finality', ${`v-${signedBy.slice(0, 8)}`}, ${signedBy}) RETURNING id`,
      ).then(() => null, (e: { code?: string }) => e.code ?? 'no-sqlstate')
    expect(await run(A.user)).toBeNull()
    expect(await run(B.user)).toBe('42501')
  })
})

/* ── 4 · fresh = live ────────────────────────────────────────────────────────────────── */

async function perimeterSnapshot(sql: Sql): Promise<string> {
  const [row] = await sql<{ s: string }[]>`
    SELECT md5(string_agg(x, '|' ORDER BY x)) AS s FROM (
      SELECT n.nspname || '.' || c.relname || ':' || coalesce(c.relacl::text, '') AS x
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname IN ('core', 'register', 'desk', 'market', 'compliance', 'ledger', 'ops', 'index')
      UNION ALL
      SELECT n.nspname || '.' || c.relname || '.' || a.attname || ':' || a.attacl::text
        FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE a.attacl IS NOT NULL AND n.nspname IN ('core', 'register', 'desk', 'market', 'compliance', 'ledger', 'ops', 'index')
      UNION ALL
      SELECT n.nspname || '.' || c.relname || ':' || p.polname || ':' || p.polcmd::text || ':' || array_to_string(p.polroles::regrole[], ',') || ':'
             || coalesce(pg_get_expr(p.polqual, p.polrelid), '') || ':' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')
        FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    ) t`
  return row.s
}

describe('the perimeter survives later migrations', () => {
  it('is idempotent: applying it again changes no privilege and no policy', async () => {
    const before = await perimeterSnapshot(db.migrator)
    await db.migrator`SELECT ops.apply_tenant_write_perimeter()`
    expect(await perimeterSnapshot(db.migrator)).toBe(before)
  })

  it('undoes a later migration that re-grants a tenant write or adds a FOR ALL tenant policy (the 0501/0801/0901 shape)', async () => {
    const before = await perimeterSnapshot(db.migrator)
    await db.migrator.begin(async (tx) => {
      await tx.unsafe(`
        GRANT SELECT, INSERT, UPDATE, DELETE ON compliance.appeal, market.carve_out_proposal, desk.deal TO app_tenant;
        DROP POLICY IF EXISTS tenant_rw ON compliance.appeal;
        CREATE POLICY tenant_rw ON compliance.appeal TO app_tenant USING (tenant_id = core.current_tenant()) WITH CHECK (tenant_id = core.current_tenant());
        DROP POLICY IF EXISTS provider_rw ON market.carve_out_proposal;
        CREATE POLICY provider_rw ON market.carve_out_proposal TO app_tenant
          USING (proposed_by_tenant_id = core.current_tenant() AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = 'provider'))
          WITH CHECK (proposed_by_tenant_id = core.current_tenant());`)
      // What lib/db/migrate.ts does after a file's body, in the same transaction.
      await tx`INSERT INTO ops.schema_migration (filename, sha256) VALUES ('9999_perimeter_probe.sql', ${'0'.repeat(64)})`
    })
    try {
      expect(await perimeterSnapshot(db.migrator)).toBe(before)
      expect((await tenantPrivileges(db.migrator, 'compliance.appeal')).table).toEqual([])
      expect((await tenantPrivileges(db.migrator, 'desk.deal')).table).toEqual([])
    } finally {
      await db.migrator`DELETE FROM ops.schema_migration WHERE filename = '9999_perimeter_probe.sql'`
    }
  })

  /* 0040's second guard. The perimeter function has been replaced twice in one wave (0031,
     0040), so the one column that points into the shared secret store does not depend on
     whoever replaces it next: `ops.revoke_tenant_secret_pointer()` runs from its own trigger
     on ops.schema_migration, after `tenant_write_perimeter` (triggers fire in name order). */
  it('re-asserts register.provider_account.secret_name even if a later migration re-grants the whole table', async () => {
    const before = await perimeterSnapshot(db.migrator)
    await db.migrator.begin(async (tx) => {
      await tx.unsafe('GRANT INSERT, UPDATE ON register.provider_account TO app_tenant')
      await tx`INSERT INTO ops.schema_migration (filename, sha256) VALUES ('9998_secret_probe.sql', ${'0'.repeat(64)})`
    })
    try {
      expect(await perimeterSnapshot(db.migrator)).toBe(before)
      const privs = await tenantPrivileges(db.migrator, 'register.provider_account')
      expect(privs.table).toEqual([])
      expect(privs.insert).not.toContain('secret_name')
      expect(privs.update).not.toContain('secret_name')
    } finally {
      await db.migrator`DELETE FROM ops.schema_migration WHERE filename = '9998_secret_probe.sql'`
    }
  })

  it('names a staff-authored relation re-granted to app_tenant when nothing re-applies the perimeter — the net is not vacuous', async () => {
    await db.admin.unsafe('GRANT UPDATE ON desk.lead TO app_tenant')
    try {
      // `status`, not `note`: 0906 (SEC-043) took SELECT on desk.lead's note from app_tenant, and
      // `SET note = note` reads the column it writes.
      const code = (await attempt(A.seller.id, A.user, `UPDATE desk.lead SET status = status`)).code
      expect(code).not.toBe('42501')
      const writable = await db.migrator<{ q: string }[]>`
        SELECT n.nspname || '.' || c.relname AS q FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE has_table_privilege('app_tenant', c.oid, 'INSERT, UPDATE, DELETE') AND n.nspname = 'desk'`
      expect(writable.map((r) => r.q).filter((q) => !(q in DECISIONS) || DECISIONS[q].cls === 'S')).toEqual(['desk.lead'])
    } finally {
      await db.migrator`SELECT ops.apply_tenant_write_perimeter()`
    }
    expect((await tenantPrivileges(db.migrator, 'desk.lead')).table).toEqual([])
  })
})
