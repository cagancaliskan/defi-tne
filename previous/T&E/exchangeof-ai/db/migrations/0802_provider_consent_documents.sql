-- 0802 · the provider reads the letter and the schedule it is asked to consent to. Owner P5-G
-- (provider), Wave 0 "Truth and safety", G4. Corpus: 19 §5 (the letter names both parties, the
-- slice and its term; consent is written and per transaction) · 20 §9 (the slice schedule is an
-- evidence item) · ADR-10 · Invariant 14. Plan docs/design/2026-09-24-radical-simplification-
-- plan.md §1 and §9 ("Provider consent. Render the letter and schedule.").
--
-- The defect. `sendConsentRequest` (lib/actions/transfers/core/consent.ts) records a hashed
-- letter and a hashed slice schedule on every request, but they are `core.document` rows under
-- the SELLER's tenant, which `tenant_rw` never opens to a provider — and must not: the seller's
-- other documents are the seller's. 0016 gave the provider two booleans (`has_letter`,
-- `has_schedule`) and nothing else, so `/provider/consents/[id]` asked an authority to consent
-- without showing what it was consenting to.
--
-- The fix widens the provider's one door (0016's security-barrier view) by exactly what the
-- page needs to open the two documents and prove they are the ones that were sent: each
-- document's storage key and its recorded sha256, plus the listing's constraints (model lock,
-- region, data class, workload restriction — what the buyer may do with the capacity, which
-- the provider is the one to enforce). The bytes are read from the blob store by key and
-- re-hashed in lib/queries/provider/consents.ts, which WHITELISTS the fields it returns: the
-- schedule's `price_per_unit`, `currency` and both tenant ids never reach the provider (Wave 0
-- decision D3, default no). No column of the seller's book is added here — no price, no rate,
-- no corridor, no commitment id, no tenant id (tests/db/provider-read-path.test.ts).
--
-- CREATE OR REPLACE VIEW may only append columns, so every 0016 column keeps its name, type and
-- position and the five new ones go at the end. Owner (app_migrator), `security_barrier` and
-- the filter to `core.current_tenant()` are unchanged; the SELECT-only grant is re-issued so
-- this file states the door's width on its own.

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
         (cr.slice_schedule_document_id IS NOT NULL)  AS has_schedule,
         -- 0802: the two documents' pointers and recorded hashes, and the listing's constraints.
         ld.storage_key                          AS letter_storage_key,
         ld.sha256                               AS letter_sha256,
         sd.storage_key                          AS schedule_storage_key,
         sd.sha256                               AS schedule_sha256,
         l.constraints                           AS listing_constraints
    FROM market.consent_request cr
    JOIN market.consent_authority a ON a.id = cr.authority_id
    JOIN core.tenant pt ON pt.id = a.provider_tenant_id AND pt.org_type = 'provider'
    JOIN market.slice s ON s.id = cr.slice_id
    JOIN market.listing l ON l.id = cr.listing_id
    JOIN market.instrument_rule r ON r.id = l.instrument_rule_id
    JOIN core.tenant bt ON bt.id = s.buyer_tenant_id
    LEFT JOIN core.document ld ON ld.id = cr.letter_document_id
    LEFT JOIN core.document sd ON sd.id = cr.slice_schedule_document_id
   WHERE a.provider_tenant_id = core.current_tenant();

-- SELECT only, as 0016 left it: re-stated so the door's width is readable here.
REVOKE ALL ON market.v_provider_consent_request FROM PUBLIC;
REVOKE ALL ON market.v_provider_consent_request FROM app_tenant, app_staff, app_index, app_regulator;
GRANT SELECT ON market.v_provider_consent_request TO app_tenant;
