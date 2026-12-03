-- 0804 · the provider reads the buyer's own account reference for the delivery it records. Owner
-- G-provider (provider range 08xx), Round 4 · Part 2, lane L-PROVIDER, 12 Oct 2026. Debt register
-- #88 (walk loop 2, 10 Oct 2026). Corpus: 19 §2 op. 1 (the buyer names its own provider account
-- for the instrument it buys) · ADR-10 · Invariant 14.
--
-- THE DEFECT. "Record delivery" on the provider request sheet asks the engineer for the
-- reference the provider's own system holds for the BUYER's account — where the capacity is
-- provisioned and the billing re-attributed. The buyer named that account when it connected it:
-- `register.provider_account.external_account_id`, a row of the buyer's tenant, which `tenant_rw`
-- never opens to a provider — and must not: the buyer's other accounts, its secret pointer, its
-- scopes and its ingest state are the buyer's. So the field started empty and the engineer typed
-- what the platform already knew (components/provider/execution-forms.tsx has taken the default
-- since walk loop 2; nothing could pass it).
--
-- THE FIX widens nothing on the base table. One more security-barrier view beside 0016's two,
-- owned by app_migrator (whose `migrator_all` policy, 0013, lets the view see the rows),
-- filtered to the session's own provider tenant through the consent authority register exactly
-- as 0016 filters, SELECT-only to app_tenant. It answers ONE value per slice, and only while
-- that slice is the provider's to deliver:
--
--   market.v_provider_delivery_ref   slice_id · buyer_provider_tenant_ref
--
--   · the slice has a consent request addressed to one of THIS provider tenant's authorities,
--     and that request is consented;
--   · the slice itself is `consented` — delivery open, not yet recorded. Before consent the
--     provider has no reason to know the buyer's account; once the delivery is recorded the
--     reference lives on its own row (`market.execution_confirmation.buyer_provider_tenant_ref`,
--     which the provider already reads), so the view goes quiet again;
--   · the account is the buyer's LIVE account (`revoked_at IS NULL`) WITH THIS PROVIDER
--     (`provider_account.provider = consent_authority.provider`) — never an account the buyer
--     holds with anybody else;
--   · exactly one such account. A buyer with two live accounts at the same provider has not
--     said which one this transfer is for, so the view returns no row and the field starts
--     empty, as before: a guessed reference would provision capacity into the wrong account.
--
-- Nothing else leaves: no account id, display name, adapter, scopes, secret pointer, ingest
-- state, buyer tenant id or listing column (tests/db/provider-delivery-ref.test.ts). The value
-- is a default the engineer can still change; `recordExecution` (lib/actions/transfers/core/
-- execution.ts) stores whatever is submitted, unchanged.
--
-- FRESH vs LIVE. On a fresh database this runs after 0803 and before 0900; on the project
-- database after 1203 (and after Part 2's 0052, 0109–0113, 0305, 0609, 1007–1010). It reads only
-- 0004 (core.tenant), 0005 (register.provider_account), 0007 (market.consent_request,
-- consent_authority, slice) and 0013's `migrator_all` policies, none of which a later file drops
-- or renames; it creates one new view and touches no existing object. No 0014 object is
-- touched, so no `reapply-after` line. Idempotent: CREATE OR REPLACE VIEW, REVOKE then GRANT.
--
-- Two lists outside this file name the view (append-only, J28): tests/db/tenant-read-perimeter
-- .test.ts TENANT_VIEW and VIEW_KEY.

CREATE OR REPLACE VIEW market.v_provider_delivery_ref
WITH (security_barrier = true) AS
  SELECT s.id                                        AS slice_id,
         min(pa.external_account_id)                 AS buyer_provider_tenant_ref
    FROM market.consent_request cr
    JOIN market.consent_authority a ON a.id = cr.authority_id
    JOIN core.tenant pt ON pt.id = a.provider_tenant_id AND pt.org_type = 'provider'
    JOIN market.slice s ON s.id = cr.slice_id
    JOIN register.provider_account pa
      ON pa.tenant_id = s.buyer_tenant_id
     AND pa.provider = a.provider
     AND pa.revoked_at IS NULL
   WHERE a.provider_tenant_id = core.current_tenant()
     AND cr.state = 'consented'
     AND s.state = 'consented'
   GROUP BY s.id
  HAVING count(DISTINCT pa.id) = 1;

COMMENT ON VIEW market.v_provider_delivery_ref IS
  '0804 (#88): one row per slice this provider tenant is delivering (its authority''s request consented, the slice consented): the buyer''s one live account reference with that provider, the default of "Record delivery". No row when the buyer holds none or more than one. Security barrier, owner-run, filtered on core.current_tenant(); SELECT to app_tenant only.';

-- SELECT only, to the provider's own role. A grouped view is not updatable anyway; the REVOKE
-- says it out loud and survives anyone's later `GRANT … ON ALL TABLES IN SCHEMA market`.
REVOKE ALL ON market.v_provider_delivery_ref FROM PUBLIC;
REVOKE ALL ON market.v_provider_delivery_ref FROM app_tenant, app_staff, app_index, app_regulator;
GRANT SELECT ON market.v_provider_delivery_ref TO app_tenant;
