-- 0917 · compliance.trusted_payout_account learns which processor verified it. Owner H-compliance (Round 4 · Part 3 ·
-- Stage A, lane L3b; the 09xx range; P3-CONTRACTS "0916 and 0917 unchanged (… L3b payout account processor)").
-- Plan "PART 3", "Payments": "The payout-account webhook writes `trusted_payout_account` from the processor-verified
-- account; any change opens four-eyes + re-KYB + the 24 h hold." ADR-0017 §3 decision 5; CONNECT LIST rows 17 and 18.
-- Needs 0009 (the table), 0902/0903/0905 (the four-eyes binding, the first-only insert, the change trigger), 0610
-- (market.processor_party, which carries the payouts switch the release reads).
--
-- WHY. Until Part 3 a payout destination was a reference the owner TYPED. From here the payee names its bank account
-- on the processor's own page (`/go/payout-account` → Stripe Express Account Links; iyzico's sub-merchant from an IBAN)
-- and the app writes the destination from what the PROCESSOR reports it verified (`payments.payeeStatus` →
-- `externalAccount`), never from a form (lib/payments/payee.ts):
--
--   processor       stripe | iyzico | mock — the processor that reported this destination. NULL on a destination typed
--                   before Part 3 (the onboarding form, the seeds); the mock processor adopts such a row at money time
--                   (0610, lane L3a) and a real processor never pays it.
--   payouts_enabled the processor's own payouts switch for the account this destination belongs to, as last reported
--                   (NULL: not processor-verified). The switch the release's `payee_payouts_disabled` blocker reads stays
--                   `market.processor_party.payouts_enabled` (0610); this copy is what Settings and compliance read
--                   beside the destination.
--   last4           the last four digits of the bank account as the processor reports them — what a person reads
--                   ("ending 6789"), since `processor_external_account_ref` is now the processor's id (ba_…), not
--                   something a person typed. Never more than four digits (rule 14, 08 §6: the number is not kept).
--
-- WHAT DOES NOT CHANGE. The destination rules of 0905 hold for the processor's account exactly as for a typed one: the
-- FIRST destination is inserted without a second person and starts the 24-hour hold (`first_settlement_hold_until`);
-- ANY later difference — a new account id, holder or country at the processor — is NOT written onto the row: it is
-- filed as the `payout_destination_change` four-eyes request (0902's payload), and only the compliance apply moves the
-- row, which re-opens KYB (`payout_destination_change` event trigger) and restarts the 24-hour hold (0905). Until then
-- the processor's account and the trusted destination differ, and lib/payments/payee.ts keeps the tenant's payouts
-- switched off on `market.processor_party` so no release reaches an account nobody approved. The three columns below
-- are none of the four the change trigger judges (reference, holder, jurisdiction, active), so the platform updates
-- them freely.
--
-- FRESH vs LIVE. Idempotent (ADD COLUMN IF NOT EXISTS, constraints added only when absent). Existing destinations keep
-- the three columns NULL. No grant, policy, trigger, definer, enum or job kind changes.

ALTER TABLE compliance.trusted_payout_account
  ADD COLUMN IF NOT EXISTS processor       text,
  ADD COLUMN IF NOT EXISTS payouts_enabled boolean,
  ADD COLUMN IF NOT EXISTS last4           char(4);

DO $$ BEGIN
  ALTER TABLE compliance.trusted_payout_account ADD CONSTRAINT trusted_payout_account_processor
    CHECK (processor IS NULL OR processor IN ('stripe', 'iyzico', 'mock'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE compliance.trusted_payout_account ADD CONSTRAINT trusted_payout_account_last4
    CHECK (last4 IS NULL OR last4 ~ '^[0-9]{4}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- The processor's switch is known only for a destination a processor reported.
DO $$ BEGIN
  ALTER TABLE compliance.trusted_payout_account ADD CONSTRAINT trusted_payout_account_switch_needs_processor
    CHECK (payouts_enabled IS NULL OR processor IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN compliance.trusted_payout_account.processor IS
  '0917: the processor that reported this destination (stripe|iyzico|mock); NULL on a destination typed before Part 3.';
COMMENT ON COLUMN compliance.trusted_payout_account.payouts_enabled IS
  '0917: the processor''s payouts switch for the account, as last reported (lib/payments/payee.ts); the release reads market.processor_party.payouts_enabled.';
COMMENT ON COLUMN compliance.trusted_payout_account.last4 IS
  '0917: the last four digits of the bank account as the processor reports them; never more (rule 14, 08 §6).';
