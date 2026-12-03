-- 0605 · the two "may this party trade?" predicates answer with the owner's rights. Owner LP-6
-- (E-transfers' 06xx range; the functions are 0007's and 0604's). 25 Sep 2026. Founder answer 5
-- ("they should see less of each other's data"); DECISIONS-SPEC A-LP4, least-privilege.md §4.4;
-- ADR-0012 (staff least privilege) §6.
--
-- WHY. 0907 takes the case tables and columns away from app_staff: `sanctions_screen.result`
-- and `.disposition` among them. `market.party_trading_blocked` reads exactly those, and both
-- predicates run inside a desk, buyer, seller or market-board session (createMatch, the
-- slice-capacity and payout triggers, createRfq, submitQuote, fundOnConsent, g_listed). As
-- invoker functions they would stop being able to read what they guard. A revoked column fails
-- loud (42501) — but the day someone narrows these tables with a row policy instead, `EXISTS`
-- over an invisible row is `false` and the guard fails OPEN. So the guards stop depending on
-- their caller: SECURITY DEFINER, owned by app_migrator (NOBYPASSRLS; it reads through the
-- `migrator_all` policies of 0013), search_path pinned so no caller can shadow a name.
--
-- WHAT DOES NOT CHANGE. Not one byte of either body. They answer yes or no — to anyone who may
-- call them — and the reason (which step, which hit, which halt) to nobody. EXECUTE is taken
-- from PUBLIC and given to the two runtime roles whose sessions run the guards: app_tenant (a
-- seller's g_listed, a buyer's slice) and app_staff (the desk, the market boards, the jobs;
-- app_compliance through its membership). The migrator owns them. 0907 depends on this file
-- and runs after it; tests/db/definer-catalog.test.ts keeps a later CREATE OR REPLACE from
-- silently dropping SECURITY DEFINER (which would re-open the hazard above).
--
-- Idempotent (ALTER FUNCTION, REVOKE/GRANT, COMMENT). No 0014 object is touched, so no
-- `reapply-after` line. No table or column: no Drizzle mirror.

ALTER FUNCTION market.party_trading_blocked(uuid) SECURITY DEFINER;
ALTER FUNCTION market.party_trading_blocked(uuid) SET search_path = pg_catalog, pg_temp;
REVOKE EXECUTE ON FUNCTION market.party_trading_blocked(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.party_trading_blocked(uuid) TO app_tenant, app_staff;

ALTER FUNCTION market.seller_is_suspended(uuid) SECURITY DEFINER;
ALTER FUNCTION market.seller_is_suspended(uuid) SET search_path = pg_catalog, pg_temp;
REVOKE EXECUTE ON FUNCTION market.seller_is_suspended(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.seller_is_suspended(uuid) TO app_tenant, app_staff;

COMMENT ON FUNCTION market.party_trading_blocked(uuid) IS
  '0604 (SEC-001, SEC-008): true when the organisation may not trade — admin-suspended, on an unlifted suspended/delisted sanction step, holding an undisposed sanctions hit, or named by an unrestored seller halt. 0605 (LP-6): SECURITY DEFINER, so it answers the same whoever calls it after 0907 narrows the case tables; it answers yes or no, never why.';
COMMENT ON FUNCTION market.seller_is_suspended(uuid) IS
  '0604: true on an unlifted suspended/delisted sanction step or an admin suspension (g_listed, lifecycle guards). 0605 (LP-6): SECURITY DEFINER, pinned search_path; yes or no, never why.';
