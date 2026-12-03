-- 0033 · the Register's two integrity rules that lived only in TypeScript.
-- Owner P1 / P5-A (wave-4b security fixer VERIFY).
--
-- Corpus:
--   16 §4.4 — the intake ritual. "Every term may carry the clause it was read from … a second
--     human confirms the record against the document. The person who verifies is not the
--     person who entered it, and any change to a verified record re-opens it: data_quality
--     returns to unverified until a second human confirms again."
--   ADR-14 / 0201 — a verified commitment's attested rate becomes exactly ONE
--     index.market_reference(basis='observed_bilateral') through
--     register.record_observed_bilateral(), the single SECURITY DEFINER door from a customer
--     session into index.* .
--   05 §3 (Layer 1 — Desk), rules (1) and (2): "The baseline is frozen and countersigned
--     before engagement — otherwise we are grading our own homework and the invoice is
--     indefensible", and "realised_stranded is computed at expiry by the same model_version
--     that produced the baseline, from the same code path".
--   plan Invariant 19 — desk.deal `baseline_before_engagement` CHECK: the fee baseline is a
--     `stranding_forecast` row (desk.deal.baseline_forecast_id) plus a countersigned document.
--   plan Invariant 15 — append-only BY GRANT on stranding_forecast, commitment_spread,
--     lease_assessment, commitment_revision.
--   plan Invariant 18 — lease verdicts are draft until reviewed_by; PRD §2.8 — the alert engine.
--   plan Invariant 14 / ADR-10 — the DB role per org type; db/roles.sql: app_migrator "runs
--     the seed; NEVER a runtime connection".
--   0023 (the tenant write perimeter this composes with; 0024 and 0031 narrowed two of its
--     decisions by replacing ops.apply_tenant_write_perimeter() wholesale — this file
--     deliberately does NOT replace that function, so neither decision is clobbered again).
--
-- ── DEFECT 1 (major, security) · second-person verification was a TypeScript rule ────────
-- `lib/actions/register/commitments.ts verifyCommitmentAction` compares the session user with
-- the last `register.commitment.save` actor from ops.audit_event and refuses
-- `verifier_must_differ`. Nothing below it enforced that. 0023 classifies register.commitment
-- as T (tenant-authored, whole row INSERT and UPDATE), so on the live database, as app_tenant,
-- one customer user could do all of this without the action:
--     INSERT INTO register.commitment (…, committed_rate, data_quality, verified_by, verified_at)
--          VALUES (…, 9999, 'verified', <myself>, ops.now());
--     SELECT register.record_observed_bilateral(<id>);      -- one index.market_reference row
-- and, worse, could launder an already-verified record:
--     UPDATE register.commitment SET committed_rate = 9999 WHERE id = <verified by someone else>;
--     SELECT register.record_observed_bilateral(<id>);      -- a NEW reference, new version
-- because record_observed_bilateral is EXECUTE-granted to app_tenant, is idempotent per
-- commitment VERSION (0201), and asks only that the row be `verified` and carry a rate. One
-- user could therefore manufacture an index input. 16 §4.4's two sentences are the whole
-- defence, and both now live here as well:
--   (a) a commitment is never BORN verified — verification is a second act on a saved row;
--   (b) when data_quality becomes 'verified' (or verified_by / verified_at is re-stamped),
--       verified_by must be core.current_user() and must differ from the user who last saved
--       the row;
--   (c) a change to any TERM of a verified record re-opens it — data_quality must leave
--       'verified' in the same statement. Without (c), (a) and (b) are bypassable in one
--       UPDATE, as above.
-- The action keeps its own check and its own `verifier_must_differ` message: this is the
-- backstop, not the replacement.
--
-- WHO LAST SAVED THE ROW. register.commitment carries no `saved_by` column and the Drizzle
-- mirror (lib/db/schema/register.ts) is outside this package's paths, so the answer is read
-- from the ledger the corpus already gives it: register.commitment_revision. 0005's
-- `snapshot_commitment` writes one revision per UPDATE with `version = OLD.version` and
-- `changed_by = core.current_user()`, so for a row at version V the person who last wrote it
-- is `changed_by` of revision V-1 — a lookup that does not depend on trigger firing order
-- (the snapshot for the update in flight is version V, which is never read here). A row at
-- version 1 has never been updated, so this file adds the missing genesis row: an AFTER INSERT
-- trigger writes revision version 0 (`before = '{}'`) naming the creator. Existing rows are
-- backfilled from their first `register.commitment.save` audit event, which is what the
-- TypeScript check already reads; the seed writes one per seeded commitment.
-- register.commitment_revision is append-only for app_tenant (INSERT only, 0023) and
-- UNIQUE (commitment_id, version), so a tenant can neither rewrite nor displace a marker.
-- `lib/queries/register/commitments.ts listRevisions` filters version 0 out: a creation is not
-- a revision of anything, and the page's diff list is unchanged.
--
-- ── DEFECT 2 (minor, security) · the engine's outputs were writable by a human session ────
-- register.stranding_forecast, register.commitment_spread, register.lease_assessment and
-- register.alert are written by jobs that run AS THE TENANT (lib/jobs/register.ts through
-- `asTenantId`, lib/jobs/alerts.ts through `withSession({… userId: null …})`), so 0023's
-- tenant INSERT policy let an ordinary customer SESSION insert its own. A forecast row is the
-- Desk's fee baseline (Invariant 19; desk.deal.baseline_forecast_id → stranding_forecast), and
-- 05 §3 says in as many words that a baseline the engaged party authored makes the invoice
-- indefensible; the same row's model_version is what rule (2) pins `realised_stranded` to. A
-- spread row carries the onerous-contract indication a disclosure export reads (Invariant 18),
-- a lease row a verdict a finance reviewer signs, an alert the suppression and cooldown state
-- PRD §2.8 defines.
--
-- THE DECISION: they stay tenant-role rows — Invariant 15's mechanism is the GRANT, and moving
-- the write to app_staff would split the per-tenant transaction that reads usage under RLS and
-- writes the result in the same breath (and would put the row outside the RLS boundary that
-- owns it) — but the INSERT policy is pinned to the ENGINE'S OWN RUN. A job transaction sets
-- `app.user_id` to the empty string (lib/queries/register/sql.ts `asTenantId`,
-- lib/jobs/alerts.ts), so `core.current_user()` is NULL; a signed-in customer or provider
-- session always carries its user. The pinned WITH CHECK is therefore
--     tenant_id = core.current_tenant() AND core.current_user() IS NULL
-- — the tenant boundary is untouched (0023's read decisions and the
-- `core.current_tenant()`-names-every-check rule both still hold) and a human session can no
-- longer author an engine output. The UPDATE halves are NOT pinned: acknowledging an alert
-- (PRD §2.8) and reviewing a lease verdict (Invariant 18) are human acts, by design.
--
-- HOW IT SURVIVES LATER MIGRATIONS. 0023 keeps its decisions in
-- `ops.apply_tenant_write_perimeter()`, re-run inside every later migration's transaction by
-- the AFTER INSERT trigger on ops.schema_migration. That function creates `tenant_i` only when
-- it is MISSING, so it will not widen a policy that already exists — but a file that drops one
-- would get the unpinned version back. So the pin is its own idempotent function and the
-- trigger body runs both, in order. Nothing in 0023/0024/0031's own function is touched.

-- ══ 1 · the creation marker (revision version 0) ═════════════════════════════════════════

CREATE OR REPLACE FUNCTION register.record_commitment_creator() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  -- 16 §4.4: who ENTERED the record. 0005's snapshot_commitment covers every later save;
  -- this is the one write it cannot see. `before = '{}'` says "there was nothing before".
  INSERT INTO register.commitment_revision (tenant_id, commitment_id, version, before, after, changed_by, at)
  VALUES (NEW.tenant_id, NEW.id, 0, '{}'::jsonb, to_jsonb(NEW), core.current_user(), ops.now())
  ON CONFLICT (commitment_id, version) DO NOTHING;
  RETURN NULL;
END $fn$;

COMMENT ON FUNCTION register.record_commitment_creator() IS
  '0033 / 16 §4.4: revision 0 names the person who entered a commitment, so the second-person rule has a first person for a record that has never been updated.';

DROP TRIGGER IF EXISTS commitment_creation_revision ON register.commitment;
CREATE TRIGGER commitment_creation_revision
  AFTER INSERT ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.record_commitment_creator();

-- Existing rows: the enterer is the first `register.commitment.save` audit actor — exactly the
-- row verifyCommitmentAction already reads. `after = '{}'` because the row as created is not
-- recoverable; the reader skips version 0 anyway.
INSERT INTO register.commitment_revision (tenant_id, commitment_id, version, before, after, changed_by, at)
SELECT c.tenant_id, c.id, 0, '{}'::jsonb, '{}'::jsonb, e.actor_user_id, c.created_at
  FROM register.commitment c
  LEFT JOIN LATERAL (
    SELECT a.actor_user_id
      FROM ops.audit_event a
     WHERE a.resource_type = 'commitment' AND a.resource_id = c.id::text
       AND a.action = 'register.commitment.save'
     ORDER BY a.id ASC
     LIMIT 1
  ) e ON true
 WHERE NOT EXISTS (
   SELECT 1 FROM register.commitment_revision r WHERE r.commitment_id = c.id AND r.version = 0
 );

-- ══ 2 · second-person verification (16 §4.4) ═════════════════════════════════════════════
-- Named to sort before `commitment_revision_snapshot`, but it does not depend on that: the
-- version-V-1 lookup and the OLD/NEW term comparison are both firing-order independent.

CREATE OR REPLACE FUNCTION register.assert_second_person_verification() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  actor      uuid := core.current_user();
  last_saver uuid;
  terms_moved boolean;
BEGIN
  -- db/roles.sql: app_migrator "runs the seed; NEVER a runtime connection". The seed, the test
  -- factories and DDL write verified records directly and are not sessions with a second human.
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- (a) verification is a second ACT: nothing is born verified.
    IF NEW.data_quality = 'verified' THEN
      RAISE EXCEPTION 'verification_not_at_intake: a commitment cannot be inserted already verified — a second human verifies a saved record (16 §4.4)'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Everything but the verification stamp itself is a TERM of the record.
  terms_moved := EXISTS (
    SELECT 1
      FROM jsonb_each(to_jsonb(OLD)) o
      FULL JOIN jsonb_each(to_jsonb(NEW)) n ON n.key = o.key
     WHERE coalesce(o.key, n.key) NOT IN ('data_quality', 'verified_by', 'verified_at', 'version', 'updated_at')
       AND o.value IS DISTINCT FROM n.value
  );

  -- (c) a change to a verified record re-opens it (16 §4.4). Without this, a record verified by
  -- a second human can be re-priced by the first and re-filed with
  -- register.record_observed_bilateral(), which is idempotent per VERSION, not per row.
  IF OLD.data_quality = 'verified' AND NEW.data_quality = 'verified' AND terms_moved THEN
    RAISE EXCEPTION 'verification_reopens: a change to a verified commitment returns data_quality to unverified until a second human confirms again (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.data_quality <> 'verified' THEN
    RETURN NEW;
  END IF;

  -- An already-verified row whose stamp is untouched: nothing to judge.
  IF OLD.data_quality = 'verified'
     AND NEW.verified_by IS NOT DISTINCT FROM OLD.verified_by
     AND NEW.verified_at IS NOT DISTINCT FROM OLD.verified_at THEN
    RETURN NEW;
  END IF;

  -- (b) the verifier is the session, and the session is not the last saver.
  IF actor IS NULL THEN
    RAISE EXCEPTION 'verification_no_actor: verification needs a signed-in verifier (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.verified_by IS DISTINCT FROM actor THEN
    RAISE EXCEPTION 'verification_not_the_session: verified_by must be the person whose session verifies (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;
  -- ADR-17 / Invariant 17: verified_at is the platform clock — it becomes observed_at and
  -- effective_from on the index.market_reference 0201 writes.
  IF NEW.verified_at IS DISTINCT FROM ops.now() THEN
    RAISE EXCEPTION 'verification_clock: verified_at is stamped by the business clock, not by the session (ADR-17)'
      USING ERRCODE = '42501';
  END IF;

  SELECT r.changed_by INTO last_saver
    FROM register.commitment_revision r
   WHERE r.commitment_id = OLD.id AND r.version = OLD.version - 1;

  IF last_saver IS NOT NULL AND last_saver = NEW.verified_by THEN
    RAISE EXCEPTION 'verifier_must_differ: the person who verifies is not the person who entered it (16 §4.4)'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END $fn$;

COMMENT ON FUNCTION register.assert_second_person_verification() IS
  '16 §4.4 / ADR-14: data_quality = ''verified'' needs a second human — verified_by is the session, differs from the last saver (commitment_revision version-1), and a change to a verified record re-opens it. The backstop under lib/actions/register/commitments.ts verifyCommitmentAction.';

DROP TRIGGER IF EXISTS assert_second_person_verification ON register.commitment;
CREATE TRIGGER assert_second_person_verification
  BEFORE INSERT OR UPDATE ON register.commitment
  FOR EACH ROW EXECUTE FUNCTION register.assert_second_person_verification();

-- ══ 3 · the engine's outputs are the engine's (Invariant 19; 05 §3) ══════════════════════

CREATE OR REPLACE FUNCTION ops.apply_register_engine_write_pin()
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  d     record;
  rel   regclass;
  check_expr constant text := 'tenant_id = core.current_tenant() AND core.current_user() IS NULL';
BEGIN
  FOR d IN
    SELECT * FROM (VALUES
      -- 05 §3 (1)/(2), Invariant 19: the Desk's frozen fee baseline is one of these rows.
      ('register.stranding_forecast', 'tenant_i'),
      -- Invariant 18: the onerous indication and the suppressed dollar headline.
      ('register.commitment_spread', 'tenant_i'),
      -- Invariant 18: draft until reviewed_by — the verdict itself is the engine's.
      ('register.lease_assessment', 'tenant_i'),
      -- PRD §2.8: the eight alert types, their buckets, cooldowns and suppression.
      ('register.alert', 'tenant_i')
    ) AS v(rel, pol)
  LOOP
    rel := to_regclass(d.rel);
    CONTINUE WHEN rel IS NULL;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policy p
       WHERE p.polrelid = rel AND p.polname = d.pol AND p.polcmd = 'a'
         -- pg_get_expr deparses the call as core."current_user"(), so match loosely.
         AND pg_get_expr(p.polwithcheck, p.polrelid) LIKE '%current_user%IS NULL%'
    ) THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.pol, rel);
      EXECUTE format('CREATE POLICY %I ON %s FOR INSERT TO app_tenant WITH CHECK (%s)', d.pol, rel, check_expr);
    END IF;
  END LOOP;
END $fn$;

COMMENT ON FUNCTION ops.apply_register_engine_write_pin() IS
  '0033: the Register engine''s outputs (forecast, spread, lease verdict, alert) may be INSERTed only by a transaction with no human actor — the nightly job''s own run. Idempotent; re-run after every migration beside ops.apply_tenant_write_perimeter().';

REVOKE ALL ON FUNCTION ops.apply_register_engine_write_pin() FROM PUBLIC;

-- The trigger body 0023 installed on ops.schema_migration, now running both. Same trigger,
-- same function name: 0024 and 0031 replace ops.apply_tenant_write_perimeter() and neither
-- touches this one.
CREATE OR REPLACE FUNCTION ops.reapply_tenant_write_perimeter()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  PERFORM ops.apply_tenant_write_perimeter();
  PERFORM ops.apply_register_engine_write_pin();
  RETURN NULL;
END
$fn$;

REVOKE ALL ON FUNCTION ops.reapply_tenant_write_perimeter() FROM PUBLIC;

SELECT ops.apply_tenant_write_perimeter();
SELECT ops.apply_register_engine_write_pin();
