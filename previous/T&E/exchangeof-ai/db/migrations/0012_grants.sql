-- 0012 · grants — who may touch what, before any policy is written. Owner P1.
-- Corpus: integrity.md §1.11, §2.4 (the information barrier in three layers) · plan
-- Invariant 15 (append-only BY GRANT) · ADR-10.
--
-- Two ideas do the work here:
--   1. The barrier is a GRANT, not a filter. `index.*` is reachable by app_index and
--      app_regulator; app_staff and app_tenant get exactly two objects out of it (the
--      published series points and the published methodology) and nothing else. app_index
--      gets no grants on desk.* at all, and sees market.* through one view plus the
--      evidence pack and expired quotes.
--   2. Append-only is a REVOKE, not a convention. Nothing in the application can UPDATE or
--      DELETE a usage line, an audit event, a journal line or a signed instrument, because
--      the privilege is not there to be used.

-- ── schema usage ──────────────────────────────────────────────────────────────────────
GRANT USAGE ON SCHEMA core, register, desk, market, compliance, ledger, ops TO app_tenant, app_staff, app_regulator;
GRANT USAGE ON SCHEMA index TO app_index, app_regulator;
-- The two objects the rest of the company may see out of the index schema live behind
-- schema USAGE; the table grants below are what actually opens them.
GRANT USAGE ON SCHEMA index TO app_tenant, app_staff;
-- app_index needs core (the session accessors) and a narrow window on market/register.
GRANT USAGE ON SCHEMA core, market, register, ops TO app_index;
GRANT USAGE ON SCHEMA auth TO app_auth;
GRANT USAGE ON SCHEMA auth TO app_staff, app_regulator;   -- staff read the member roster; RLS-free but read-only below

-- ── app_tenant · customer and provider orgs ───────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA core, register, desk, market, compliance TO app_tenant;
GRANT SELECT ON ALL TABLES IN SCHEMA ledger, ops TO app_tenant;
GRANT INSERT ON ops.audit_event, ops.outbox_message, ops.idempotency_key TO app_tenant;
GRANT UPDATE ON ops.idempotency_key TO app_tenant;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA core, register, desk, market, compliance, ledger, ops TO app_tenant;

-- ── app_staff · te_staff ──────────────────────────────────────────────────────────────
GRANT SELECT ON ALL TABLES IN SCHEMA core, register, desk, market, compliance, ledger, ops TO app_staff;
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA desk, market, compliance, ops TO app_staff;
GRANT INSERT, UPDATE ON core.tenant, core.waitlist_entry, core.subscription, core.document, core.staff_tag,
                        core.acknowledgement, core.trading_prohibition_record, core.org_role TO app_staff;
GRANT INSERT, UPDATE ON register.price_point, register.instrument_list_rate, register.model_grade_map,
                        register.fx_rate, register.alert_rule, register.commitment, register.alert TO app_staff;
GRANT SELECT ON auth."user", auth.member, auth.organization, auth.invitation TO app_staff;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA core, register, desk, market, compliance, ledger, ops TO app_staff;

-- ── app_index · benchmark_admin (GOV3) ────────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA index TO app_index;
GRANT SELECT ON core.tenant TO app_index;              -- org names for the contributor register
GRANT INSERT ON ops.audit_event TO app_index;          -- barrier_read and print.enter
GRANT SELECT ON ops.audit_event, ops.job, ops.job_run TO app_index;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA index, ops TO app_index;
-- The window on the market side: the evidence pack, expired quotes, and one view.
GRANT SELECT ON market.evidence_pack TO app_index;
-- Explicitly NOT granted to app_index: desk.deal and everything else in desk, every
-- register table, market.listing, market.match, market.settlement, market.fee_*.

-- The two objects the rest of the company sees out of `index`.
GRANT SELECT ON index.published_series_point TO app_tenant, app_staff, app_regulator;
GRANT SELECT ON index.methodology TO app_staff;

-- ── app_regulator · read everything, write nothing ────────────────────────────────────
GRANT SELECT ON ALL TABLES IN SCHEMA core, register, desk, market, compliance, ledger, ops, index TO app_regulator;
GRANT SELECT ON auth."user", auth.member, auth.organization TO app_regulator;

-- ── app_auth · Better Auth only ───────────────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO app_auth;
GRANT SELECT ON core.tenant TO app_auth;               -- the ADR-09 membership trigger reads it
GRANT USAGE ON ALL SEQUENCES IN SCHEMA auth TO app_auth;

-- ── the barrier view (ADR-10) ─────────────────────────────────────────────────────────
-- What the index administrator may know about a slice: the shape of the trade, never the
-- parties' names, never the seller's committed rate beyond what the evidence pack holds.
CREATE OR REPLACE VIEW market.v_slice_for_index
WITH (security_barrier = true) AS
  SELECT s.id                AS slice_id,
         s.listing_id,
         s.state,
         s.units,
         l.unit,
         r.instrument,
         r.region,
         r.data_class,
         l.economic_structure,
         l.settlement_currency,
         l.expires_on,
         m.price_per_unit,
         m.price_currency,
         m.effective_all_in_per_unit,
         m.is_print,
         m.ubo_overlap,
         m.corridor_snapshot,
         s.settled_at,
         s.printed_at,
         p.id               AS evidence_pack_id,
         p.complete         AS evidence_complete,
         p.pack_sha256
    FROM market.slice s
    JOIN market.listing l ON l.id = s.listing_id
    JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
    LEFT JOIN market.match m ON m.slice_id = s.id
    LEFT JOIN market.evidence_pack p ON p.slice_id = s.id
   WHERE s.state IN ('settled', 'printed');

GRANT SELECT ON market.v_slice_for_index TO app_index;

-- Expired quotes become `venue_quote` references (20 §4); nothing else about a quote
-- crosses the barrier, and never before it has expired.
CREATE OR REPLACE VIEW market.v_expired_quote_for_index
WITH (security_barrier = true) AS
  SELECT q.id, q.rfq_id, q.price_per_unit, q.currency, q.units, q.valid_until,
         rq.instrument, rq.region, rq.data_class, rq.unit AS instrument_unit
    FROM market.quote q
    JOIN market.rfq f ON f.id = q.rfq_id
    JOIN market.instrument_rule rq ON rq.id = f.instrument_rule_id
   WHERE q.valid_until < ops.now() AND q.state IN ('expired', 'revealed', 'declined');

GRANT SELECT ON market.v_expired_quote_for_index TO app_index;

-- ADR-03: the one door through the barrier, callable by the index administrator.
REVOKE EXECUTE ON FUNCTION market.print(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.print(uuid) TO app_index, app_staff;

-- ── append-only BY GRANT (Invariant 15) ───────────────────────────────────────────────
-- Not "please do not update these" — the privilege does not exist. A test attempts an
-- UPDATE as each runtime role and asserts 42501.
REVOKE UPDATE, DELETE ON
  register.usage_line, register.report_run, register.stranding_forecast,
  register.commitment_spread, register.lease_assessment, register.commitment_revision,
  register.ingest_run,
  desk.deal_stage_event, desk.recovery_event, desk.fee_invoice,
  market.listing_state_event, market.slice_state_event, market.attestation_poll,
  market.consent_instrument, market.execution_confirmation, market.payment_event,
  market.fee_waiver, market.fee_invoice,
  compliance.sanctions_screen, compliance.sanction_event, compliance.provenance_declaration,
  ledger.journal_entry, ledger.journal_line,
  ops.reconciliation_run, ops.four_eyes_action, ops.audit_event,
  core.document
FROM app_tenant, app_staff, app_index, app_regulator;

REVOKE UPDATE, DELETE ON
  index.series_point_input, index.methodology, index.oversight_decision, index.revision
FROM app_tenant, app_staff, app_index, app_regulator;

-- Four-eyes actions are approved, which is an UPDATE of `approved_by`. The row is still
-- append-only in substance: the CHECK forbids self-approval and 0013's policy allows only
-- the approval columns to move. Staff need the one UPDATE.
GRANT UPDATE (approved_by, approved_at, executed_at) ON ops.four_eyes_action TO app_staff;
-- Halts are restored, not deleted.
GRANT UPDATE (restored_at, restore_four_eyes_id, disclosed_to_members_at) ON ops.halt TO app_staff;
-- A sanction step is lifted, with four eyes; nothing else about the row may move.
GRANT UPDATE (lifted_at, lift_four_eyes_id) ON compliance.sanction_event TO app_staff;
-- A report link is revoked; the run itself is immutable.
GRANT UPDATE (revoked_at) ON register.report_run TO app_tenant, app_staff;
-- An ingest run is opened and then closed by the same job.
GRANT UPDATE (finished_at, status, rows_in, rows_new, cost_delta, recon_delta_pct, validation_report)
  ON register.ingest_run TO app_tenant, app_staff;
-- A lease assessment is reviewed (Invariant 18): the verdict is immutable, the review is not.
GRANT UPDATE (reviewed_by, reviewed_at) ON register.lease_assessment TO app_tenant, app_staff;
-- A reconciliation run is resolved.
GRANT UPDATE (status, resolved_at) ON ops.reconciliation_run TO app_staff;
-- A series point is published once and revised at most once inside 48 hours (Invariant 20);
-- the row is otherwise append-only, and index.series_point is NOT in the REVOKE list above
-- for exactly that reason.

-- ── nothing writes `index` from outside, and nothing reads `desk` from inside ─────────
REVOKE ALL ON ALL TABLES IN SCHEMA desk FROM app_index;
REVOKE ALL ON SCHEMA desk FROM app_index;
REVOKE ALL ON ALL TABLES IN SCHEMA index FROM app_tenant, app_staff;
GRANT SELECT ON index.published_series_point TO app_tenant, app_staff;
GRANT SELECT ON index.methodology TO app_staff;
