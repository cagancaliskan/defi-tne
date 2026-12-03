-- 0603 · transfers — the buyer NDA has ONE representation (wave-3 decision, owner P5-E).
-- Corpus: 20 §2 ("provider_billing_to_buyer … visible to qualified buyers under NDA");
-- ADR-04 (the NDA is a `g_matched` input when the buyer pays the provider's billing);
-- ADR-15 (versioned acceptances).
--
-- Three shapes of the same fact existed after wave 2:
--   market.listing.buyer_nda_accepted_at (0007)       a per-LISTING timestamp on the seller's row
--   market.buyer_nda_acceptance (0501)                a per-BUYER, versioned acceptance
--   core.document kind = 'buyer_nda' (read by 0-wave transfers code)   never written by anyone
--
-- The NDA is a qualification of the BUYER, not of a listing (20 §2 "qualified buyers"), and
-- it must be versioned (ADR-15: a changed NDA text is re-accepted). So the single source is
-- `market.buyer_nda_acceptance` at the current version (`NDA_VERSION`,
-- lib/actions/market-buyer/constants.ts): written only by `/market/nda`; read by
-- `createMatch`'s eligibility guard and by `/market/browse`'s rate gate. An Esign'd NDA
-- document, when there is one, is `buyer_nda_acceptance.document_id`.
--
-- The 0007 column stays (dropping a P1 column breaks the schema mirror and other packages'
-- selects) but is documented dead here: nothing may write or read it.
COMMENT ON COLUMN market.listing.buyer_nda_accepted_at IS
  'DEPRECATED (0603): never written or read. The buyer NDA lives in market.buyer_nda_acceptance (tenant, version).';
COMMENT ON TABLE market.buyer_nda_acceptance IS
  'The single source of a buyer''s NDA acceptance (20 §2; ADR-04; ADR-15). Current version = NDA_VERSION. Written by /market/nda only; read by createMatch and /market/browse.';
