-- 0703 · index area — the administrator reads its own people's trading-prohibition records.
-- Owner F-index (range 07xx).
--
-- Corpus: 04 §8.4 ("employee trading prohibition and index lock-downs") · 04 §8.4.1 (4) (a
-- written prohibition, signed on joining, reaffirmed annually, binding on both entities) ·
-- 05 §5 ("enforced in the identity provider, not on paper") · ADR-09 GOV4.
--
-- /index/coi lists the prohibition records with their reaffirmation dates. The table is
-- FORCE ROW LEVEL SECURITY (0013) with tenant, staff and regulator policies and none for
-- app_index — and no grant. The administrator may see exactly the records of seats in a
-- benchmark_admin organisation; the operating company's records stay on the operating side.
GRANT SELECT ON core.trading_prohibition_record TO app_index;

DROP POLICY IF EXISTS index_r ON core.trading_prohibition_record;
CREATE POLICY index_r ON core.trading_prohibition_record FOR SELECT TO app_index
  USING (tenant_id IN (SELECT t.id FROM core.tenant t WHERE t.org_type = 'benchmark_admin'));
