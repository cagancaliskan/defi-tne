-- 1207 · mock.provider_billing_obs leaves the mock schema (Round 4 · Part 3 · Stage A, the SEAMS lane, item 14; lane L10's
-- hand-over; P4a's 12xx mock range, the next free number after 1206; ADR-0017 §3 decision 15).
--
-- WHY. 1201 made `mock.provider_billing_obs` the third reconciliation leg's "provider billing": `recordExecution` wrote
-- the settlement's own transfer amount into it and the recon job compared the ledger with that copy — a tautology.
-- Lane L10 replaced the leg with the provider's own statement (`market.provider_billing_observation`, 0612, written by
-- lib/actions/transfers/core/execution.ts and judged by lib/recon/obligation.ts) and retired the writer
-- (adapters/mock/provider-billing.ts is gone). Nothing reads or writes the table any more, so it is dropped in every
-- tier, with its Drizzle mirror (lib/db/schema/mock.ts `mockProviderBillingObs`).
--
-- Then the production guard as in 1201/1206: a production run leaves no mock schema at all. Idempotent (IF EXISTS); a
-- database where 1201's production drop already removed the schema runs clean. mock.* is exempt from the
-- expand/contract rule (scripts/migration-lint.ts).

DROP TABLE IF EXISTS mock.provider_billing_obs;

DO $$
BEGIN
  IF coalesce(current_setting('app.env', true), '') = 'production' THEN
    DROP SCHEMA IF EXISTS mock CASCADE;
    RAISE NOTICE 'mock schema dropped: app.env = production (1207_mock_drop_provider_billing_obs.sql)';
  END IF;
END
$$;
