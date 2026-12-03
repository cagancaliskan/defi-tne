/* Invariant 15 — ADR-05 (the audit chain); 16 §7; 05 §4.4.
   CATALOG no runtime role holds DELETE or TRUNCATE on any append-only table, and no table-
           level UPDATE; the few column-level UPDATE grants (a revocation stamp, a review
           verdict, a four-eyes approval) are listed and must stay that list.
   DATA    every audit chain in the walkthrough database verifies (sha256(prev ‖ JCS(row))). */
import { afterAll, expect, it } from 'vitest'

import { verifyChain, type AuditRow } from '@/domain/audit'
import { catalog, closePerimeterDb, describeDb } from '../helpers/perimeter'

const APPEND_ONLY = [
  'register.usage_line', 'register.report_run', 'ops.audit_event', 'register.stranding_forecast', 'register.commitment_spread',
  'register.lease_assessment', 'register.commitment_revision', 'register.ingest_run', 'desk.deal_stage_event', 'desk.recovery_event',
  'market.listing_state_event', 'market.slice_state_event', 'market.attestation_poll', 'market.consent_instrument',
  'market.execution_confirmation', 'market.payment_event', 'market.fee_waiver', 'market.fee_invoice', 'compliance.sanctions_screen',
  'compliance.sanction_event', 'compliance.provenance_declaration', 'ledger.journal_entry', 'ledger.journal_line', 'ops.reconciliation_run',
  'ops.four_eyes_action', 'index.series_point_input', 'index.methodology', 'index.oversight_decision', 'index.revision', 'core.document',
  // W2-L1 (0101): owner authority grants — revocation is a stamp, never a delete.
  'core.member_grant',
  // W2-L8 (0606): the buyer's option (every change a row) and its confirmation (decided once).
  'market.buyer_confirmation_policy', 'market.buyer_confirmation',
]

/** The column-level UPDATE grants the build carries on append-only tables, each a stamp on the
 *  row's own lifecycle, never a rewrite of what it recorded. A new one fails here.
 *  `app_compliance` INHERITS app_staff (db/roles.sql), so it holds every app_staff stamp below as
 *  well; `COMPLIANCE_ONLY` is what it holds on top. */
const COLUMN_UPDATES = [
  'compliance.sanction_event app_staff', 'ops.four_eyes_action app_index', 'ops.four_eyes_action app_staff', 'ops.reconciliation_run app_staff',
  'register.ingest_run app_staff', 'register.ingest_run app_tenant', 'register.lease_assessment app_staff', 'register.lease_assessment app_tenant',
  'register.report_run app_staff', 'register.report_run app_tenant',
  // W2-L1 (0101): the revocation stamp — revoked_by, revoked_at, revoke_reason, once.
  'core.member_grant app_staff',
  // W2-L8 (0606): the decision, once — state and its stamps; the terms never move (trigger).
  'market.buyer_confirmation app_staff',
]

/** `compliance.sanctions_screen`: the disposition stamp — disposition, disposition_outcome,
 *  disposed_by, disposed_at (0906, SECURITY-R1 SEC-fix V3 #11), the same kind as
 *  `compliance.sanction_event`'s. 0907 (LP-6) took it from app_staff and gave it to
 *  app_compliance alone: the desk and the officers no longer dispose of a screen. The screened
 *  facts stay insert-only. */
const COMPLIANCE_ONLY = [
  'compliance.sanctions_screen app_compliance',
  // SECURITY-R2 SEC2-038 (0910 §3): the manual-review verdict on a source declaration — decision,
  // decision_note, reviewed_by, reviewed_at, once (WHERE decision IS NULL). 0900 added the columns
  // and no grant followed, so /compliance/provenance could never record a decision.
  'compliance.provenance_declaration app_compliance',
]

const RUNTIME_ROLES = ['app_tenant', 'app_staff', 'app_index', 'app_regulator', 'app_compliance']
const EXPECTED_COLUMN_UPDATES = [
  ...COLUMN_UPDATES,
  ...COLUMN_UPDATES.filter((w) => w.endsWith(' app_staff')).map((w) => w.replace(/ app_staff$/, ' app_compliance')),
  ...COMPLIANCE_ONLY,
]

afterAll(closePerimeterDb)

describeDb('Inv 15 · Append-only by grant on usage_line, report_run, audit_event, stranding_forecast, … revision, core.document', () => {
  it('no runtime role can DELETE, TRUNCATE or UPDATE a whole row of an append-only table', async () => {
    const rows = await catalog((sql) => sql<{ what: string }[]>`
      SELECT t.q || ' ' || r.r || ' ' || p.p AS what
        FROM unnest(${APPEND_ONLY}::text[]) AS t(q)
        CROSS JOIN unnest(${RUNTIME_ROLES}::text[]) AS r(r)
        CROSS JOIN (VALUES ('DELETE'), ('TRUNCATE'), ('UPDATE')) AS p(p)
       WHERE has_table_privilege(r.r, t.q, p.p)`)
    expect(rows.map((x) => x.what)).toEqual([])
  })

  it('the column-level UPDATE grants are exactly the listed lifecycle stamps', async () => {
    const rows = await catalog((sql) => sql<{ what: string }[]>`
      SELECT t.q || ' ' || r.r AS what
        FROM unnest(${APPEND_ONLY}::text[]) AS t(q)
        CROSS JOIN unnest(${RUNTIME_ROLES}::text[]) AS r(r)
       WHERE has_any_column_privilege(r.r, t.q, 'UPDATE')`)
    // (Sorted here, not by ORDER BY: the database's collation need not agree with JS's.)
    expect(rows.map((x) => x.what).sort()).toEqual([...EXPECTED_COLUMN_UPDATES].sort())
  })

  it('every audit chain verifies: sha256(prev_hash ‖ canonical JSON of the row), linked row to row', async () => {
    const events = await catalog((sql) => sql<Record<string, unknown>[]>`
      SELECT e.id::text AS id, tenant_id::text, actor_user_id::text, actor_role, action, resource_type, resource_id, host(ip) AS ip,
             to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at, detail, prev_hash, hash
        FROM ops.audit_event e ORDER BY e.id`)
    // (ORDER BY the table's bigint id: `id::text AS id` would sort "100" before "39".)
    const chains = new Map<string, AuditRow[]>()
    for (const e of events) {
      const key = (e.tenant_id as string | null) ?? 'platform'
      const row = { id: String(e.id), tenant_id: e.tenant_id as string | null, actor_user_id: e.actor_user_id as string | null, actor_role: e.actor_role as string | null, action: String(e.action), resource_type: e.resource_type as string | null, resource_id: e.resource_id as string | null, ip: e.ip as string | null, at: String(e.at), detail: e.detail as AuditRow['detail'], prev_hash: String(e.prev_hash), hash: String(e.hash) }
      chains.set(key, [...(chains.get(key) ?? []), row as AuditRow])
    }
    expect(chains.size).toBeGreaterThan(1)
    const broken = [...chains].map(([key, rows]) => ({ key, v: verifyChain(rows), rows })).filter((c) => !c.v.ok).map((c) => `${c.key} at row ${c.v.brokenAt} (id ${c.rows[c.v.brokenAt ?? 0]?.id})`)
    expect(broken).toEqual([])
  })
})
