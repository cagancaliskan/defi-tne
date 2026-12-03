-- 0601 · transfers — what the transfer lifecycle needed beyond P1's schema. Owner E-transfers
-- (range 06xx). NO new table. Every change below is a privilege, an enum value, or the
-- extension of `market.print()` that ADR-03 and P1's own comment on it assign to this
-- package. One paragraph per change, each saying why it could not be done without DDL.
--
-- Corpus: ADR-03 (market.print is the one door; it stamps printed_at) · ADR-17 (jobs) ·
-- 05 §4.4 (the ledger: balanced, INSERT-only, one currency per entry) · 20 §3 (print ≤ 2
-- business days) · Invariant 10 (a UBO-overlap trade is not a print) · Invariant 11
-- (desk_brokered carries its evidence) · Invariant 15 (journal rows are append-only).

-- ── 1 · the ledger is written by the platform, and by nothing else ────────────────────
-- 0012 granted SELECT on `ledger.*` to app_tenant and app_staff and INSERT to nobody, so
-- no runtime role could post a journal entry at all: settlement (`lib/ledger`) would have
-- had to run as app_migrator, which never serves a request (ADR-10). The settlement run is
-- a T&E operation, so the grant is to app_staff, INSERT only — the REVOKE UPDATE, DELETE
-- in 0012 stays exactly as it is, and a reversal is a new entry (`reverses_entry_id`).
GRANT INSERT ON ledger.account, ledger.journal_entry, ledger.journal_line TO app_staff;

-- `ledger.account` carries a tenant_id, so 0013's loop enabled FORCE RLS on it and gave
-- app_staff a SELECT policy only (staff writes were scoped to desk/market/compliance/ops).
-- Without a write policy the grant above would still be refused row by row.
DROP POLICY IF EXISTS staff_w ON ledger.account;
CREATE POLICY staff_w ON ledger.account FOR INSERT TO app_staff WITH CHECK (true);

-- ── 2 · three job kinds the transfer lifecycle runs (ADR-17) ──────────────────────────
-- `ops.job_kind` (0003) has transfer_by_expiry, attestation_repoll, payout_holds and
-- sla_breach, but not the ten-business-day execution window (20 §3 → failed_execution),
-- the daily three-way reconciliation (05 §4.4) or the settlement run. IF NOT EXISTS
-- because the jobs runner package may add the same values from its own range; the enum
-- ends up identical whichever file lands first.
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'execution_window';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'recon';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'settlement_run';

-- ── 3 · market.print(), completed (ADR-03) ────────────────────────────────────────────
-- P1's stub verifies the pack and inserts the reference. ADR-03 also says it "stamps
-- printed_at", and the index administrator's role cannot do that any other way: app_index
-- has no UPDATE on market.slice, by design (0012). So the function — SECURITY DEFINER,
-- the one door — now:
--   a) refuses unless the slice is `settled` (20 §3: printed follows settled, nothing else);
--   b) refuses a UBO-overlap trade (Invariant 10: `match.is_print = false` is an intra-group
--      reallocation, recorded but never a market observation — and inserting it would
--      violate `market_reference_desk_brokered_evidence`, which requires is_print);
--   c) is idempotent: a second call returns the reference the first one wrote;
--   d) chooses `venue_print` for a Mode 3 (posted) trade and `desk_brokered` otherwise;
--   e) moves the slice to `printed` through the transition trigger, so `g_printed` runs
--      against the reference just written and `slice_state_event` records the move;
--   f) records a `print_2bd` SLA breach when the print lands more than two business days
--      after settlement (20 §3; weekends-only in SQL, holidays in domain/clock).
-- The `print.enter` and `barrier_read` audit rows are written by the caller in TypeScript
-- (`lib/actions/transfers/print.ts`), because the audit hash is computed there (ADR-05).
CREATE OR REPLACE FUNCTION market.print(p_slice uuid) RETURNS uuid AS $$
DECLARE
  s market.slice; l market.listing; m market.match; p market.evidence_pack; st market.settlement;
  r market.instrument_rule; ci market.consent_instrument; doc_sha text; ref_id uuid;
  v_basis index.reference_basis;
BEGIN
  SELECT * INTO s FROM market.slice WHERE id = p_slice FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM market.refuse('slice_unknown', format('no slice %s', p_slice));
  END IF;

  -- (c) idempotent replay: the slice was printed by an earlier call.
  SELECT mr.id INTO ref_id FROM index.market_reference mr WHERE mr.slice_id = p_slice AND mr.is_print LIMIT 1;
  IF ref_id IS NOT NULL AND s.state = 'printed' THEN
    RETURN ref_id;
  END IF;

  -- (a)
  IF s.state <> 'settled' THEN
    PERFORM market.refuse('not_settled', format('a print follows settlement; the slice is at %s (20 §3)', s.state));
  END IF;

  SELECT * INTO p FROM market.evidence_pack WHERE slice_id = p_slice;
  IF NOT FOUND OR NOT p.complete THEN
    PERFORM market.refuse('evidence_pack_incomplete', 'a print requires a complete evidence pack (20 §9, ADR-03)');
  END IF;

  SELECT * INTO l FROM market.listing WHERE id = s.listing_id;
  SELECT * INTO m FROM market.match WHERE slice_id = p_slice;
  SELECT * INTO st FROM market.settlement WHERE slice_id = p_slice;
  SELECT * INTO r FROM market.instrument_rule WHERE id = l.instrument_rule_id;
  SELECT * INTO ci FROM market.consent_instrument WHERE slice_id = p_slice;
  SELECT d.sha256 INTO doc_sha FROM core.document d WHERE d.id = ci.document_id;

  IF l.desk_principal THEN
    PERFORM market.refuse('desk_principal', 'T&E is never a principal (Invariant 10)');
  END IF;
  -- (b)
  IF m.id IS NULL OR NOT m.is_print THEN
    PERFORM market.refuse('ubo_overlap_not_a_print', 'a trade between parties sharing a beneficial owner is recorded, never printed (Invariant 10)');
  END IF;

  -- (d)
  v_basis := CASE WHEN m.price_mode = 'posted' THEN 'venue_print'::index.reference_basis
                  ELSE 'desk_brokered'::index.reference_basis END;

  IF ref_id IS NULL THEN
    INSERT INTO index.market_reference (
      instrument, grade, region, data_class, tenor_start, tenor_end, basis, unit,
      rate, currency, n_inputs, methodology_version, effective_from, observed_at,
      consent_instrument_ref, countersignature_ref, desk_principal,
      listing_id, slice_id, evidence_pack_id, seller_tenant_id, buyer_tenant_id,
      pair_key, contributor_tenant_id, is_print
    ) VALUES (
      r.instrument, NULL, r.region, r.data_class, coalesce(st.payout_at, s.settled_at, ops.now()), l.expires_on::timestamptz,
      v_basis, r.unit,
      -- the signed effective all-in rate per unit; negative is a seller paying to exit (20 §5)
      coalesce(m.effective_all_in_per_unit, m.price_per_unit), m.price_currency, 1,
      (SELECT version FROM index.methodology ORDER BY effective_from DESC LIMIT 1),
      coalesce(st.payout_at, s.settled_at, ops.now()), coalesce(st.payout_at, s.settled_at, ops.now()),
      ci.id::text || ':' || coalesce(doc_sha, ''),
      p.id::text || ':' || p.pack_sha256,
      false,
      l.id, s.id, p.id, l.tenant_id, s.buyer_tenant_id,
      encode(digest(
        least(l.tenant_id::text, s.buyer_tenant_id::text) || '|' || greatest(l.tenant_id::text, s.buyer_tenant_id::text),
        'sha256'), 'hex'),
      l.tenant_id,
      m.is_print
    ) RETURNING id INTO ref_id;
  END IF;

  -- (e) through the trigger, never around it.
  UPDATE market.slice SET state = 'printed' WHERE id = p_slice;

  -- (f)
  IF s.settled_at IS NOT NULL AND ops.now() > ops.add_business_days(s.settled_at, 2) THEN
    INSERT INTO market.sla_breach (subject_type, subject_ref, sla, due_at, note)
    VALUES ('slice', p_slice, 'print_2bd', ops.add_business_days(s.settled_at, 2),
            'printed more than two business days after settlement (20 §3)');
  END IF;

  RETURN ref_id;
END $$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = market, index, core, register, ops, public;

COMMENT ON FUNCTION market.print(uuid) IS
  'ADR-03. The only path from market.* to index.market_reference. Refuses before settlement, before the evidence pack is complete, and for a UBO-overlap trade; idempotent; stamps printed_at through the slice transition trigger.';

-- CREATE OR REPLACE keeps 0012's grants; restated so this file reads complete on its own.
REVOKE EXECUTE ON FUNCTION market.print(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.print(uuid) TO app_index, app_staff;
