-- 0201 · register area (P5-A). Corpus: 16 §4.4 (the intake ritual; "every attested rate
-- entered during an intake is an observed_bilateral row"), 16 §6.3 step 1, ADR-14,
-- 20 §5 (the corridor needs the economic structure), 05 §2.6 (equivalence key: instrument ×
-- region × data class).
--
-- Two things, both on tables the plan gives the Register:
--
--   1. register.commitment gains the four terms the intake form collects and 0005 did not
--      carry: `economic_structure` (prepaid | take_or_pay — the corridor's sign, 20 §5) and
--      the equivalence key `instrument` / `region` / `data_class` an observed_bilateral
--      reference is filed under. All nullable: "unknown, not a guess" (16 §4.4).
--
--   2. register.record_observed_bilateral(commitment_id). A customer session (app_tenant)
--      has no grant on `index.*` — the barrier is a GRANT (0012) and stays one. Verifying a
--      commitment must still write exactly one `index.market_reference` row (ADR-14), so the
--      write goes through one narrow SECURITY DEFINER door that:
--        · reads only the caller's OWN commitment (core.current_tenant() — RLS by argument),
--        · refuses unless the commitment is verified and carries the rate triplet and the
--          instrument,
--        · inserts nothing else and returns the reference id (or the existing one: the
--          function is idempotent per commitment version).
--      The index side sees a contributor tenant id and a rate — never a name.

ALTER TABLE register.commitment
  ADD COLUMN IF NOT EXISTS economic_structure market.economic_structure,
  ADD COLUMN IF NOT EXISTS instrument market.instrument_kind,
  ADD COLUMN IF NOT EXISTS region text,
  ADD COLUMN IF NOT EXISTS data_class text;

COMMENT ON COLUMN register.commitment.economic_structure IS
  '20 §5: prepaid | take_or_pay — the sign of the corridor. NULL = unknown, not a guess (16 §4.4).';
COMMENT ON COLUMN register.commitment.instrument IS
  'The tradeable instrument this commitment is (azure_ptu, openai_gc, …) — the observed_bilateral key (ADR-14).';

-- The link from a reference row back to the commitment version that produced it. Kept in
-- the register schema (tenant-scoped, RLS) rather than as a column on index.market_reference,
-- so nothing on the index side can walk back to a tenant's commitment.
CREATE TABLE IF NOT EXISTS register.commitment_reference (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  commitment_id       uuid NOT NULL REFERENCES register.commitment(id) ON DELETE CASCADE,
  commitment_version  int NOT NULL,
  market_reference_id uuid NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (commitment_id, commitment_version)
);
CREATE INDEX IF NOT EXISTS commitment_reference_tenant_idx ON register.commitment_reference (tenant_id);

ALTER TABLE register.commitment_reference ENABLE ROW LEVEL SECURITY;
ALTER TABLE register.commitment_reference FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_rw ON register.commitment_reference;
CREATE POLICY tenant_rw ON register.commitment_reference TO app_tenant
  USING (tenant_id = core.current_tenant()) WITH CHECK (tenant_id = core.current_tenant());
DROP POLICY IF EXISTS staff_r ON register.commitment_reference;
CREATE POLICY staff_r ON register.commitment_reference FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS reg_r ON register.commitment_reference;
CREATE POLICY reg_r ON register.commitment_reference FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS migrator_all ON register.commitment_reference;
CREATE POLICY migrator_all ON register.commitment_reference TO app_migrator USING (true) WITH CHECK (true);

GRANT SELECT ON register.commitment_reference TO app_tenant, app_staff, app_regulator;
-- Append-only by grant (Invariant 15 spirit): the link is written by the function below only.
REVOKE INSERT, UPDATE, DELETE ON register.commitment_reference FROM app_tenant, app_staff, app_index, app_regulator;

CREATE OR REPLACE FUNCTION register.record_observed_bilateral(p_commitment_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  c        register.commitment;
  existing uuid;
  ref_id   uuid;
  tenant   uuid := core.current_tenant();
BEGIN
  IF tenant IS NULL THEN
    RAISE EXCEPTION 'observed_bilateral_no_tenant: a session tenant is required (ADR-10)' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO c FROM register.commitment WHERE id = p_commitment_id AND tenant_id = tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'observed_bilateral_not_found: commitment % is not visible to this tenant', p_commitment_id USING ERRCODE = '42501';
  END IF;
  IF c.data_quality <> 'verified' THEN
    RAISE EXCEPTION 'observed_bilateral_unverified: only a verified commitment is an observed rate (16 §4.4)' USING ERRCODE = '23514';
  END IF;
  IF c.committed_rate IS NULL OR c.instrument IS NULL THEN
    -- Nothing to observe: a commitment without an attested rate or an instrument is still a
    -- verified commitment, it simply contributes no reference. Not an error.
    RETURN NULL;
  END IF;

  SELECT market_reference_id INTO existing
    FROM register.commitment_reference
   WHERE commitment_id = c.id AND commitment_version = c.version;
  IF existing IS NOT NULL THEN
    RETURN existing;
  END IF;

  INSERT INTO index.market_reference (
    instrument, grade, region, data_class, tenor_start, tenor_end, basis, unit, rate, currency,
    n_inputs, methodology_version, effective_from, effective_to, observed_at, desk_principal,
    contributor_tenant_id, is_print
  ) VALUES (
    c.instrument, NULL, coalesce(c.region, 'global'), coalesce(c.data_class, 'D2'),
    c.starts_on::timestamptz, c.ends_on::timestamptz, 'observed_bilateral',
    c.committed_rate_unit, c.committed_rate, c.committed_rate_currency,
    1, 'ref-v0', coalesce(c.verified_at, ops.now()), NULL, coalesce(c.verified_at, ops.now()), false,
    c.tenant_id, false
  )
  RETURNING id INTO ref_id;

  INSERT INTO register.commitment_reference (tenant_id, commitment_id, commitment_version, market_reference_id)
  VALUES (c.tenant_id, c.id, c.version, ref_id);

  RETURN ref_id;
END $$;

COMMENT ON FUNCTION register.record_observed_bilateral(uuid) IS
  'ADR-14 / 16 §4.4: a verified commitment''s attested rate becomes one observed_bilateral market_reference. The one door from a customer session into index.*; own tenant only.';

REVOKE ALL ON FUNCTION register.record_observed_bilateral(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register.record_observed_bilateral(uuid) TO app_tenant;
