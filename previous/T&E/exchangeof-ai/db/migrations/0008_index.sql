-- 0008 · index — Layer 3, behind the barrier. Owner P1.
-- Corpus: 16 §7 (market_reference) · 05 §2.6 · 20 §5 (signed prices, outlier band) ·
-- 20 §9 (series key) · 04 §8.2-§8.5 (governance) · integrity.md §1.6; ADR-13, 14, 16.
--
-- This schema is granted to app_index and app_regulator ONLY (0012). No staff or tenant
-- role has USAGE on it; they see `index.published_series_point` and published methodology
-- rows and nothing else. That is the barrier, and it is physical.

-- ── the reference set (ADR-13) ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS index.market_reference (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instrument            market.instrument_kind NOT NULL,
  grade                 text,                       -- nullable: the 2·2 hook (ADR-13)
  region                text NOT NULL,
  data_class            text NOT NULL,
  tenor_start           timestamptz,
  tenor_end             timestamptz,
  basis                 index.reference_basis NOT NULL,
  unit                  text NOT NULL,
  rate                  numeric(20,10) NOT NULL,    -- signed for prints (20 §5)
  rate_p10              numeric(20,10),
  rate_p90              numeric(20,10),
  currency              char(3) NOT NULL DEFAULT 'USD',
  n_inputs              int NOT NULL DEFAULT 1,
  input_hhi             numeric(8,6),
  methodology_version   text,
  effective_from        timestamptz NOT NULL,
  effective_to          timestamptz,
  observed_at           timestamptz NOT NULL,
  consent_instrument_ref text,
  countersignature_ref  text,
  desk_principal        boolean NOT NULL DEFAULT false,
  listing_id            uuid,
  slice_id              uuid,
  evidence_pack_id      uuid,
  seller_tenant_id      uuid,
  buyer_tenant_id       uuid,
  pair_key              char(64),
  contributor_tenant_id uuid,
  is_print              boolean NOT NULL DEFAULT false,
  held_for_review       boolean NOT NULL DEFAULT false,   -- ±30% outlier hold (20 §5 (ii))
  hold_reason           text,
  created_at            timestamptz NOT NULL DEFAULT ops.now(),
  -- ADR-13: a posted or modelled rate below zero is an error; a PRINT below zero is a
  -- seller paying to get out, which is a real and publishable price (20 §5).
  CONSTRAINT market_reference_non_negative_unless_print CHECK (
    basis NOT IN ('posted_rate', 'modelled', 'panel_contributed') OR rate >= 0
  ),
  -- Invariant 11 (16 §7): a desk-brokered reference is nothing without its evidence.
  CONSTRAINT market_reference_desk_brokered_evidence CHECK (
    basis <> 'desk_brokered' OR (
      consent_instrument_ref IS NOT NULL
      AND countersignature_ref IS NOT NULL
      AND evidence_pack_id IS NOT NULL
      AND desk_principal IS FALSE
      AND is_print
    )
  ),
  CONSTRAINT market_reference_validity CHECK (effective_to IS NULL OR effective_to > effective_from),
  -- Prints legitimately overlap (two trades on the same day are two observations); a
  -- posted or modelled curve does not.
  CONSTRAINT market_reference_no_overlap EXCLUDE USING gist (
    instrument WITH =, coalesce(grade, '') WITH =, region WITH =, data_class WITH =,
    basis WITH =, unit WITH =, tstzrange(effective_from, effective_to) WITH &&
  ) WHERE (basis IN ('posted_rate', 'modelled', 'panel_contributed'))
);

-- The waterfall, as a number the query can sort on: 1 venue_print · 2 desk_brokered ·
-- 3 panel_contributed / observed_bilateral · 4 venue_quote · 5 posted_rate / modelled.
ALTER TABLE index.market_reference
  DROP COLUMN IF EXISTS rank;
ALTER TABLE index.market_reference
  ADD COLUMN rank int GENERATED ALWAYS AS (
    CASE basis
      WHEN 'venue_print'         THEN 1
      WHEN 'desk_brokered'       THEN 2
      WHEN 'panel_contributed'   THEN 3
      WHEN 'observed_bilateral'  THEN 3
      WHEN 'venue_quote'         THEN 4
      WHEN 'posted_rate'         THEN 5
      WHEN 'modelled'            THEN 5
    END
  ) STORED;

CREATE INDEX IF NOT EXISTS market_reference_series_key
  ON index.market_reference (instrument, region, data_class, observed_at DESC);
CREATE INDEX IF NOT EXISTS market_reference_slice_idx ON index.market_reference (slice_id);

-- ── series (20 §9: the 2·1 key is instrument × region × data_class × tenor) ───────────
CREATE TABLE IF NOT EXISTS index.series (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code               text NOT NULL UNIQUE,        -- TE.<instrument>.<region>.<data_class>.<tenor>
  display_name       text NOT NULL,
  instrument         market.instrument_kind NOT NULL,
  region             text NOT NULL,
  data_class         text NOT NULL,
  tenor_bucket       text NOT NULL,
  unit               text NOT NULL,
  currency           char(3) NOT NULL DEFAULT 'USD',
  methodology_id     uuid,
  state              index.series_state NOT NULL DEFAULT 'draft',
  suspended_at       timestamptz,
  suspended_reason   text,
  delisted_at        timestamptz,
  cessation_fallback text,
  created_at         timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (instrument, region, data_class, tenor_bucket)
);

CREATE TABLE IF NOT EXISTS index.methodology (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version             text NOT NULL UNIQUE,
  params              jsonb NOT NULL,
  document_id         uuid REFERENCES core.document(id),
  signed_sha256       char(64),
  approved_decision_id uuid,
  effective_from      timestamptz NOT NULL,
  consultation_days   int NOT NULL DEFAULT 60,
  created_at          timestamptz NOT NULL DEFAULT ops.now()
);

DO $$ BEGIN
  ALTER TABLE index.series ADD CONSTRAINT series_methodology_fk FOREIGN KEY (methodology_id) REFERENCES index.methodology(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── series points (Invariant 20) ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS index.series_point (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_id             uuid NOT NULL REFERENCES index.series(id) ON DELETE CASCADE,
  as_of                 date NOT NULL,
  revision_no           int NOT NULL DEFAULT 0,
  value                 numeric(20,10),
  value_p10             numeric(20,10),
  value_p90             numeric(20,10),
  currency              char(3) NOT NULL DEFAULT 'USD',
  n_tx                  int NOT NULL DEFAULT 0,
  n_pairs               int NOT NULL DEFAULT 0,
  max_pair_share        numeric(5,4),
  max_contributor_share numeric(5,4),
  basis_composition     jsonb NOT NULL DEFAULT '{}',
  flagged               boolean NOT NULL,
  flag_reason           text,
  attribution           jsonb NOT NULL DEFAULT '{}',   -- {pricing, mix, composition}
  methodology_version   text NOT NULL,
  published_at          timestamptz,
  revised_at            timestamptz,
  revision_reason       text,
  locked_at             timestamptz,
  created_at            timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (series_id, as_of, revision_no),
  -- The four thresholds, together, or the point is flagged and labelled an assessment.
  CONSTRAINT series_point_threshold CHECK (
    flagged OR (n_tx >= 5 AND n_pairs >= 3 AND max_pair_share <= 0.40 AND max_contributor_share <= 0.30)
  ),
  CONSTRAINT series_point_one_revision CHECK (revision_no <= 1),
  CONSTRAINT series_point_revision_window CHECK (
    revised_at IS NULL OR (published_at IS NOT NULL AND revised_at <= published_at + interval '48 hours' AND locked_at IS NULL)
  ),
  CONSTRAINT series_point_flag_has_reason CHECK (NOT flagged OR flag_reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS series_point_series_idx ON index.series_point (series_id, as_of DESC);

-- The public view. Party fields never appear here — that is the whole contract with a
-- contributor (04 §8.4).
CREATE OR REPLACE VIEW index.published_series_point AS
  SELECT p.id, p.series_id, s.code, p.as_of, p.revision_no, p.value, p.value_p10, p.value_p90,
         p.currency, p.n_tx, p.n_pairs, p.basis_composition, p.flagged, p.flag_reason,
         p.attribution, p.methodology_version, p.published_at, p.revised_at
    FROM index.series_point p
    JOIN index.series s ON s.id = p.series_id
   WHERE p.published_at IS NOT NULL;

-- The 5-year P18 trail: every input and every exclusion, with who decided.
CREATE TABLE IF NOT EXISTS index.series_point_input (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_point_id     uuid NOT NULL REFERENCES index.series_point(id) ON DELETE CASCADE,
  market_reference_id uuid NOT NULL REFERENCES index.market_reference(id),
  weight              numeric(5,4),
  included            boolean NOT NULL,
  exclusion_reason    text,
  decided_by          uuid,
  at                  timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT series_point_input_exclusion_reason CHECK (included OR exclusion_reason IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS index.revision (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_point_id uuid NOT NULL REFERENCES index.series_point(id) ON DELETE CASCADE,
  old_value       numeric(20,10),
  new_value       numeric(20,10),
  currency        char(3) NOT NULL DEFAULT 'USD',
  reason          text NOT NULL,
  published_at    timestamptz NOT NULL DEFAULT ops.now()
);

-- Invariant 20: three consecutive flagged days suspend the series.
CREATE OR REPLACE FUNCTION index.assert_three_flagged_days() RETURNS trigger AS $$
DECLARE n_flagged int; n_seen int;
BEGIN
  SELECT count(*) FILTER (WHERE flagged), count(*) INTO n_flagged, n_seen
    FROM (
      SELECT DISTINCT ON (as_of) as_of, flagged
        FROM index.series_point
       WHERE series_id = NEW.series_id
       ORDER BY as_of DESC, revision_no DESC
    ) latest_per_day
   WHERE as_of IN (
     SELECT as_of FROM index.series_point WHERE series_id = NEW.series_id
      GROUP BY as_of ORDER BY as_of DESC LIMIT 3
   );
  IF n_seen = 3 AND n_flagged = 3 THEN
    UPDATE index.series SET suspended_at = coalesce(suspended_at, ops.now()),
           suspended_reason = coalesce(suspended_reason, 'three_flagged_days'),
           state = 'suspended'
     WHERE id = NEW.series_id AND suspended_at IS NULL;
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS series_point_three_flagged_days ON index.series_point;
CREATE TRIGGER series_point_three_flagged_days
  AFTER INSERT OR UPDATE OF flagged ON index.series_point
  FOR EACH ROW EXECUTE FUNCTION index.assert_three_flagged_days();

-- ── governance (04 §8.2-§8.5; ADR-16) ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS index.entity_record (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name          text NOT NULL,
  registration_number text NOT NULL,
  jurisdiction        char(2) NOT NULL,
  incorporated_at     date NOT NULL,
  independent_chair_user_id uuid REFERENCES auth."user"(id),
  document_id         uuid REFERENCES core.document(id),
  created_at          timestamptz NOT NULL DEFAULT ops.now()
);

CREATE TABLE IF NOT EXISTS index.oversight_member (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES auth."user"(id),
  display_name        text NOT NULL,
  independent         boolean NOT NULL,
  no_venue_volume_interest boolean NOT NULL DEFAULT false,
  provider_tenant_id  uuid REFERENCES core.tenant(id),
  appointed_at        timestamptz NOT NULL,
  ended_at            timestamptz
);

CREATE TABLE IF NOT EXISTS index.oversight_decision (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind                index.oversight_decision_kind NOT NULL,
  subject_ref         text NOT NULL,
  decided_at          timestamptz NOT NULL DEFAULT ops.now(),
  outcome             text NOT NULL CHECK (outcome IN ('accepted', 'rejected')),
  minutes_document_id uuid NOT NULL REFERENCES core.document(id),
  rejected_by         uuid[] NOT NULL DEFAULT '{}',
  four_eyes_id        uuid,
  note                text
);

DO $$ BEGIN
  ALTER TABLE index.methodology ADD CONSTRAINT methodology_decision_fk
    FOREIGN KEY (approved_decision_id) REFERENCES index.oversight_decision(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ADR-16 / GOV2: a decision is only a decision if the committee that took it was
-- constituted: a majority independent, at least one member with no venue volume interest,
-- and providers strictly under half the seats.
CREATE OR REPLACE FUNCTION index.assert_oversight_composition() RETURNS trigger AS $$
DECLARE total int; indep int; clean int; providers int;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE independent),
         count(*) FILTER (WHERE no_venue_volume_interest),
         count(*) FILTER (WHERE provider_tenant_id IS NOT NULL)
    INTO total, indep, clean, providers
    FROM index.oversight_member
   WHERE ended_at IS NULL AND appointed_at <= ops.now();

  IF total = 0 THEN
    RAISE EXCEPTION 'oversight_composition: there is no active oversight committee (04 §8.3)' USING ERRCODE = '23514';
  END IF;
  IF indep * 2 <= total THEN
    RAISE EXCEPTION 'oversight_composition: a majority must be independent of the venue and the panel (% of %) (04 §8.3)', indep, total USING ERRCODE = '23514';
  END IF;
  IF clean < 1 THEN
    RAISE EXCEPTION 'oversight_composition: at least one member must have no venue volume interest (04 §8.3)' USING ERRCODE = '23514';
  END IF;
  IF providers * 2 >= total THEN
    RAISE EXCEPTION 'oversight_composition: provider seats must be fewer than half (% of %) (19 §4 rung 4)', providers, total USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS oversight_decision_composition ON index.oversight_decision;
CREATE TRIGGER oversight_decision_composition
  BEFORE INSERT ON index.oversight_decision
  FOR EACH ROW EXECUTE FUNCTION index.assert_oversight_composition();

CREATE TABLE IF NOT EXISTS index.contributor (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  accountable_submitter_user_id uuid REFERENCES auth."user"(id),
  code_of_conduct_document_id uuid REFERENCES core.document(id),
  signed_at           timestamptz,
  quarterly_attested_at timestamptz,
  position_disclosure jsonb NOT NULL DEFAULT '{}',
  active              boolean NOT NULL DEFAULT true,
  UNIQUE (tenant_id)
);

CREATE TABLE IF NOT EXISTS index.coi_register (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth."user"(id),
  nature      text NOT NULL,
  declared_at timestamptz NOT NULL DEFAULT ops.now(),
  mitigation  text,
  reviewed_by uuid REFERENCES auth."user"(id),
  reviewed_at timestamptz
);

CREATE TABLE IF NOT EXISTS index.barrier_test_log (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tested_at      timestamptz NOT NULL DEFAULT ops.now(),
  tester_user_id uuid REFERENCES auth."user"(id),
  findings       jsonb NOT NULL DEFAULT '{}',
  document_id    uuid REFERENCES core.document(id)
);

CREATE TABLE IF NOT EXISTS index.licence (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid REFERENCES core.tenant(id) ON DELETE CASCADE,
  kind                index.licence_tier NOT NULL,
  price_amount        numeric(20,6) NOT NULL DEFAULT 0,
  currency            char(3) NOT NULL DEFAULT 'USD',
  period              text NOT NULL DEFAULT 'year',
  per_contract_amount numeric(20,6),
  seats               int,
  starts_on           date,
  ends_on             date,
  active              boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS licence_tenant_idx ON index.licence (tenant_id, kind);

-- ── GOV1: the publish guard ───────────────────────────────────────────────────────────
-- Before the FIRST unflagged point of any series is published, the administrator must be a
-- real entity on a real register with an independent chair. Not a policy page — a row.
CREATE OR REPLACE FUNCTION index.assert_publishable(p_point uuid) RETURNS void AS $$
DECLARE p index.series_point; has_entity boolean; first_unflagged boolean;
BEGIN
  SELECT * INTO p FROM index.series_point WHERE id = p_point;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'assert_publishable: no series_point %', p_point USING ERRCODE = '23503';
  END IF;

  IF p.flagged THEN RETURN; END IF;   -- an assessment may be published below threshold

  SELECT EXISTS (
    SELECT 1 FROM index.entity_record e
     WHERE e.registration_number IS NOT NULL AND e.incorporated_at IS NOT NULL
       AND e.independent_chair_user_id IS NOT NULL
  ) INTO has_entity;

  SELECT NOT EXISTS (
    SELECT 1 FROM index.series_point q
     WHERE q.series_id = p.series_id AND q.id <> p.id AND NOT q.flagged AND q.published_at IS NOT NULL
  ) INTO first_unflagged;

  IF first_unflagged AND NOT has_entity THEN
    RAISE EXCEPTION 'gov1_entity_missing: the first unflagged point needs an index.entity_record with a registration number, an incorporation date and an independent chair (04 §8.2)'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (SELECT 1 FROM index.series s WHERE s.id = p.series_id AND (s.suspended_at IS NOT NULL OR s.delisted_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'series_suspended: a suspended or de-listed series does not publish (Invariant 20)' USING ERRCODE = '23514';
  END IF;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION index.guard_series_point_publish() RETURNS trigger AS $$
BEGIN
  IF NEW.published_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.published_at IS NULL) THEN
    PERFORM index.assert_publishable(NEW.id);
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS series_point_publish_guard ON index.series_point;
CREATE CONSTRAINT TRIGGER series_point_publish_guard
  AFTER INSERT OR UPDATE OF published_at ON index.series_point
  DEFERRABLE INITIALLY IMMEDIATE
  FOR EACH ROW EXECUTE FUNCTION index.guard_series_point_publish();
