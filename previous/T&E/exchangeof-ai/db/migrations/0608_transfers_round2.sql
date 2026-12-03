-- 0608 · transfers, security round 2: the seller learns a DATE, and an authority review does not
-- hold a payout. Owner SEC2-L5 (E-transfers' 06xx range). 26 Sep 2026.
-- Corpus: SECURITY-R2 SEC2-036 (MF-4), SEC2-006 (TCD-3; founder default Q3); 20 §3; 08 §6;
-- founder decision 4 answer 5 ("they should see less of each other's data").
--
-- WHAT THIS FILE DOES.
--   §1 market.buyer_confirmation_due(slice) answers the pending confirmation's `due_on` — a DATE —
--      instead of `due_at`, the end of that day in the BUYER's own timezone. The instant told the
--      seller, before consent, where the buyer is (UTC 21:00 is Istanbul, 00:00 is London). The
--      date is the same wherever the buyer sits. Everything else about the door is 0606 §8's: a
--      pending confirmation only, a party of its slice only, NULL otherwise; SECURITY DEFINER,
--      owned by the migrator, search_path pinned, EXECUTE for app_tenant only. A return type
--      cannot be changed by CREATE OR REPLACE, so the function is dropped and created again
--      (nothing depends on it: its one caller is lib/queries/market/buyer-confirmation.ts).
--   §2 market.assert_payout_allowed() (the `settlement_payout_allowed` trigger, 0007's): the open
--      re-verification that holds a payout ignores `event_trigger = 'authority_change'` — the
--      review 0106 opens when a person gains sign or buy authority after T1. That review decides
--      who may sign or verify; it does not freeze the payee's money (founder default Q3). Every
--      other open event-triggered check still holds the payout. The body is 0604 §5's byte for
--      byte, plus the one condition marked 0608; lib/actions/transfers/core/settlement.ts
--      `settlementBlockers` reads the same exemption.
--
-- ORDER. After 0604 (the payout guard it re-declares whole) and 0606 (the door it re-declares).
-- Independent of 0106: the exemption is a string match, and holds whether or not the value has
-- been written yet. No 0014 object is touched, so no `reapply-after` line. No table or column:
-- no Drizzle mirror.
--
-- Idempotent: DROP FUNCTION IF EXISTS before CREATE, CREATE OR REPLACE, COMMENT, REVOKE/GRANT.

-- ══ §1 · the seller's one fact is a date ════════════════════════════════════════════════════
DROP FUNCTION IF EXISTS market.buyer_confirmation_due(uuid);
CREATE FUNCTION market.buyer_confirmation_due(p_slice uuid) RETURNS date
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT bc.due_on
    FROM market.buyer_confirmation bc
    JOIN market.slice s ON s.id = bc.slice_id
   WHERE bc.slice_id = p_slice
     AND bc.state = 'pending'
     AND core.current_tenant() IS NOT NULL
     AND core.current_tenant() IN (s.tenant_id, s.buyer_tenant_id)
$fn$;
COMMENT ON FUNCTION market.buyer_confirmation_due(uuid) IS
  '0606 (founder decision 4): the due date of a pending buyer confirmation, to a party of its slice only; NULL otherwise. Never who, why or the terms. 0608 (SEC2-036): the DATE (due_on), never the instant, which named the buyer''s timezone.';
REVOKE ALL ON FUNCTION market.buyer_confirmation_due(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.buyer_confirmation_due(uuid) TO app_tenant;

-- ══ §2 · an authority review does not hold a payout ═════════════════════════════════════════
-- 0604 §5's function, with the one change marked 0608.
CREATE OR REPLACE FUNCTION market.assert_payout_allowed() RETURNS trigger AS $$
DECLARE acct compliance.trusted_payout_account;
BEGIN
  IF NEW.payout_at IS NULL OR NEW.payout_at IS NOT DISTINCT FROM OLD.payout_at THEN RETURN NEW; END IF;

  -- 0604 (SEC-008): a halt covers what its scope names. `settlement_run` with no scope_ref is
  -- every payout; with one, that organisation's payouts. `seller` covers payouts to it.
  IF EXISTS (
    SELECT 1 FROM ops.halt h
     WHERE h.restored_at IS NULL
       AND (h.scope = 'all'
            OR (h.scope = 'settlement_run' AND (h.scope_ref IS NULL
                                                OR h.scope_ref IN (NEW.tenant_id::text, NEW.buyer_tenant_id::text)))
            OR (h.scope = 'seller' AND h.scope_ref IN (NEW.tenant_id::text, NEW.payee_tenant_id::text)))
  ) THEN
    PERFORM market.refuse('halt_open', 'a halt covering this payout is open (08 §11, CB table)');
  END IF;

  IF EXISTS (
    SELECT 1 FROM ops.reconciliation_run r
     WHERE r.status = 'breaks_open'
       AND r.blocks_counterparty_tenant_id IN (NEW.tenant_id, NEW.buyer_tenant_id)
  ) THEN
    PERFORM market.refuse('recon_break_open', 'an unresolved reconciliation break blocks this counterparty''s next settlement (Invariant 22)');
  END IF;

  -- 0604 (SEC-007): the payout being made now goes to one destination, and it is that
  -- destination's own 24-hour hold — not the tenant's history — that decides.
  IF OLD.payout_at IS NULL THEN
    -- 0604 (SEC-001, SEC-008; fix round, verifier 2 #1): a payee that may not trade — admin-
    -- suspended after the match, on a suspended/delisted sanction step, holding a sanctions hit
    -- nobody has disposed of, or named by an unrestored seller halt — is not paid. The nightly
    -- screen only pages an analyst, so without this the automatic settlement_run paid an
    -- organisation between its hit and the disposition.
    IF market.party_trading_blocked(NEW.payee_tenant_id) THEN
      PERFORM market.refuse('party_suspended', 'payouts to an organisation that may not trade wait (08 §3.4; 08 §11)');
    END IF;
    IF NEW.payee_account_id IS NOT NULL THEN
      SELECT a.* INTO acct FROM compliance.trusted_payout_account a WHERE a.id = NEW.payee_account_id;
      IF NOT FOUND OR acct.tenant_id <> NEW.payee_tenant_id OR NOT acct.active THEN
        PERFORM market.refuse('payee_account_missing', 'the payout destination is not an active account of the payee (08 §6)');
      END IF;
    ELSE
      SELECT a.* INTO acct FROM compliance.trusted_payout_account a
       WHERE a.tenant_id = NEW.payee_tenant_id AND a.active
       ORDER BY a.added_at DESC LIMIT 1;
      IF NOT FOUND THEN
        PERFORM market.refuse('payee_account_missing', 'the payee has no active payout account (08 §6)');
      END IF;
      NEW.payee_account_id := acct.id;
    END IF;
    IF acct.first_settlement_hold_until IS NOT NULL AND acct.first_settlement_hold_until > least(NEW.payout_at, ops.now()) THEN
      PERFORM market.refuse('payout_held', 'a payout to a destination added or changed less than 24 hours ago waits (08 §6)');
    END IF;
    -- 0608 (SEC2-006, founder default Q3): an `authority_change` review (0106) re-checks who may
    -- sign or buy for the payee; it does not hold the payee's money.
    IF EXISTS (
      SELECT 1 FROM compliance.kyb_check k
       WHERE k.tenant_id = NEW.payee_tenant_id AND k.status = 'pending' AND k.event_trigger IS NOT NULL
         AND k.event_trigger <> 'authority_change'
    ) THEN
      PERFORM market.refuse('payout_held', 'the payee''s re-verification is still open (08 §6)');
    END IF;
  END IF;

  RETURN NEW;
END $$ LANGUAGE plpgsql;
COMMENT ON FUNCTION market.assert_payout_allowed() IS
  '0007/0604: halts by scope, breaks, a payee that may not trade, the paid destination and its own hold, an open re-verification. 0608 (SEC2-006): a pending authority_change review does not hold a payout.';
