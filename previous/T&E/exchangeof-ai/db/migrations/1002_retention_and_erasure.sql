-- 1002 · retention and erasure — Layer 0/ops. Owner SEC-L7 (SECURITY-R1 SEC-037, 25 Sep 2026).
--
-- Nothing on the venue was ever deleted, and there was no way to erase a person. The code is
-- lib/jobs/retention.ts (the nightly `retention` job, run as the migrator) and
-- lib/actions/admin/erasure.ts (`anonymiseUserAction`, app_auth + app_staff, no new grant).
-- This file gives them the three things the database has to:
--
--   1. a job-kind slot, so `retention` is queued, recorded in ops.job_run and run by
--      `pnpm clock advance` like every other job (ADR-17). Appended, never inserted:
--      domain/enums.ts JOB_KIND is the single source and tests/db/enums.test.ts compares
--      label ORDER. Same `ADD VALUE IF NOT EXISTS` pattern as 0019; the value is not used in
--      this file, so the migration's own transaction is enough.
--   2. `register.alert_delivery.outbox_message_id` stops blocking the outbox's retention: the
--      foreign key (0011) had no ON DELETE, so deleting a 90-day-old mail that an alert had
--      been delivered through failed. The delivery row is the record and stays; it loses the
--      pointer to a body that no longer exists (ON DELETE SET NULL — the column is nullable).
--   3. an index per retention predicate, so the nightly deletes are range scans.
--
-- The periods themselves (2 days, 1 day, 90 days, 180 days) are FOUNDER INPUT (founder
-- question 12) and live in lib/jobs/retention.ts `RETENTION`, not here.
--
-- No table or column is added (no Drizzle mirror change beyond the enum label, which
-- lib/db/schema/enums.ts carries), no 0014 object is touched, and every statement is
-- idempotent. §4 (fix round) grants app_staff one column of register.alert_delivery, for the
-- erasure, under a policy that admits only the erased address.

-- ── 1 · the job kind ──────────────────────────────────────────────────────────────────
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'retention';

-- ── 2 · the outbox foreign key ────────────────────────────────────────────────────────
ALTER TABLE register.alert_delivery DROP CONSTRAINT IF EXISTS alert_delivery_outbox_fk;
ALTER TABLE register.alert_delivery
  ADD CONSTRAINT alert_delivery_outbox_fk FOREIGN KEY (outbox_message_id)
  REFERENCES ops.outbox_message(id) ON DELETE SET NULL;

-- ── 3 · the retention predicates ──────────────────────────────────────────────────────
-- ops.idempotency_key already has idempotency_expiry_idx (expires_at), which the job's
-- `expires_at < now` half uses.
CREATE INDEX IF NOT EXISTS outbox_queued_at_idx ON ops.outbox_message (queued_at);
CREATE INDEX IF NOT EXISTS rate_limit_bucket_refilled_idx ON ops.rate_limit_bucket (refilled_at);
CREATE INDEX IF NOT EXISTS waitlist_rejected_at_idx ON core.waitlist_entry (rejected_at) WHERE rejected_at IS NOT NULL;

COMMENT ON INDEX ops.outbox_queued_at_idx IS
  'SEC-037: lib/jobs/retention.ts deletes mail queued more than RETENTION.outboxDays ago (FOUNDER INPUT).';
COMMENT ON INDEX core.waitlist_rejected_at_idx IS
  'SEC-037: lib/jobs/retention.ts deletes rejected applications older than RETENTION.rejectedWaitlistDays (FOUNDER INPUT).';

-- ── 4 · the erasure reaches the alert log (fix round, verifier 3 #8) ─────────────────
-- `register.alert_delivery.recipient` holds the address an alert was delivered to, and the
-- erasure left it (app_staff held no write on the table: 0020 keeps its writes the tenant's).
-- The staff role may now rewrite that one column, and only to the erased shape
-- (`erased+<uuid>@invalid`, lib/actions/admin/erasure.ts) — never to another address.
GRANT UPDATE (recipient) ON register.alert_delivery TO app_staff;
DROP POLICY IF EXISTS staff_erase_u ON register.alert_delivery;
CREATE POLICY staff_erase_u ON register.alert_delivery FOR UPDATE TO app_staff
  USING (true)
  WITH CHECK (recipient LIKE 'erased+%@invalid');
