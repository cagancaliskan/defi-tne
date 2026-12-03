-- 0004 · core — tenancy, the org profile, subscriptions, acknowledgements, documents.
-- Owner P1. Corpus: integrity.md §1.2; plan "Tables/core"; 06-v2 §1 (subscription tiers);
-- ADR-11 (1:1 organization↔tenant), ADR-15 (versioned acknowledgements), 08 §2.1 (KYB tiers).

-- ── the tenant ────────────────────────────────────────────────────────────────────────
-- One organization = one tenant = one RLS boundary. The id IS auth.organization.id, so a
-- session's active organization is the tenant with no lookup and no room for drift.
CREATE TABLE IF NOT EXISTS core.tenant (
  id                  uuid PRIMARY KEY REFERENCES auth.organization(id) ON DELETE RESTRICT,
  slug                text NOT NULL UNIQUE,
  display_name        text NOT NULL,
  org_type            core.org_type NOT NULL,
  kyb_tier            core.kyb_tier NOT NULL DEFAULT 'T0',
  jurisdiction        char(2) NOT NULL,          -- ISO 3166-1 alpha-2
  tax_residency       char(2) NOT NULL,          -- drives the invoicing entity (03 §4)
  registered_address  jsonb NOT NULL,
  registration_number text,
  corporate_domain    text,
  domain_dns_proof_at timestamptz,
  primary_timezone    text NOT NULL DEFAULT 'UTC',   -- Monday 08:00 tenant-local digest
  seller_since        date,                          -- 90-day new-seller cap (08 §2.1)
  created_at          timestamptz NOT NULL DEFAULT ops.now(),
  -- Only customers climb KYB tiers; a provider/staff/index/regulator org stays T0
  -- (integrity.md §5 choice 19).
  CONSTRAINT tenant_tier_is_for_customers CHECK (org_type = 'customer' OR kyb_tier = 'T0')
);

-- There is exactly one T&E staff org and exactly one benchmark administrator org. The
-- barrier is not a convention (ADR-09).
CREATE UNIQUE INDEX IF NOT EXISTS tenant_one_te_staff        ON core.tenant ((true)) WHERE org_type = 'te_staff';
CREATE UNIQUE INDEX IF NOT EXISTS tenant_one_benchmark_admin ON core.tenant ((true)) WHERE org_type = 'benchmark_admin';
CREATE INDEX IF NOT EXISTS tenant_org_type_idx ON core.tenant (org_type);

-- ── the role catalogue (ADR-09) ───────────────────────────────────────────────────────
-- Seeded per org_type in 0014; lib/auth/roles.ts is the TypeScript mirror and P2's access
-- control reads it. Kept in the database so a policy or a trigger can name a role.
CREATE TABLE IF NOT EXISTS core.org_role (
  org_type    core.org_type NOT NULL,
  role        text NOT NULL,
  description text NOT NULL,
  PRIMARY KEY (org_type, role)
);

-- ── waitlist (founder decision: open signup → waitlist; desk/compliance approves) ──────
CREATE TABLE IF NOT EXISTS core.waitlist_entry (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text NOT NULL UNIQUE,
  company        text,
  corporate_domain text,
  note           text,
  requested_at   timestamptz NOT NULL DEFAULT ops.now(),
  approved_by    uuid REFERENCES auth."user"(id),
  approved_at    timestamptz,
  rejected_at    timestamptz,
  rejected_reason text,
  created_org_id uuid REFERENCES auth.organization(id),
  CONSTRAINT waitlist_one_outcome CHECK (approved_at IS NULL OR rejected_at IS NULL)
);

-- ── subscription (06-v2 §1) ───────────────────────────────────────────────────────────
-- The floor is the rule that matters: T&E never prices below the tier floor. The single
-- permitted zero is the design-partner row (integrity.md §5 choice 23), capped at six.
CREATE OR REPLACE FUNCTION core.tier_floor(t core.subscription_tier) RETURNS numeric AS $$
  SELECT CASE t
    WHEN 'scan'       THEN 0
    WHEN 'team'       THEN 1500
    WHEN 'business'   THEN 3500
    WHEN 'enterprise' THEN 8500
  END::numeric
$$ LANGUAGE sql IMMUTABLE;

CREATE TABLE IF NOT EXISTS core.subscription (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  tier            core.subscription_tier NOT NULL,
  platform_fee    numeric(20,6) NOT NULL,
  fee_currency    char(3) NOT NULL DEFAULT 'USD',
  bps             int NOT NULL DEFAULT 0,
  sum_cap_usd     numeric(20,6),
  annual_min_usd  numeric(20,6),
  connectors_cap  int,
  refresh         text,
  design_partner  boolean NOT NULL DEFAULT false,
  starts_on       date NOT NULL,
  ends_on         date,
  created_at      timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT subscription_never_below_floor CHECK (platform_fee >= core.tier_floor(tier) OR design_partner),
  CONSTRAINT subscription_term CHECK (ends_on IS NULL OR ends_on > starts_on)
);
CREATE INDEX IF NOT EXISTS subscription_tenant_idx ON core.subscription (tenant_id);

CREATE OR REPLACE FUNCTION core.assert_design_partner_cap() RETURNS trigger AS $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM core.subscription WHERE design_partner;
  IF n > 6 THEN
    RAISE EXCEPTION 'design_partner_cap: at most 6 design partners (rule digest); found %', n
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS subscription_design_partner_cap ON core.subscription;
CREATE CONSTRAINT TRIGGER subscription_design_partner_cap
  AFTER INSERT OR UPDATE OF design_partner ON core.subscription
  DEFERRABLE INITIALLY IMMEDIATE
  FOR EACH ROW EXECUTE FUNCTION core.assert_design_partner_cap();

-- ── employee trading prohibition (GOV4) ───────────────────────────────────────────────
-- Every member of te_staff and benchmark_admin signs it; the middleware refuses a session
-- whose latest signature is older than 365 days.
CREATE TABLE IF NOT EXISTS core.trading_prohibition_record (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  tenant_id    uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  signed_at    timestamptz NOT NULL,
  reaffirmed_at timestamptz,
  document_id  uuid,
  UNIQUE (user_id, tenant_id, signed_at)
);
CREATE INDEX IF NOT EXISTS trading_prohibition_user_idx ON core.trading_prohibition_record (user_id);

-- ── versioned acknowledgements (ADR-15) ───────────────────────────────────────────────
-- Guards read these: g_matched requires a signed mirror_intermediation_ban before a buyer
-- can be matched to a take-or-pay slice (ADR-04).
CREATE TABLE IF NOT EXISTS core.acknowledgement (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  kind        core.acknowledgement_kind NOT NULL,
  version     text NOT NULL,
  signed_by   uuid NOT NULL REFERENCES auth."user"(id),
  signed_at   timestamptz NOT NULL DEFAULT ops.now(),
  ip          inet,
  document_id uuid,
  UNIQUE (tenant_id, kind, version)
);
CREATE INDEX IF NOT EXISTS acknowledgement_tenant_kind_idx ON core.acknowledgement (tenant_id, kind);

-- ── the universal evidence table (integrity.md §4.2) ──────────────────────────────────
-- Every evidence reference in the system is a FK to core.document; the sha256 IS the
-- evidence. Append-only: the REVOKE is in 0012. tenant_id is nullable for platform
-- documents (the methodology PDF, an oversight minute).
CREATE TABLE IF NOT EXISTS core.document (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid REFERENCES core.tenant(id) ON DELETE RESTRICT,
  kind        text NOT NULL,
  storage_key text NOT NULL,
  sha256      char(64) NOT NULL,
  byte_size   bigint,
  mime        text,
  uploaded_by uuid REFERENCES auth."user"(id),
  uploaded_at timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT document_sha256_is_hex CHECK (sha256 ~ '^[0-9a-f]{64}$')
);
CREATE INDEX IF NOT EXISTS document_tenant_kind_idx ON core.document (tenant_id, kind);
CREATE INDEX IF NOT EXISTS document_sha256_idx ON core.document (sha256);

-- Late FKs: the two core tables that reference a document.
DO $$ BEGIN
  ALTER TABLE core.trading_prohibition_record
    ADD CONSTRAINT trading_prohibition_document_fk FOREIGN KEY (document_id) REFERENCES core.document(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE core.acknowledgement
    ADD CONSTRAINT acknowledgement_document_fk FOREIGN KEY (document_id) REFERENCES core.document(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── staff tags (integrity.md §5 choice 21) ────────────────────────────────────────────
-- `revenue_owner:desk | settlement | index`. A halt restore may not be approved by a
-- holder of the affected scope's tag; the DB enforces two distinct approvers (0011), the
-- tag test is in TypeScript.
CREATE TABLE IF NOT EXISTS core.staff_tag (
  tenant_id uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  user_id   uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  tag       text NOT NULL,
  added_at  timestamptz NOT NULL DEFAULT ops.now(),
  PRIMARY KEY (tenant_id, user_id, tag)
);

-- ── the 1:1 guarantee ─────────────────────────────────────────────────────────────────
-- An organization without a tenant row would be an org outside every RLS boundary.
-- createTenant() writes both in one transaction; this is the assertion that it did.
CREATE OR REPLACE FUNCTION core.assert_org_has_tenant() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = NEW.id) THEN
    RAISE EXCEPTION 'organization % has no core.tenant row — organizations are created only by createTenant() (ADR-11)', NEW.id
      USING ERRCODE = '23503';
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS organization_requires_tenant ON auth.organization;
CREATE CONSTRAINT TRIGGER organization_requires_tenant
  AFTER INSERT ON auth.organization
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION core.assert_org_has_tenant();
