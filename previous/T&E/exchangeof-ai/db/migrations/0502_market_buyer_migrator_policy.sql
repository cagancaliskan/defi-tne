-- 0502 · market (buyer NDA) — Owner P5-D (market-buyer). Fixes a gap in 0501: 0013_rls.sql's
-- generic `migrator_all` loop (grants `app_migrator` — the seed / nightly-refresh role, which
-- is NOT BYPASSRLS — an explicit permissive policy on every RLS table) ran before
-- `market.buyer_nda_acceptance` existed, so the table never got one. With
-- FORCE ROW LEVEL SECURITY set (0501), even the owning role is subject to RLS, so
-- `db/seed/market-buyer.ts`'s insert failed: "new row violates row-level security policy
-- for table buyer_nda_acceptance". Same fix as 0013's own `core.tenant` carve-out
-- (0013_rls.sql:193-194) for the identical reason (a table created after the loop ran).
DROP POLICY IF EXISTS migrator_all ON market.buyer_nda_acceptance;
CREATE POLICY migrator_all ON market.buyer_nda_acceptance TO app_migrator USING (true) WITH CHECK (true);
