-- 0040 · the secret-store pointer is the app's, not the tenant's. Owner P1 (wave-4b fixer).
-- Corpus: Invariant 1 (T&E never holds credits, keys, funds or a provider account: no
-- `*key|secret|token*` column except `*_sha256` and `secret_name`) · 16 §10.1 (the secret
-- store: the application keeps a NAME, the value lives in the vault, and the application is
-- what reads it) · 16 §2.2 (the connector and the account it reads) · 0023 (the tenant write
-- perimeter this narrows by one column) · 0031 (which corrected the same perimeter for
-- market.attestation_poll; its decisions are carried forward here unchanged).
--
-- THE DEFECT. 0023 classified `register.provider_account` as T — tenant-authored, whole row,
-- INSERT and UPDATE — because the account IS the tenant's: its billing profile, its display
-- name, its granted scopes, its ingest switch, its revocation. One column on it is not.
-- `secret_name` is the POINTER into the secret store (`mock.secret` here, a real vault later
-- — 1201_mock_state.sql), and that store is keyed `te/<tenant slug>/<adapter>` for every
-- tenant at once. As app_tenant, on the live database:
--   UPDATE register.provider_account
--      SET secret_name = 'te/<another organisation>/openai_admin_api'
--    WHERE id = <own account>;
-- and the nightly ingest — lib/jobs/register.ts#refreshAccount, which reads `secret_name` and
-- hands it straight to the connector — would pull another organisation's usage into this
-- one's register. The same write is also how a tenant would detach its account from the
-- credential the desk revoked. Invariant 1 says the credential is never the customer's to
-- hold; the pointer to it is the same claim one level up.
--
-- THE DECISION. `register.provider_account` moves from T to M. app_tenant keeps INSERT and
-- UPDATE on every column its own paths write (the lists are in the function below; `id` and
-- `created_at` come from their defaults and no path supplies them, so they are not granted
-- either) and holds neither INSERT nor UPDATE on `secret_name`. app_staff gets a column-level
-- UPDATE on that one column and the policy to use it — it gains no INSERT, and no other
-- access changes. `lib/actions/register/sources.ts`, the one flow that ever holds a
-- credential, now writes the account as the tenant and attaches the pointer immediately
-- after in its own app_staff transaction. That split is also what makes the two flows
-- compose: `/onboarding/providers` records an account with no pointer at all (step 3 collects
-- an identifier and refuses a credential), and a later connect attaches one to the same row.
--
-- HOW, AND WHY TWICE. 0023's decisions live in `ops.apply_tenant_write_perimeter()`, which
-- the `tenant_write_perimeter` trigger on `ops.schema_migration` re-runs after every later
-- migration; a plain REVOKE here would be undone by the next migration. So the decision is
-- changed INSIDE that function — the function is replaced whole, carrying 0031's version
-- forward with one row of its decision table changed and nothing else. 0023's header remains
-- the authority for the other sixty relations, and 0031's for market.attestation_poll.
--   Because that function has now been replaced twice by different packages in one wave, this
-- file also installs a second, one-column guard: `ops.revoke_tenant_secret_pointer()`, run by
-- its own AFTER INSERT trigger on `ops.schema_migration` (triggers fire in name order, so
-- `tenant_write_perimeter` first and `tenant_write_perimeter_z_secret` after it). It is a
-- no-op whenever the perimeter is already correct, and it re-asserts this one column if some
-- later migration replaces the perimeter function with a version that forgets it. A pointer
-- into a shared secret store is worth the belt and the braces.
CREATE OR REPLACE FUNCTION ops.apply_tenant_write_perimeter()
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  tenant constant oid := 'app_tenant'::regrole;
  own    constant text := 'tenant_id = core.current_tenant()';
  d      record;
  p      record;
  rel    regclass;
  ins    text[];
  upd    text[];
  want   text[];
  have   text[];
BEGIN
  -- ── 1 · no app_tenant policy is FOR ALL ──────────────────────────────────────────────
  -- The read half of each is kept exactly (same name, same USING); the write halves are
  -- decided per relation below.
  FOR p IN
    SELECT pol.polrelid::regclass AS rel, pol.polname, pg_get_expr(pol.polqual, pol.polrelid) AS qual
      FROM pg_policy pol
     WHERE pol.polcmd = '*' AND pol.polpermissive AND pol.polroles = ARRAY[tenant]
  LOOP
    EXECUTE format('DROP POLICY %I ON %s', p.polname, p.rel);
    EXECUTE format('CREATE POLICY %I ON %s FOR SELECT TO app_tenant USING (%s)', p.polname, p.rel, coalesce(p.qual, 'false'));
  END LOOP;

  -- ── 2 · the decisions ────────────────────────────────────────────────────────────────
  -- ins / upd: NULL = no privilege · '{*}' = the whole row · a column list = those columns.
  -- ins_check / upd_using / upd_check are the policy expressions; ipol / upol their names.
  FOR d IN
    SELECT * FROM (VALUES
      -- core
      ('core.acknowledgement', 'S', NULL::text[], NULL::text, NULL::text[], NULL::text, NULL::text, 'tenant_i', 'tenant_u', NULL::text[]),
      ('core.document', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('core.staff_tag', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('core.subscription', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('core.trading_prohibition_record', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- compliance
      ('compliance.appeal', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.distress_attestation', 'T', '{*}',
        own || ' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = distress_attestation.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.kyb_check', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.kyb_ubo', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.provenance_declaration', 'M',
        '{tenant_id,listing_id,signed_by,signed_at,acquisition_date,channel,counterparty,promotional_any,granted_any,third_party_acquired,from_credit_broker,no_dispute,agreement_permits_delivery,not_encumbered,document_id,retain_until}',
        own || ' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = provenance_declaration.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.sanction_event', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.sanctions_screen', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.screen_review', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.trusted_payout_account', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- desk
      ('desk.azure_exchange_budget', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('desk.deal', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('desk.fee_invoice', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('desk.lead', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('desk.recovery_event', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- market
      -- 0031: S, not P. The attestation is the PROVIDER's statement about the commitment
      -- (08 §2.5, 19 §2); a seller that can author it can author the answer its own listing
      -- guard reads. 0020's party_i is dropped with the grant.
      ('market.attestation_poll', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.buyer_nda_acceptance', 'M', '{tenant_id,version,accepted_by,ip}',
        own || ' AND accepted_by = core.current_user()',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('market.buyer_payment_method', 'M', '{tenant_id,processor_ref,brand,last4,active}', own,
        '{active}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('market.carve_out_proposal', 'M',
        '{provider,instrument,class,cap_per_quarter,cap_currency,evidence_pack_as_consent_record,proposed_by_tenant_id,proposed_by_user_id,proposed_at,proposal_document_id,note}',
        'proposed_by_tenant_id = core.current_tenant() AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = ''provider'')',
        '{signed_at,signed_document_id,signed_by_user_id,note}',
        'proposed_by_tenant_id = core.current_tenant() AND signed_at IS NULL AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = ''provider'')',
        'proposed_by_tenant_id = core.current_tenant() AND applied_at IS NULL AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = ''provider'')',
        'provider_i', 'provider_u', NULL),
      ('market.consent_instrument', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', '{provider_i}'),
      ('market.consent_request', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', '{provider_w}'),
      ('market.evidence_pack', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.execution_confirmation', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', '{provider_i}'),
      ('market.fee_assessment', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.future_delivery_request_log', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('market.listing', 'M',
        '{tenant_id,commitment_id,instrument_rule_id,units,units_available,unit,min_lot,divisible,price_mode_at_listing,constraints,economic_structure,committed_rate,committed_rate_currency,remaining_term_days,expires_on,consent_status,seller_kyb_tier,settlement_currency,jurisdiction_pair,book,created_by}',
        own || ' AND state = ''intake'' AND seller_kyb_tier = (SELECT t.kyb_tier FROM core.tenant t WHERE t.id = core.current_tenant())',
        '{state,exit_reason,transfer_by}', own, own,
        'tenant_i', 'tenant_u', NULL),
      ('market.listing_state_event', 'P', '{*}',
        'EXISTS (SELECT 1 FROM market.listing l WHERE l.id = listing_state_event.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.match', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.quote', 'M', '{tenant_id,rfq_id,listing_id,price_per_unit,currency,units,submitted_at}',
        own || ' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = quote.listing_id AND l.tenant_id = core.current_tenant())',
        '{listing_id,price_per_unit,currency,units,submitted_at}',
        own || ' AND state = ''sealed''',
        own || ' AND state = ''sealed'' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = quote.listing_id AND l.tenant_id = core.current_tenant())',
        'tenant_i', 'tenant_u', NULL),
      ('market.rfq', 'M', '{tenant_id,instrument_rule_id,units,unit,region,data_class,transfer_by,deadline_at,state}',
        own || ' AND state = ''open''',
        '{state,closed_at}', own || ' AND state = ''open''', own || ' AND state = ''cancelled''',
        'tenant_i', 'tenant_u', NULL),
      ('market.seller_probe_receipt', 'M', '{tenant_id,listing_id,document_id,observed_at,headroom}',
        own || ' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = seller_probe_receipt.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('market.settlement', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.slice', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      -- ops
      ('ops.audit_chain_head', 'P', '{*}', 'chain_key = core.current_tenant()',
        '{*}', 'chain_key = core.current_tenant()', 'chain_key = core.current_tenant()', 'chain_i', 'chain_u', NULL),
      ('ops.audit_event', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('ops.idempotency_key', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('ops.outbox_message', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- register
      ('register.alert', 'M', '{*}', own, '{acknowledged_at}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.alert_delivery', 'P', '{*}',
        'EXISTS (SELECT 1 FROM register.alert al WHERE al.id = alert_delivery.alert_id AND al.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.attribution_rule', 'T', '{*}', own, '{match,workload_id,team,active}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.commitment', 'T', '{*}', own, '{*}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.commitment_revision', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.commitment_spread', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.commitment_step_change', 'T', '{*}', own, '{factor,note}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.connector_refusal', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.ingest_run', 'M', '{*}', own,
        '{finished_at,status,rows_in,rows_new,cost_delta,recon_delta_pct,validation_report}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.lease_assessment', 'M', '{*}', own, '{reviewed_by,reviewed_at}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.price_point', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- 0040: `secret_name` is the app's pointer into the secret store, never the tenant's
      -- (Invariant 1; 16 §10.1), so the class drops from T to M and the grants become the
      -- column lists below — the whole row minus that one column, minus `id` and
      -- `created_at`, which come from their defaults and which no path supplies. The
      -- pointer is written by app_staff (`staff_secret_u`, granted in 0040).
      ('register.provider_account', 'M',
        '{tenant_id,provider,external_account_id,display_name,adapter,granted_scopes,probe_result,ingest_enabled,earliest_available,last_success_at,last_error,credential_rotated_at,revoked_at}',
        own,
        '{display_name,adapter,granted_scopes,probe_result,ingest_enabled,earliest_available,last_success_at,last_error,credential_rotated_at,revoked_at}',
        own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.report_access', 'P', '{*}',
        'EXISTS (SELECT 1 FROM register.report_run r WHERE r.id = report_access.report_run_id AND r.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.report_run', 'M', '{*}', own, '{revoked_at}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.stranding_forecast', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.usage_line', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.weekly_digest', 'M', '{*}', own, '{body,sent_at}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.workload', 'T', '{*}', own, '{display_name,team}', own, own, 'tenant_i', 'tenant_u', NULL)
    ) AS v(rel, class, ins, ins_check, upd, upd_using, upd_check, ipol, upol, drop_pols)
  LOOP
    rel := to_regclass(d.rel);
    CONTINUE WHEN rel IS NULL;

    -- Columns that exist now (a later migration may add one; the trigger re-runs then).
    ins := CASE WHEN d.ins IS NULL OR d.ins = '{*}' THEN d.ins
                ELSE ARRAY(SELECT a.attname::text FROM pg_attribute a
                            WHERE a.attrelid = rel AND a.attnum > 0 AND NOT a.attisdropped AND a.attname = ANY (d.ins)
                            ORDER BY a.attname) END;
    upd := CASE WHEN d.upd IS NULL OR d.upd = '{*}' THEN d.upd
                ELSE ARRAY(SELECT a.attname::text FROM pg_attribute a
                            WHERE a.attrelid = rel AND a.attnum > 0 AND NOT a.attisdropped AND a.attname = ANY (d.upd)
                            ORDER BY a.attname) END;

    -- Privileges: rewrite only when the held set differs from the decision.
    want := ARRAY(
      SELECT x FROM (
        SELECT 'table:INSERT' AS x WHERE ins = '{*}'
        UNION ALL SELECT 'table:UPDATE' WHERE upd = '{*}'
        UNION ALL SELECT 'col:' || c || ':INSERT' FROM unnest(CASE WHEN ins = '{*}' THEN NULL ELSE ins END) c
        UNION ALL SELECT 'col:' || c || ':UPDATE' FROM unnest(CASE WHEN upd = '{*}' THEN NULL ELSE upd END) c
      ) s ORDER BY x);
    have := ARRAY(
      SELECT x FROM (
        SELECT 'table:' || e.privilege_type AS x
          FROM pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) e
         WHERE c.oid = rel AND e.grantee = tenant
           AND e.privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')
        UNION ALL
        SELECT 'col:' || a.attname || ':' || e.privilege_type
          FROM pg_attribute a, aclexplode(a.attacl) e
         WHERE a.attrelid = rel AND a.attacl IS NOT NULL AND a.attnum > 0 AND NOT a.attisdropped
           AND e.grantee = tenant AND e.privilege_type IN ('INSERT', 'UPDATE', 'REFERENCES')
      ) s ORDER BY x);

    IF want IS DISTINCT FROM have THEN
      -- A table-level REVOKE also revokes the column privileges of the same kind.
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON %s FROM app_tenant', rel);
      IF ins = '{*}' THEN
        EXECUTE format('GRANT INSERT ON %s TO app_tenant', rel);
      ELSIF cardinality(ins) > 0 THEN
        EXECUTE format('GRANT INSERT (%s) ON %s TO app_tenant',
                       (SELECT string_agg(quote_ident(c), ', ') FROM unnest(ins) c), rel);
      END IF;
      IF upd = '{*}' THEN
        EXECUTE format('GRANT UPDATE ON %s TO app_tenant', rel);
      ELSIF cardinality(upd) > 0 THEN
        EXECUTE format('GRANT UPDATE (%s) ON %s TO app_tenant',
                       (SELECT string_agg(quote_ident(c), ', ') FROM unnest(upd) c), rel);
      END IF;
    END IF;

    -- Policies: one per write command, created when missing; a policy of the same name on
    -- another command, or a write policy the decision does not admit, is dropped.
    IF d.ins IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = rel AND polname = d.ipol AND polcmd = 'a') THEN
        EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.ipol, rel);
        EXECUTE format('CREATE POLICY %I ON %s FOR INSERT TO app_tenant WITH CHECK (%s)', d.ipol, rel, d.ins_check);
      END IF;
    ELSE
      EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.ipol, rel);
    END IF;

    IF d.upd IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = rel AND polname = d.upol AND polcmd = 'w') THEN
        EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.upol, rel);
        EXECUTE format('CREATE POLICY %I ON %s FOR UPDATE TO app_tenant USING (%s) WITH CHECK (%s)', d.upol, rel, d.upd_using, d.upd_check);
      END IF;
    ELSE
      EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.upol, rel);
    END IF;

    IF d.drop_pols IS NOT NULL THEN
      FOR p IN SELECT unnest(d.drop_pols) AS polname LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %s', p.polname, rel);
      END LOOP;
    END IF;
  END LOOP;
END
$fn$;
COMMENT ON FUNCTION ops.apply_tenant_write_perimeter() IS
  '0023, corrected by 0031 and narrowed by 0040: the tenant write perimeter — per-relation INSERT/UPDATE privileges and policies for app_tenant, no FOR ALL tenant policy. market.attestation_poll is the broker''s (08 §2.5, 19 §2); register.provider_account.secret_name is the app''s (Invariant 1, 16 §10.1). Idempotent; re-run after every migration by the ops.schema_migration trigger so later migrations cannot widen it.';

REVOKE ALL ON FUNCTION ops.apply_tenant_write_perimeter() FROM PUBLIC;

-- ── the one-column guard ─────────────────────────────────────────────────────────────────
-- A no-op unless app_tenant has come to hold INSERT or UPDATE on `secret_name` — through a
-- table-level grant, or a column grant of its own. It restores exactly the decision above.
CREATE OR REPLACE FUNCTION ops.revoke_tenant_secret_pointer()
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  rel  regclass := to_regclass('register.provider_account');
  ins  constant text := 'tenant_id, provider, external_account_id, display_name, adapter, granted_scopes, probe_result, ingest_enabled, earliest_available, last_success_at, last_error, credential_rotated_at, revoked_at';
  upd  constant text := 'display_name, adapter, granted_scopes, probe_result, ingest_enabled, earliest_available, last_success_at, last_error, credential_rotated_at, revoked_at';
BEGIN
  IF rel IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) e
     WHERE c.oid = rel AND e.grantee = 'app_tenant'::regrole AND e.privilege_type IN ('INSERT', 'UPDATE')
    UNION ALL
    SELECT 1 FROM pg_attribute a, aclexplode(a.attacl) e
     WHERE a.attrelid = rel AND a.attname = 'secret_name' AND a.attacl IS NOT NULL
       AND e.grantee = 'app_tenant'::regrole AND e.privilege_type IN ('INSERT', 'UPDATE')
  ) THEN
    RETURN;
  END IF;
  EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON %s FROM app_tenant', rel);
  EXECUTE format('GRANT INSERT (%s) ON %s TO app_tenant', ins, rel);
  EXECUTE format('GRANT UPDATE (%s) ON %s TO app_tenant', upd, rel);
END
$fn$;

REVOKE ALL ON FUNCTION ops.revoke_tenant_secret_pointer() FROM PUBLIC;

CREATE OR REPLACE FUNCTION ops.reassert_tenant_secret_pointer()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  PERFORM ops.revoke_tenant_secret_pointer();
  RETURN NULL;
END
$fn$;

REVOKE ALL ON FUNCTION ops.reassert_tenant_secret_pointer() FROM PUBLIC;

DROP TRIGGER IF EXISTS tenant_write_perimeter_z_secret ON ops.schema_migration;
CREATE TRIGGER tenant_write_perimeter_z_secret
  AFTER INSERT ON ops.schema_migration
  FOR EACH STATEMENT EXECUTE FUNCTION ops.reassert_tenant_secret_pointer();

-- ── the one path that writes the pointer ─────────────────────────────────────────────────
-- The connect flow holds the credential, puts it in the store under `te/<slug>/<adapter>` and
-- then records the NAME. That write is the platform's: one column, for app_staff, with the
-- policy that admits it. app_staff already holds SELECT on the table (0012) and the `staff_r`
-- policy; it gains no INSERT and no other column.
GRANT UPDATE (secret_name) ON register.provider_account TO app_staff;

DROP POLICY IF EXISTS staff_secret_u ON register.provider_account;
CREATE POLICY staff_secret_u ON register.provider_account FOR UPDATE TO app_staff
  USING (true) WITH CHECK (true);

SELECT ops.apply_tenant_write_perimeter();
SELECT ops.revoke_tenant_secret_pointer();
