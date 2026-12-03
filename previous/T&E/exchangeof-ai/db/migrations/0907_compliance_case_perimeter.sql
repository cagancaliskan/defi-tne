-- 0907 · the compliance case perimeter: the case tables and columns leave app_staff. Owner LP-6
-- (compliance range 09xx). 25 Sep 2026. Founder answer 5 ("they should see less of each other's
-- data. No unnecessary data should be shown."); DECISIONS-SPEC D5, A-LP4, J10;
-- least-privilege.md §2.6, §4.4; ADR-0012 §6 and its ADR-10 amendment. Needs 0605 (the two
-- market predicates are SECURITY DEFINER before anything here is revoked) and db/roles.sql's
-- `app_compliance` (applied before the numbered migrations by lib/db/migrate.ts).
--
-- WHO RUNS AS WHAT. compliance and head_compliance run as `app_compliance`
-- (lib/db/withSession.ts `dbRoleFor`), and so do the compliance jobs (`asComplianceJob`).
-- `app_compliance` is a member of app_staff (db/roles.sql): it inherits every staff privilege
-- and every `TO app_staff` policy — including the index barrier's restrictive ones (0030,
-- 0705) — and this file gives it, and it alone, the case data below. The desk, desk_lead,
-- ops_admin, the three officers, `asStaff(null)`, the market boards (`asMarketReader`) and
-- every other job stay app_staff.
--
-- WHY A ROLE AND NOT A ROW POLICY ON app.role. A revoked grant fails LOUD (42501); a row policy
-- fails SILENT — `EXISTS` over an invisible row is `false`, a guard failing open. Every reader
-- this file misses is an error in the tests, never a guard that stopped guarding.
--
-- §1 · WHAT app_staff KEEPS (column-level SELECT; everything else moves):
--   sanctions_screen        id                      onboarding's `insert … returning id`
--                                                   (lib/actions/onboarding/kyb.ts)
--   tm_alert                id                      the TM4 raise's `insert … returning id`
--                                                   (lib/actions/{onboarding,register}/payout.ts)
--   tm_tuning_log, appeal   nothing
--   kyb_ubo                 id, tenant_id, kyb_check_id     the applicant's owner count
--   kyb_check               all but collected, adverse_media_result, vendor_ref
--                           (`event_trigger` stays: the payout guard of 0604 §5, the re-KYB
--                           trigger of 0044 and lib/actions/transfers/core/settlement.ts read it
--                           under app_staff to hold a payout while a re-verification is open;
--                           its values are the customer's own changes, not a finding)
--   screen_review           all but note, reviewed_by           (inbox, g_listed, the wizard)
--   sanction_event          all but evidence, authority_user_id, trigger
--                                                   (the attestation poll's suspension, the
--                                                   seller's own row, lifecycle guards)
--   provenance_declaration  all but counterparty, acquisition_date, channel, document_id,
--                           reviewed_by, decision_note          (g_precheck, the seller wizard)
-- A table-level REVOKE also removes the column grants of the same kind, so a re-run starts
-- clean. A column added later is not granted to app_staff until a migration says so.
--
-- §2 · THE WRITES ONLY COMPLIANCE MAKES move with the reads: disposing a sanctions screen (0906's
-- column UPDATE), dispositioning and re-owning a TM alert, the tuning log, filing and deciding an
-- appeal. The inserts the rest of the platform makes stay app_staff's: an owner added at
-- onboarding and its screen, a TM4/TM6 alert, a red-band ladder step and an amber review from
-- the wizard, a suspension from the attestation poll, a re-KYB check from the triggers.
--
-- §3 · THREE DEFINER DOORS, so no staff path reads a case table to take a decision:
--   compliance.ubo_overlap(a, b)                     createMatch's shared-owner test (was a
--                                                    join on kyb_ubo.name_hash in match.ts)
--   compliance.open_alert_id(rule, tenant, key, v)   the TM4 dedupe of both payout paths: the
--                                                    open alert's id, or NULL (the staff chain
--                                                    names the alert a second mismatch joined)
--   compliance.case_queue_counts()                   the five counts of /compliance a
--                                                    compliance or officer seat reads (no
--                                                    names): refused 42501 to any other seat
-- Each is SECURITY DEFINER (owner app_migrator, NOBYPASSRLS), search_path pinned, EXECUTE from
-- app_staff only (app_compliance by membership) — never app_tenant: a customer asking whether
-- another organisation shares an owner with it, or has an open alert, is an oracle.
-- tests/db/definer-catalog.test.ts pins all five definers of 0605 and 0907.
--
-- app_regulator is untouched. Idempotent end to end (CREATE OR REPLACE, REVOKE then GRANT). No
-- 0014 object is touched, so no `reapply-after` line. No table or column: no Drizzle mirror.

-- ══ §3 · the doors first, so nothing is ever without one ═════════════════════════════════
CREATE OR REPLACE FUNCTION compliance.ubo_overlap(a uuid, b uuid) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM compliance.kyb_ubo x JOIN compliance.kyb_ubo y ON x.name_hash = y.name_hash
     WHERE x.tenant_id = a AND y.tenant_id = b
  )
$$;
COMMENT ON FUNCTION compliance.ubo_overlap(uuid, uuid) IS
  '0907 (LP-6): true when two organisations share a beneficial owner (the same name hash). The match guard''s question, answered without the hashes; EXECUTE app_staff only.';
REVOKE EXECUTE ON FUNCTION compliance.ubo_overlap(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION compliance.ubo_overlap(uuid, uuid) TO app_staff;

CREATE OR REPLACE FUNCTION compliance.open_alert_id(p_rule text, p_tenant uuid, p_key text, p_value text) RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT a.id FROM compliance.tm_alert a
   WHERE a.rule::text = p_rule AND a.subject_tenant_id = p_tenant AND a.disposition IS NULL
     AND a.evidence ->> p_key = p_value
   ORDER BY a.opened_at DESC
   LIMIT 1
$$;
COMMENT ON FUNCTION compliance.open_alert_id(text, uuid, text, text) IS
  '0907 (LP-6): the newest undisposed TM alert of this rule on this organisation whose evidence carries key = value, or NULL — the one-open-alert dedupe of the TM4 payout paths. Nothing else about the alert; EXECUTE app_staff only.';
REVOKE EXECUTE ON FUNCTION compliance.open_alert_id(text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION compliance.open_alert_id(text, uuid, text, text) TO app_staff;

-- The seats whose /compliance overview reads these counts: the verbs `compliance.case.read` and
-- `compliance.overview.read` (lib/auth/roles.ts). tests/db/definer-catalog.test.ts holds this
-- list equal to the roles that hold either verb.
CREATE OR REPLACE FUNCTION compliance.case_queue_counts()
RETURNS TABLE (sanctions_open bigint, tm_open bigint, tm_breached bigint, appeals_open bigint, appeals_breached bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF coalesce(current_setting('app.role', true), '') NOT IN ('compliance', 'head_compliance', 'officer_ceo', 'officer_cto', 'officer_fin') THEN
    RAISE EXCEPTION 'case_counts_refused: the compliance counts are for compliance and the officers' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT
    (SELECT count(*) FROM compliance.sanctions_screen WHERE disposition IS NULL AND result <> 'clear'),
    (SELECT count(*) FROM compliance.tm_alert WHERE disposition IS NULL),
    (SELECT count(*) FROM compliance.tm_alert WHERE disposition IS NULL AND triage_due_at < ops.now()),
    (SELECT count(*) FROM compliance.appeal WHERE decision IS NULL),
    (SELECT count(*) FROM compliance.appeal WHERE decision IS NULL AND due_at < ops.now());
END
$fn$;
COMMENT ON FUNCTION compliance.case_queue_counts() IS
  '0907 (LP-6): the open sanctions, TM and appeal counts of /compliance, as numbers only, for the seats that read the overview (app.role compliance, head_compliance, officer_*); 42501 otherwise. EXECUTE app_staff only.';
REVOKE EXECUTE ON FUNCTION compliance.case_queue_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION compliance.case_queue_counts() TO app_staff;

-- ══ §1 · the reads ═══════════════════════════════════════════════════════════════════════
DO $$
DECLARE
  spec record;
  keep text;
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      -- (table, the columns app_staff keeps — NULL: every column but `hidden`, hidden)
      ('sanctions_screen',       ARRAY['id'],                               NULL::text[]),
      ('tm_alert',               ARRAY['id'],                               NULL::text[]),
      ('tm_tuning_log',          ARRAY[]::text[],                           NULL::text[]),
      ('appeal',                 ARRAY[]::text[],                           NULL::text[]),
      ('kyb_ubo',                ARRAY['id', 'tenant_id', 'kyb_check_id'],  NULL::text[]),
      ('kyb_check',              NULL::text[], ARRAY['collected', 'adverse_media_result', 'vendor_ref']),
      ('screen_review',          NULL::text[], ARRAY['note', 'reviewed_by']),
      ('sanction_event',         NULL::text[], ARRAY['evidence', 'authority_user_id', 'trigger']),
      ('provenance_declaration', NULL::text[], ARRAY['counterparty', 'acquisition_date', 'channel', 'document_id', 'reviewed_by', 'decision_note'])
    ) AS s(rel, kept, hidden)
  LOOP
    SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum)
      INTO keep
      FROM pg_attribute a
     WHERE a.attrelid = format('compliance.%I', spec.rel)::regclass AND a.attnum > 0 AND NOT a.attisdropped
       AND CASE WHEN spec.kept IS NOT NULL THEN a.attname = ANY (spec.kept) ELSE a.attname <> ALL (spec.hidden) END;
    EXECUTE format('REVOKE SELECT ON compliance.%I FROM app_staff', spec.rel);
    IF keep IS NOT NULL THEN
      EXECUTE format('GRANT SELECT (%s) ON compliance.%I TO app_staff', keep, spec.rel);
    END IF;
    EXECUTE format('GRANT SELECT ON compliance.%I TO app_compliance', spec.rel);
    RAISE NOTICE '0907: app_staff reads compliance.% (%)', spec.rel, coalesce(keep, 'nothing');
  END LOOP;
END $$;

-- ══ §2 · the writes only compliance makes ═══════════════════════════════════════════════
REVOKE UPDATE (disposition, disposed_by, disposed_at, disposition_outcome) ON compliance.sanctions_screen FROM app_staff;
GRANT UPDATE (disposition, disposed_by, disposed_at, disposition_outcome) ON compliance.sanctions_screen TO app_compliance;
REVOKE UPDATE, DELETE ON compliance.tm_alert FROM app_staff;
GRANT UPDATE ON compliance.tm_alert TO app_compliance;
REVOKE INSERT, UPDATE, DELETE ON compliance.tm_tuning_log FROM app_staff;
GRANT INSERT ON compliance.tm_tuning_log TO app_compliance;
REVOKE INSERT, UPDATE, DELETE ON compliance.appeal FROM app_staff;
GRANT INSERT, UPDATE ON compliance.appeal TO app_compliance;
