-- 0701 · index area — the privileges and the one view the index administrator's own pages
-- need. Owner F-index (range 07xx). NO new table: every object this area renders already
-- exists in 0008 (P1). What was missing was the right to do the work.
--
-- Corpus: 04 §8.4 / §8.4.1 (a separate administrator with its own staff and systems) ·
-- 05 §5 (publication API, methodology versioning, oversight tooling, restatement feed) ·
-- ADR-03 (market.print is the one door) · ADR-10 (the barrier is a GRANT) · Invariant 23
-- (idempotency on every mutating action) · Invariant 12 (the 5-year trail, the CoI
-- register, the annual barrier test).
--
-- Why each grant, one line each. Nothing here widens what app_index may see of the market:
-- the market-side window stays exactly `market.evidence_pack`, `market.v_slice_for_index`,
-- `market.v_expired_quote_for_index` and `market.print(uuid)` from 0012.

-- 1 · Invariant 23. Every mutating Server Action replays its stored response for 24h.
--     0012 gave app_tenant this and forgot app_index, so an index action could not take a
--     client idempotency key at all.
GRANT SELECT, INSERT, UPDATE ON ops.idempotency_key TO app_index;

-- 2 · 05 §5: "a nightly job that reproduces the trailing 30 days ... and alerts on any
--     divergence". The alert is an `ops.internal_alert` row; the administrator has to be
--     able to raise and to read its own pages.
GRANT SELECT, INSERT ON ops.internal_alert TO app_index;
GRANT UPDATE (acknowledged_at, acknowledged_by) ON ops.internal_alert TO app_index;

-- 3 · The index jobs (index_recompute, three_flagged_days, delist_20bd, quarterly_review,
--     audit_verify) queue and record themselves like every other job (ADR-17).
GRANT INSERT, UPDATE ON ops.job TO app_index;
GRANT INSERT, UPDATE ON ops.job_run TO app_index;

-- 4 · 04 §8.4: minutes are required on every oversight decision, methodology records are
--     signed, the cessation policy is published as a versioned document, and the annual
--     barrier test retains its findings. All four are `core.document` rows, and
--     `index.oversight_decision.minutes_document_id` is NOT NULL — without INSERT here the
--     committee cannot minute a decision at all.
GRANT SELECT, INSERT ON core.document TO app_index;

-- 5 · The k-anonymised panel aggregate (PRD §6; 19 §4 rung 1) is computed on the OPERATING
--     side — it reads `register.*`, which app_index deliberately cannot — and written by
--     app_staff. 0012 enumerated app_staff's register writes and omitted this one.
GRANT INSERT, UPDATE ON register.panel_aggregate TO app_staff;

-- 6 · The index administrator's own people, and only its own people.
--     `/index/oversight`, `/index/coi`, `/index/contributors` and the GOV1 entity record
--     name human beings; `auth."user"` itself is never granted to app_index, because the
--     roster of the operating company is not the administrator's business (04 §8.4 "no
--     shared personnel" cuts both ways). This view is the exact complement: the members of
--     a `benchmark_admin` tenant, nothing else.
CREATE OR REPLACE VIEW index.v_person
WITH (security_barrier = true) AS
  SELECT u.id, u.name, u.email
    FROM auth."user" u
   WHERE EXISTS (
     SELECT 1
       FROM auth.member m
       JOIN core.tenant t ON t.id = m.organization_id
      WHERE m.user_id = u.id AND t.org_type = 'benchmark_admin'
   );

GRANT SELECT ON index.v_person TO app_index, app_regulator;

COMMENT ON VIEW index.v_person IS
  '04 §8.4 — the index administrator''s own staff, the only people app_index may name. auth."user" is never granted to app_index.';
