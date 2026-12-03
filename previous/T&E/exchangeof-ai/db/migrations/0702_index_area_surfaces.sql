-- 0702 · index area — the policies 0701 could not see, one decision table and the two
-- public views. Owner F-index (range 07xx). 0701 is applied and immutable; this file carries
-- what the first real reads of the administrator's pages showed was missing.
--
-- Corpus: 04 §8.2 (rank 1b: "full contract terms held by the administrator") · 04 §8.4 (P18
-- five-year trail of every input, exclusion and its author) · 04 §8.5 (revisions published)
-- · 05 §5 (publication API, restatement feed, free current-day headline, licensed history)
-- · 20 §9 (party names, contracted rates and individual prices are never published) ·
-- 18 §Numbers rule 5 (sample count beside every published price) · ADR-10 · Invariant 15.

-- 1 · A GRANT without a policy is a grant on zero rows. `core.document` and
--     `market.evidence_pack` are FORCE ROW LEVEL SECURITY (0013) and carry no policy for
--     app_index, so 0701's `GRANT SELECT, INSERT ON core.document` and 0012's
--     `GRANT SELECT ON market.evidence_pack` returned nothing and refused every insert.
--
--     The administrator reads the evidence behind a print (04 §8.2 rank 1b: it holds more
--     about a brokered deal than it would about a venue print — both signatures, the
--     consent instrument, the terms) and writes only its own documents: minutes, signed
--     methodology records, the cessation policy, barrier-test findings, the entity record.
DROP POLICY IF EXISTS index_r ON core.document;
CREATE POLICY index_r ON core.document FOR SELECT TO app_index USING (true);
DROP POLICY IF EXISTS index_w ON core.document;
CREATE POLICY index_w ON core.document FOR INSERT TO app_index WITH CHECK (kind LIKE 'index.%');

DROP POLICY IF EXISTS index_r ON market.evidence_pack;
CREATE POLICY index_r ON market.evidence_pack FOR SELECT TO app_index USING (true);

-- 2 · 08 §11 CB5/CB9: an open `index_publication` halt stops publication. The publish
--     action has to be able to see the halt to refuse in its name.
GRANT SELECT ON ops.halt TO app_index;

-- 3 · 08 §6: restoring a suspended series is an `index_override` — two named people, the
--     approver not the revenue owner. The request and the approval are rows the
--     administrator writes; as for app_staff in 0012, only the approval columns may move.
GRANT SELECT, INSERT ON ops.four_eyes_action TO app_index;
GRANT UPDATE (approved_by, approved_at, executed_at) ON ops.four_eyes_action TO app_index;

-- 4 · 05 §5: history is a licensed feed. The API reads the caller's own licence row;
--     `tenant_rw` (0013) already scopes it to `core.current_tenant()`, the grant was missing.
GRANT SELECT ON index.licence TO app_tenant;

-- 5 · Intake decisions. Accepting a pack creates the reference row (market.print, ADR-03);
--     rejecting one creates nothing — and a rejection that leaves no row is a rejection the
--     administrator cannot evidence (P18: "every filter decision, every exclusion … and the
--     individual who made it"). The pack returns to the desk; this row says who returned it,
--     why, and against which pack hash, so a re-completed pack reappears in the queue.
CREATE TABLE IF NOT EXISTS index.intake_decision (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slice_id            uuid NOT NULL,
  evidence_pack_id    uuid NOT NULL,
  pack_sha256         char(64),
  outcome             text NOT NULL CHECK (outcome IN ('accepted', 'rejected')),
  reason              text,
  market_reference_id uuid REFERENCES index.market_reference(id),
  decided_by          uuid NOT NULL REFERENCES auth."user"(id),
  decided_at          timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT intake_decision_reason_on_reject CHECK (outcome = 'accepted' OR (reason IS NOT NULL AND length(trim(reason)) > 0)),
  CONSTRAINT intake_decision_reference_on_accept CHECK (outcome = 'rejected' OR market_reference_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS intake_decision_pack_idx ON index.intake_decision (evidence_pack_id, decided_at DESC);

GRANT SELECT, INSERT ON index.intake_decision TO app_index;
GRANT SELECT ON index.intake_decision TO app_regulator;
REVOKE UPDATE, DELETE ON index.intake_decision FROM app_tenant, app_staff, app_index, app_regulator;

COMMENT ON TABLE index.intake_decision IS
  '04 §8.4 P18 — every intake accept/reject with its author and the pack hash it was decided against. Append-only by grant.';

-- 6 · The public headline (05 §5 free tier; 20 §9 "what is published"). What
--     `index.published_series_point` lacks for 18 §Numbers rule 5 is the counterparty count
--     ("Based on n transactions from m counterparties") and the unit. Both are computed here
--     from the append-only input trail, so the number on the page is reproducible from the
--     rows that produced the point. Deliberately absent: p10/p90 (with few prints a
--     percentile IS a single print), every party field, every input row.
CREATE OR REPLACE VIEW index.v_public_headline
WITH (security_barrier = true) AS
  SELECT p.id,
         p.series_id,
         s.code,
         s.display_name,
         s.instrument,
         s.region,
         s.data_class,
         s.tenor_bucket,
         s.unit,
         s.state            AS series_state,
         s.suspended_at,
         s.delisted_at,
         p.as_of,
         p.revision_no,
         p.value,
         p.currency,
         p.n_tx,
         p.n_pairs,
         p.basis_composition,
         p.flagged,
         p.flag_reason,
         p.attribution,
         p.methodology_version,
         p.published_at,
         p.revised_at,
         (SELECT count(DISTINCT party)
            FROM index.series_point_input i
            JOIN index.market_reference r ON r.id = i.market_reference_id
            CROSS JOIN LATERAL (VALUES (r.seller_tenant_id), (r.buyer_tenant_id)) AS v(party)
           WHERE i.series_point_id = p.id AND i.included AND v.party IS NOT NULL)::int AS counterparty_count
    FROM index.series_point p
    JOIN index.series s ON s.id = p.series_id
   WHERE p.published_at IS NOT NULL;

GRANT SELECT ON index.v_public_headline TO app_tenant, app_staff, app_index, app_regulator;

COMMENT ON VIEW index.v_public_headline IS
  '05 §5; 20 §9; 18 §Numbers r5 — published points with unit and counterparty count. No party field, no percentile, no input row.';

-- 7 · The restatement feed (05 §5: "a benchmark that silently restates is not one"; 04 §8.5
--     "with the reason published"). `index.revision` is behind the barrier; this is the
--     part of it that is public by rule.
CREATE OR REPLACE VIEW index.published_revision
WITH (security_barrier = true) AS
  SELECT r.id,
         s.code,
         s.unit,
         p.as_of,
         r.old_value,
         r.new_value,
         r.currency,
         r.reason,
         r.published_at,
         p.methodology_version
    FROM index.revision r
    JOIN index.series_point p ON p.id = r.series_point_id
    JOIN index.series s ON s.id = p.series_id;

GRANT SELECT ON index.published_revision TO app_tenant, app_staff, app_index, app_regulator;

COMMENT ON VIEW index.published_revision IS
  '04 §8.5; 05 §5 — the restatement feed: old value, new value, the published reason.';
