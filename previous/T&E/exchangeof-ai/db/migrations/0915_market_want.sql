-- 0915 · "Capacities I want": one person's switch to be told when an instrument is offered or
-- asked for (Round 3 · Stage 6, lane C; plan Part 4d). Owner: the market's want lane (0915).
-- Needs 0002 (auth."user"), 0003 (market.instrument_kind), 0004 (core.tenant), 0011 (ops.now()).
--   §1  market.want — one row per person, organisation, instrument and side
--   §2  RLS and grants — the person reads, adds, removes and marks seen their own rows; staff read
--       every row and stamp the notice (the event-driven matcher, lib/market/wants.ts); the
--       regulator reads all
--
-- WHAT A ROW SAYS. `side = 'buy'`: "Tell me when this is offered" — a buying seat follows an
-- instrument and hears when a listing on it reaches `listed`. `side = 'sell'`: "Tell me when this is
-- requested" — a selling seat hears when a buyer opens a request for prices on it. Unfollowing
-- deletes the row (no tombstone: the switch is the person's preference, not a record).
--
-- THE NOTICE. `notified_at` / `notified_ref` are written by the matcher, never by the person: it
-- runs after the response (`after()`, next/server), staff-shaped, claims the row with one
-- conditional UPDATE — `notified_at IS NULL OR notified_at < ops.now() - interval '24 hours'` — and
-- queues ONE mail keyed `want:<id>:<ref>`. The 24-hour cooldown is per row, so many followers get
-- one mail each and nobody gets two in a day for the same instrument. `seen_at` is the person's
-- "Got it" on the bell row, which shows while `notified_at > seen_at`.
--
-- No new job kind: the matcher is event-driven. No SECURITY DEFINER object. The tenant write
-- perimeter (0023/0040, re-run after every migration) leaves a table outside its list alone, and
-- splits no policy here, because none is FOR ALL.
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS, DROP POLICY
-- IF EXISTS then CREATE, REVOKE then GRANT. One Drizzle mirror table (lib/db/schema/market.ts).

-- ══ §1 · the switch ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS market.want (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  instrument    market.instrument_kind NOT NULL,
  side          text NOT NULL CONSTRAINT want_side CHECK (side IN ('buy', 'sell')),
  created_at    timestamptz NOT NULL DEFAULT ops.now(),
  notified_at   timestamptz,
  notified_ref  text,
  seen_at       timestamptz,
  CONSTRAINT want_one_per_person UNIQUE (tenant_id, user_id, instrument, side)
);

CREATE INDEX IF NOT EXISTS want_instrument_side_idx ON market.want (instrument, side);

COMMENT ON TABLE market.want IS
  '0915 (Round 3 · Stage 6): "Tell me when this is offered" (side buy) / "Tell me when this is requested" (side sell). Written only by the person (RLS tenant + user); unfollow deletes. The matcher (lib/market/wants.ts tellFollowers, after() at listed and at createRfq) stamps notified_at/notified_ref staff-shaped, once per 24 hours per row.';
COMMENT ON COLUMN market.want.notified_ref IS
  '0915: what the last notice was about — offered:<listing id> or asked:<rfq id>. The outbox key is want:<id>:<ref>; the mail never names a party, a price or a quantity.';
COMMENT ON COLUMN market.want.seen_at IS
  '0915: the person''s "Got it" on the bell row; the row shows while notified_at > coalesce(seen_at, -infinity).';

-- ══ §2 · RLS and grants ═══════════════════════════════════════════════════════════════════
ALTER TABLE market.want ENABLE ROW LEVEL SECURITY;
ALTER TABLE market.want FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON market.want;
CREATE POLICY migrator_all ON market.want TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON market.want;
CREATE POLICY reg_r ON market.want FOR SELECT TO app_regulator USING (true);
-- The matcher reads every follower of an instrument, staff-shaped, and stamps the notice.
DROP POLICY IF EXISTS staff_r ON market.want;
CREATE POLICY staff_r ON market.want FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_u ON market.want;
CREATE POLICY staff_u ON market.want FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
-- Named `tenant_rw` for tests/db/grants-rls-coverage.test.ts; FOR SELECT only — the person's own
-- rows, in the organisation they act for. The writes are tenant_i / tenant_u / tenant_d, the
-- person's own rows too. (A FOR ALL tenant policy would be split to FOR SELECT by the tenant write
-- perimeter, 0023/0040 §1, which runs after every migration — so none is written.)
DROP POLICY IF EXISTS tenant_rw ON market.want;
CREATE POLICY tenant_rw ON market.want FOR SELECT TO app_tenant
  USING (tenant_id = core.current_tenant() AND user_id = core.current_user());
DROP POLICY IF EXISTS tenant_i ON market.want;
CREATE POLICY tenant_i ON market.want FOR INSERT TO app_tenant
  WITH CHECK (tenant_id = core.current_tenant() AND user_id = core.current_user());
DROP POLICY IF EXISTS tenant_u ON market.want;
CREATE POLICY tenant_u ON market.want FOR UPDATE TO app_tenant
  USING (tenant_id = core.current_tenant() AND user_id = core.current_user())
  WITH CHECK (tenant_id = core.current_tenant() AND user_id = core.current_user());
DROP POLICY IF EXISTS tenant_d ON market.want;
CREATE POLICY tenant_d ON market.want FOR DELETE TO app_tenant
  USING (tenant_id = core.current_tenant() AND user_id = core.current_user());

REVOKE ALL ON market.want FROM PUBLIC, app_tenant, app_staff, app_compliance, app_index, app_regulator, app_auth;
GRANT SELECT ON market.want TO app_tenant, app_staff, app_regulator;
GRANT INSERT (tenant_id, user_id, instrument, side) ON market.want TO app_tenant;
GRANT DELETE ON market.want TO app_tenant;
GRANT UPDATE (seen_at) ON market.want TO app_tenant;
GRANT UPDATE (notified_at, notified_ref) ON market.want TO app_staff;
