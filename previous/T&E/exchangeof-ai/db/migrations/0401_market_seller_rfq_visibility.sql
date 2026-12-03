-- 0401 · market, seller side — what Mode 2 needs beyond P1's schema. Owner C-market-seller
-- (range 04xx). NO new table, NO new column: one row-level policy.
--
-- Corpus: 20 §4 Mode 2 — "A buyer posts a request … and every seller holding a matching
-- attested slice may quote a signed price per unit". 05 §4.5 — fan-out to matching sellers.
--
-- 0013 gave `market.rfq` the standard `tenant_rw` policy, whose tenant is the BUYER, so no
-- seller could read a request at all and `/market/quotes` would always be empty. The
-- `quote_validity` trigger also reads the rfq row as the inserting seller, so without a
-- SELECT path a seller could not even submit. This policy lets a customer READ an rfq when
--   (a) it holds a `listed` listing on the same instrument (the "matching attested slice";
--       `listed` is only reachable through g_attested → g_listed, so it is attested), or
--   (b) it has already quoted on that rfq (so the outcome stays visible after the listing
--       moves on or the request closes).
-- SELECT only. The buyer's own `tenant_rw` policy is untouched; a seller can never write an
-- rfq. The seller sees the request's terms — never another seller's quote (quote stays
-- `tenant_rw` on the quoting seller), never the buyer's name (core.tenant stays own-row).
DROP POLICY IF EXISTS seller_rfq_r ON market.rfq;
CREATE POLICY seller_rfq_r ON market.rfq FOR SELECT TO app_tenant USING (
  EXISTS (
    SELECT 1
      FROM market.listing l
      JOIN market.instrument_rule lr ON lr.id = l.instrument_rule_id
      JOIN market.instrument_rule rr ON rr.id = market.rfq.instrument_rule_id
     WHERE l.tenant_id = core.current_tenant()
       AND l.state = 'listed'
       AND lr.instrument = rr.instrument
  )
  OR EXISTS (
    SELECT 1 FROM market.quote q
     WHERE q.rfq_id = market.rfq.id AND q.tenant_id = core.current_tenant()
  )
);
