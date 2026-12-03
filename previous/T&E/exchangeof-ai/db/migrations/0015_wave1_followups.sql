-- 0015 · wave-1 follow-ups the auth package surfaced (orchestrator, 14 Sep 2026; P1 range).
-- Corpus: ADR-05 (audit chain), ADR-10 (DB roles), 08 §2.1 (jurisdiction at signup),
-- product.md §1.1 (country on the signup form).
--
-- 1. ops.link_audit_event() reads and writes ops.audit_chain_head FOR UPDATE; app_tenant
--    and app_index may INSERT ops.audit_event (0012 lines 29/46) but had no privilege on the
--    head table, so a customer- or index-role audit write failed with 42501. app_staff has it
--    through its schema-wide grant; this makes the other two writers equal to it.
GRANT SELECT, INSERT, UPDATE ON ops.audit_chain_head TO app_tenant, app_index;

-- 2. /admin/users (P5-I) lists live sessions; staff may read them (never write — Better Auth
--    revokes through its own API as app_auth).
GRANT SELECT ON auth.session TO app_staff;

-- 3. Waitlist approval needs the declared jurisdiction to satisfy core.tenant.jurisdiction
--    NOT NULL, and the domain proof is part of the waitlist record, not the tenant's.
ALTER TABLE core.waitlist_entry
  ADD COLUMN IF NOT EXISTS jurisdiction char(2),
  ADD COLUMN IF NOT EXISTS domain_dns_proof_at timestamptz;
