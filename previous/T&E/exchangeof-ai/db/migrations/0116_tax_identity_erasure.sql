-- 0116 · a person's TCKN goes with the person (Round 4 · Part 3 · Stage A, lane L9 — the 01xx range, next free after
-- 0115; the hand-over 0114's NOT HERE paragraph made to the erasure owner, closed in the batch-5 fix round).
-- Needs 0114 (core.tenant_tax_identity), 0048 (core.tenant.account_kind), 0013 (RLS helpers).
--
-- WHY. 0114 holds the tax number an invoice is addressed to. For a company that is a VKN, and the row goes with the
-- organisation (ON DELETE CASCADE). For a personal account it is the person's own TCKN — personal data under KVKK —
-- and the erasure (lib/actions/admin/erasure.ts, SEC-037) must take it with the person. The erasure's writes outside
-- auth.* run as app_staff, and 0114 gave that role SELECT, INSERT and UPDATE only: the number could be overwritten
-- but never removed, and a NOT NULL column under a shape CHECK cannot be blanked.
--
-- WHAT. app_staff may DELETE from core.tenant_tax_identity — under a policy that admits exactly the row the erasure
-- is after: a `tckn` row of a `personal` account. A company's VKN, an EIN, a foreign number are not deletable by any
-- runtime role (the organisation's row stays until the organisation goes). Nothing else changes: no definer, no
-- enum, no job kind; the Drizzle mirror (lib/db/schema/core.ts) is unchanged.
--
-- FRESH vs LIVE. Idempotent: DROP POLICY IF EXISTS then CREATE; GRANT repeats harmlessly. Expand only — nothing the
-- running code uses is taken away (scripts/migration-lint.ts).

DROP POLICY IF EXISTS staff_d ON core.tenant_tax_identity;
CREATE POLICY staff_d ON core.tenant_tax_identity FOR DELETE TO app_staff
  USING (tax_id_kind = 'tckn'
         AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = tenant_id AND t.account_kind = 'personal'));

GRANT DELETE ON core.tenant_tax_identity TO app_staff;

COMMENT ON POLICY staff_d ON core.tenant_tax_identity IS
  '0116: erasure (lib/actions/admin/erasure.ts) takes a person''s TCKN with the person — a tckn row of a personal account, and no other row.';
