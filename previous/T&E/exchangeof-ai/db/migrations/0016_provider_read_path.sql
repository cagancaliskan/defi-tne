-- 0016 · the provider read path. Owner P1 (wave-3 fixer S). Review finding P5-G#1 (blocker).
-- Corpus: 19 §3 A, §5 (the consent authority register) · 20 §3 · plan Invariant 14 · ADR-10.
--
-- The defect. A provider org maps to app_tenant (ADR-10), and 0013 gave it `provider_r`
-- on consent_request / consent_instrument / execution_confirmation / slice — but not on
-- market.listing (tenant_rw only: the SELLER) nor on core.tenant (tenant_rw: itself). Every
-- provider page joins both, so RLS dropped every row and the inbox was empty for every
-- authority. The walkthrough dead-ended at "provider consents, funds collected".
--
-- The fix is NOT a provider_r policy on market.listing: a policy opens whole rows, and a
-- listing row carries the seller's book (committed rate, ask, corridor, screen basis, exit
-- cost, commitment id). A provider is owed what is addressed to it and nothing else
-- (0013's own words). So: two security-barrier views, owned by app_migrator (whose
-- `migrator_all` policy lets the view see the rows), each filtered to the session's own
-- provider tenant through the consent authority register, each exposing only the columns
-- the provider portal renders, SELECT-only to app_tenant.
--
--   market.v_provider_consent_request   one row per consent request addressed to one of
--                                        this provider tenant's authorities
--   market.v_provider_slice             one row per slice any such request points at
--
-- `core.current_tenant()` is evaluated in the caller's session (it reads the GUC), so the
-- filter is the session's tenant even though the view runs with its owner's privileges.
-- No session, no tenant, no rows — the same fail-closed rule as every policy in 0013.
-- A customer tenant is never a `consent_authority.provider_tenant_id`, so it sees nothing;
-- the `org_type = 'provider'` test makes that explicit rather than incidental.

CREATE OR REPLACE VIEW market.v_provider_consent_request
WITH (security_barrier = true) AS
  SELECT cr.id                                   AS consent_request_id,
         cr.slice_id,
         cr.listing_id,
         cr.authority_id,
         a.provider,
         a.provider_user_id                      AS authority_user_id,
         a.active                                AS authority_active,
         (a.verified_at IS NOT NULL)             AS authority_verified,
         r.instrument,
         r.region,
         r.data_class,
         l.unit,
         l.transfer_by,
         l.seller_kyb_tier,
         bt.kyb_tier                             AS buyer_kyb_tier,
         s.units,
         s.state                                 AS slice_state,
         s.funding_pending,
         s.funds_collected_at,
         s.consented_at,
         s.executed_at,
         cr.channel,
         cr.state,
         cr.sent_at,
         cr.responded_at,
         cr.days_to_consent,
         (cr.letter_document_id IS NOT NULL)          AS has_letter,
         (cr.slice_schedule_document_id IS NOT NULL)  AS has_schedule
    FROM market.consent_request cr
    JOIN market.consent_authority a ON a.id = cr.authority_id
    JOIN core.tenant pt ON pt.id = a.provider_tenant_id AND pt.org_type = 'provider'
    JOIN market.slice s ON s.id = cr.slice_id
    JOIN market.listing l ON l.id = cr.listing_id
    JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
    JOIN core.tenant bt ON bt.id = s.buyer_tenant_id
   WHERE a.provider_tenant_id = core.current_tenant();

CREATE OR REPLACE VIEW market.v_provider_slice
WITH (security_barrier = true) AS
  SELECT s.id                AS slice_id,
         s.listing_id,
         r.instrument,
         r.region,
         r.data_class,
         l.unit,
         l.seller_kyb_tier,
         bt.kyb_tier         AS buyer_kyb_tier,
         s.units,
         s.state,
         s.funding_pending,
         s.funds_collected_at,
         s.consented_at,
         s.executed_at,
         s.exited_at,
         s.exit_reason
    FROM market.slice s
    JOIN market.listing l ON l.id = s.listing_id
    JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
    JOIN core.tenant bt ON bt.id = s.buyer_tenant_id
   WHERE EXISTS (
     SELECT 1
       FROM market.consent_request cr
       JOIN market.consent_authority a ON a.id = cr.authority_id
       JOIN core.tenant pt ON pt.id = a.provider_tenant_id AND pt.org_type = 'provider'
      WHERE cr.slice_id = s.id AND a.provider_tenant_id = core.current_tenant()
   );

-- SELECT only. A join view is not auto-updatable anyway; the REVOKE says it out loud and
-- survives anyone's later `GRANT … ON ALL TABLES IN SCHEMA market`.
REVOKE ALL ON market.v_provider_consent_request, market.v_provider_slice FROM PUBLIC;
REVOKE ALL ON market.v_provider_consent_request, market.v_provider_slice FROM app_tenant, app_staff, app_index, app_regulator;
GRANT SELECT ON market.v_provider_consent_request, market.v_provider_slice TO app_tenant;
