-- 0114 · tenant tax identity: what an invoice needs to know about the party it is addressed to (Round 4 · Part 3 ·
-- Stage A, lane L9; the 01xx range; the plan's 0109, renumbered by L0 — P3-CONTRACTS "0109 -> 0114 tenant tax identity").
-- Plan "PART 3 › Invoicing + tax"; ADR-0017 §3 decision 12; CONNECT LIST rows 21 and 22.
-- Needs 0004 (core.tenant), 0011 (ops.now()), 0013 (RLS helpers), auth."user".
--
-- WHY. Until Part 3 the invoice adapter was handed a tenant's display name — and the desk's invoice its UUID — as the
-- "customer". A Turkish e-invoice (e-Fatura / e-Arşiv, through Paraşüt) cannot be issued that way: GİB's document names
-- the buyer by its tax number (VKN, ten digits, for a company; TCKN, eleven, for a person) and, for a company, its tax
-- office (vergi dairesi); an e-Fatura goes to the buyer's registered alias (urn:mail:…). A Stripe invoice is mailed to a
-- billing address. This table holds those four facts, one row per organisation, written from Settings › Company ›
-- "Invoice details" (lib/actions/settings/tax-identity.ts) and read by `invoiceCustomerOf` (lib/invoicing/customer.ts).
--
-- WHAT. core.tenant_tax_identity (tenant_id PK):
--   tax_id_kind     vkn | tckn | ein | other — which number it is; the shape of `tax_id` is checked by kind
--   tax_id          the number as the tax authority writes it (no spaces); vkn = 10 digits, tckn = 11 digits
--   tax_office      the vergi dairesi (a Turkish company's invoice names it); free text, 2–80 characters
--   einvoice_alias  the GİB e-Fatura alias (urn:mail:…@…) when the party gave one; the issuer still checks the
--                   registry at issue time (an alias here is a hint, never proof of registration)
--   billing_email   where the invoice is mailed (Stripe send_invoice; Paraşüt's e-Arşiv mail)
--   updated_at / updated_by   who saved it last (the audit chain carries the event: settings.tax_identity.save)
--
-- WHO. Written and read STAFF-SHAPED: the Settings action and every reader run as app_staff with the acting person's
-- id (`asStaff(session.userId)`, the 0101 pattern), like core.tenant's own record. No tenant, index, login or auth
-- privilege (so no tenant-read or tenant-write perimeter row: the tenant role never touches it); the regulator reads.
-- A number never reaches a log (lib/log.ts) and Settings prints the last four characters only.
--
-- NOT HERE. Whether an invoice WAITS for these facts (`waiting_on = 'tax_identity_missing'`) is 0611's column.
-- Erasure: an organisation's row goes with the organisation (ON DELETE CASCADE); a person's TCKN on a personal
-- account is personal data under KVKK — the erasure owner (I-admin) blanks it with the person (handed over).
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE IF NOT EXISTS, constraints named inline, DROP POLICY IF EXISTS then CREATE,
-- REVOKE then GRANT. No SECURITY DEFINER function, no enum, no job kind.

CREATE TABLE IF NOT EXISTS core.tenant_tax_identity (
  tenant_id       uuid PRIMARY KEY REFERENCES core.tenant(id) ON DELETE CASCADE,
  tax_id_kind     text NOT NULL CONSTRAINT tax_identity_kind CHECK (tax_id_kind IN ('vkn', 'tckn', 'ein', 'other')),
  tax_id          text NOT NULL,
  tax_office      text CONSTRAINT tax_identity_office_shape CHECK (tax_office IS NULL OR length(btrim(tax_office)) BETWEEN 2 AND 80),
  einvoice_alias  text CONSTRAINT tax_identity_alias_shape CHECK (einvoice_alias IS NULL OR (einvoice_alias ~ '^urn:mail:[^@[:space:]]+@[^@[:space:]]+$' AND length(einvoice_alias) <= 200)),
  billing_email   text CONSTRAINT tax_identity_email_shape CHECK (billing_email IS NULL OR (billing_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' AND length(billing_email) <= 254)),
  updated_at      timestamptz NOT NULL DEFAULT ops.now(),
  updated_by      uuid REFERENCES auth."user"(id),
  -- The number by kind: a VKN is ten digits, a TCKN eleven (domain/identity/tr-id.ts checks the TCKN's own digits);
  -- an EIN is nine digits with an optional hyphen; anything else is 2–40 letters, digits, '-', '/' or '.'.
  CONSTRAINT tax_identity_number_shape CHECK (
    (tax_id_kind = 'vkn'   AND tax_id ~ '^[0-9]{10}$') OR
    (tax_id_kind = 'tckn'  AND tax_id ~ '^[1-9][0-9]{10}$') OR
    (tax_id_kind = 'ein'   AND tax_id ~ '^[0-9]{2}-?[0-9]{7}$') OR
    (tax_id_kind = 'other' AND tax_id ~ '^[A-Za-z0-9./-]{2,40}$')
  ),
  -- A company's Turkish e-invoice names its tax office; a person's (TCKN) does not need one.
  CONSTRAINT tax_identity_vkn_office CHECK (tax_id_kind <> 'vkn' OR tax_office IS NOT NULL),
  -- An e-Fatura alias is a Turkish taxpayer's: it goes with a VKN or a TCKN.
  CONSTRAINT tax_identity_alias_tr CHECK (einvoice_alias IS NULL OR tax_id_kind IN ('vkn', 'tckn'))
);

COMMENT ON TABLE core.tenant_tax_identity IS
  '0114 (Round 4 · Part 3, ADR-0017 §3 decision 12): the facts an invoice addressed to this organisation needs — the tax number and its kind (VKN/TCKN/EIN), the tax office, the GİB e-Fatura alias, the billing email. Written from Settings › Company › Invoice details (staff-shaped), read by invoiceCustomerOf (lib/invoicing/customer.ts). No tenant privilege.';

ALTER TABLE core.tenant_tax_identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.tenant_tax_identity FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON core.tenant_tax_identity;
CREATE POLICY migrator_all ON core.tenant_tax_identity TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON core.tenant_tax_identity;
CREATE POLICY staff_r ON core.tenant_tax_identity FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON core.tenant_tax_identity;
CREATE POLICY staff_i ON core.tenant_tax_identity FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS staff_u ON core.tenant_tax_identity;
CREATE POLICY staff_u ON core.tenant_tax_identity FOR UPDATE TO app_staff USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON core.tenant_tax_identity;
CREATE POLICY reg_r ON core.tenant_tax_identity FOR SELECT TO app_regulator USING (true);
-- The tenant's own row by policy, the 0610 processor_party pattern: the policy states whose row it is
-- (grants-rls-coverage), and NO grant follows — Settings reads it staff-shaped with the session's own tenant id.
DROP POLICY IF EXISTS tenant_rw ON core.tenant_tax_identity;
CREATE POLICY tenant_rw ON core.tenant_tax_identity FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON core.tenant_tax_identity FROM PUBLIC, app_login, app_tenant, app_index, app_auth;
GRANT SELECT, INSERT, UPDATE ON core.tenant_tax_identity TO app_staff;
GRANT SELECT ON core.tenant_tax_identity TO app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.tenant_tax_identity TO app_migrator;
