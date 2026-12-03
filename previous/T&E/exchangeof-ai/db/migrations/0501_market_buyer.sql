-- 0501 · market (buyer NDA) — Owner P5-D (market-buyer). Corpus: 20 §2 ("qualified buyers
-- under NDA"); ADR-04 (`buyer_nda_accepted_at` as a `g_matched` input).
--
-- 0007_market.sql (P1) already carries `market.listing.buyer_nda_accepted_at` — a
-- per-LISTING timestamp. That column is the right shape for the guard that reads it at
-- match time (ADR-04's `g_matched`, one buyer per Mode 1/2 match), but it cannot be what
-- gates `/market/browse`'s Mode 3 read: a posted listing is read by every qualified buyer
-- before any of them has a specific match, and a single column on the seller's own row
-- cannot record "this buyer accepted the NDA" without leaking the same flag to every other
-- buyer who has not. 20 §2 reads the NDA as a buyer-side qualification ("qualified buyers
-- under NDA"), not a per-listing artefact, so this table is the buyer-tenant-scoped record
-- that decision needs. `/market/nda` (this package) writes it; `/market/browse` (this
-- package) reads it to decide whether `provider_billing_to_buyer` renders for a given
-- reader. See this package's report for the request to P1/P5-E: reconcile the two columns,
-- or confirm `listing.buyer_nda_accepted_at` should be stamped FROM this table at match
-- time (this package cannot write to a P5-E-owned action).
CREATE TABLE IF NOT EXISTS market.buyer_nda_acceptance (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  version      text NOT NULL DEFAULT 'nda-v1',
  accepted_by  uuid NOT NULL REFERENCES auth."user"(id),
  accepted_at  timestamptz NOT NULL DEFAULT ops.now(),
  ip           inet,
  document_id  uuid REFERENCES core.document(id),
  UNIQUE (tenant_id, version)
);
CREATE INDEX IF NOT EXISTS buyer_nda_acceptance_tenant_idx ON market.buyer_nda_acceptance (tenant_id);

ALTER TABLE market.buyer_nda_acceptance ENABLE ROW LEVEL SECURITY;
ALTER TABLE market.buyer_nda_acceptance FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_rw ON market.buyer_nda_acceptance;
CREATE POLICY tenant_rw ON market.buyer_nda_acceptance TO app_tenant
  USING (tenant_id = core.current_tenant()) WITH CHECK (tenant_id = core.current_tenant());
DROP POLICY IF EXISTS staff_r ON market.buyer_nda_acceptance;
CREATE POLICY staff_r ON market.buyer_nda_acceptance FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS reg_r ON market.buyer_nda_acceptance;
CREATE POLICY reg_r ON market.buyer_nda_acceptance FOR SELECT TO app_regulator USING (true);

GRANT SELECT, INSERT ON market.buyer_nda_acceptance TO app_tenant;
GRANT SELECT ON market.buyer_nda_acceptance TO app_staff, app_regulator;

-- `market.buyer_payment_method` (0007, P1) already exists and RLS 0013 ran after it, so
-- its `tenant_rw`/`staff_r`/`staff_w`/`reg_r` policies and 0012's blanket
-- `GRANT ... ON ALL TABLES IN SCHEMA market TO app_tenant/app_staff/app_regulator` already
-- cover it — nothing to add here. (Verified by reading both files before writing this one,
-- so this package does not duplicate policies under a different name.)
