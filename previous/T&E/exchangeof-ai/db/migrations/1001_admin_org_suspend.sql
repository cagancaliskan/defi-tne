-- 1001 · admin org suspend — Layer 0/core. Owner P5-I (admin).
--
-- Discovered live (not by any static gate): /admin/orgs/[id]'s "suspend" reused
-- `ops.halt` (scope='seller') at first, but `ops.halt`'s own CHECK
-- (`halt_restore_needs_four_eyes`, 0011_ops.sql) requires `restore_four_eyes_id` on EVERY
-- restore, unconditionally — there is no "restore requires nobody else" path in that
-- table, by design (08 §11 CB4 is a compliance-ladder halt, and every restore of one is a
-- four-eyes act). `admin.orgs` is held only by `ops_admin`, and the seed has exactly one
-- such account — a four-eyes restore gated on that single permission is not demoable and
-- was never the corpus's intent for this page (the brief's own single word "suspend" gives
-- no mechanism; compliance's own four-eyes halt tool at /compliance/halts is the real CB4
-- affordance and is untouched here). So this migration gives the admin page its own,
-- separate, single-approver field instead of overloading ops.halt.
--
-- `core.tenant` is P1's table; this is an ALTER in this package's own migration number
-- range, the same convention P5-B used for `desk.deal.baseline_envelope_id` (0303).

ALTER TABLE core.tenant
  ADD COLUMN IF NOT EXISTS admin_suspended_at     timestamptz,
  ADD COLUMN IF NOT EXISTS admin_suspended_by      uuid REFERENCES auth."user"(id),
  ADD COLUMN IF NOT EXISTS admin_suspended_reason  text,
  ADD CONSTRAINT admin_suspended_reason_required CHECK (admin_suspended_at IS NULL OR admin_suspended_reason IS NOT NULL);

COMMENT ON COLUMN core.tenant.admin_suspended_at IS
  '/admin/orgs/[id]''s own suspend flag (P5I brief build item 1) — distinct from ops.halt(scope=''seller''), which is the compliance ladder''s CB4 tool and requires four-eyes to restore. This one is a single ops_admin action both ways, by construction.';

-- app_staff already has UPDATE on core.tenant (0012_grants.sql); no new grant needed.
