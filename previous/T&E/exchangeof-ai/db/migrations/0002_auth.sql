-- 0002 · Better Auth 1.7.4 tables (email+password · organization plugin · admin plugin).
-- Owner P1 (the DDL); P2 owns the Better Auth configuration that binds to it.
-- Corpus: ADR-11 (uuid ids, auth schema, auth DDL before core, no self-serve org creation),
-- ADR-09 (a user may not be a member of both the te_staff and benchmark_admin orgs),
-- integrity.md §1.2, §2.1.
--
-- Column names are Better Auth's documented fields in snake_case; the Drizzle adapter maps
-- camelCase → snake_case (`casing: 'snake_case'` in lib/db/client.ts, mirrored in
-- lib/db/schema/auth.ts). docs/design/schema.md records the mapping field by field.
--
-- ids are uuid because `advanced.database.generateId` is set to uuid v4 (ADR-11); the
-- DEFAULT is a belt to that brace so a hand-written seed row needs no id.

CREATE TABLE IF NOT EXISTS auth."user" (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text NOT NULL,
  email          text NOT NULL UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  image          text,
  -- our additionalFields (ADR-11): open signup lands on the waitlist, not in an org.
  status         text NOT NULL DEFAULT 'waitlisted' CHECK (status IN ('waitlisted', 'active', 'suspended')),
  locale         text NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'tr')),
  -- admin plugin
  role           text,
  banned         boolean NOT NULL DEFAULT false,
  ban_reason     text,
  ban_expires    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT ops.now(),
  updated_at     timestamptz NOT NULL DEFAULT ops.now()
);

CREATE TABLE IF NOT EXISTS auth.session (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- lint-schema: allow token Better Auth's session identifier, the value of the session cookie; it is not a provider credential (Invariant 1 is about provider keys). Hashing it would break Better Auth's own lookup.
  token                   text NOT NULL UNIQUE,
  user_id                 uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  expires_at              timestamptz NOT NULL,
  ip_address              text,
  user_agent              text,
  -- organization plugin: the active organization IS the RLS tenant (ADR-08).
  active_organization_id  uuid,
  -- admin plugin: audited impersonation; refused for index orgs (GOV3, enforced in TS).
  impersonated_by         uuid REFERENCES auth."user"(id),
  created_at              timestamptz NOT NULL DEFAULT ops.now(),
  updated_at              timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS session_user_id_idx ON auth.session (user_id);

CREATE TABLE IF NOT EXISTS auth.account (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id                text NOT NULL,
  provider_id               text NOT NULL,
  user_id                   uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  -- lint-schema: allow access_token Better Auth's documented column. Unused: the app ships email+password only, no social provider is configured (ADR-11), so this column is always NULL.
  access_token              text,
  -- lint-schema: allow refresh_token same — Better Auth's documented column, always NULL on an email+password configuration.
  refresh_token             text,
  -- lint-schema: allow id_token same — Better Auth's documented column, always NULL here.
  id_token                  text,
  -- lint-schema: allow access_token_expires_at a timestamp beside the unused access_token column.
  access_token_expires_at   timestamptz,
  -- lint-schema: allow refresh_token_expires_at a timestamp beside the unused refresh_token column.
  refresh_token_expires_at  timestamptz,
  scope                     text,
  password                  text,   -- scrypt hash written by Better Auth; never a plaintext secret
  created_at                timestamptz NOT NULL DEFAULT ops.now(),
  updated_at                timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (provider_id, account_id)
);
CREATE INDEX IF NOT EXISTS account_user_id_idx ON auth.account (user_id);

CREATE TABLE IF NOT EXISTS auth.verification (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value      text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT ops.now(),
  updated_at timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON auth.verification (identifier);

-- ── organization plugin ───────────────────────────────────────────────────────────────
-- `allowUserToCreateOrganization: false` (ADR-11): rows appear here only through
-- createTenant() — waitlist approval, an invitation, or the seed — which also supplies
-- core.tenant's NOT NULL fields (0004).
CREATE TABLE IF NOT EXISTS auth.organization (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  slug       text NOT NULL UNIQUE,
  logo       text,
  metadata   text,
  created_at timestamptz NOT NULL DEFAULT ops.now()
);

CREATE TABLE IF NOT EXISTS auth.member (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES auth.organization(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  role            text NOT NULL,   -- the canonical role slug (ADR-09); never translated
  created_at      timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS member_user_id_idx ON auth.member (user_id);

CREATE TABLE IF NOT EXISTS auth.invitation (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES auth.organization(id) ON DELETE CASCADE,
  email           text NOT NULL,
  role            text,
  status          text NOT NULL DEFAULT 'pending',
  expires_at      timestamptz NOT NULL,
  inviter_id      uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS invitation_email_idx ON auth.invitation (email);

-- ── ADR-09 · the information barrier is also a membership rule ────────────────────────
-- "No shared personnel": a human may not sit on both sides of the barrier. Better Auth's
-- `beforeAddMember` hook refuses it politely; this trigger makes it impossible, including
-- from the seed and from psql.
CREATE OR REPLACE FUNCTION auth.assert_barrier_membership() RETURNS trigger AS $$
DECLARE
  new_type text;
  clash    text;
BEGIN
  SELECT t.org_type::text INTO new_type FROM core.tenant t WHERE t.id = NEW.organization_id;
  IF new_type IS NULL OR new_type NOT IN ('te_staff', 'benchmark_admin') THEN
    RETURN NEW;
  END IF;
  SELECT t.org_type::text INTO clash
    FROM auth.member m
    JOIN core.tenant t ON t.id = m.organization_id
   WHERE m.user_id = NEW.user_id
     AND m.id IS DISTINCT FROM NEW.id
     AND t.org_type::text IN ('te_staff', 'benchmark_admin')
     AND t.org_type::text <> new_type
   LIMIT 1;
  IF clash IS NOT NULL THEN
    RAISE EXCEPTION 'barrier_membership: a user may not be a member of both the % and % organizations (ADR-09, GOV3)', clash, new_type
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS member_barrier_exclusivity ON auth.member;
CREATE TRIGGER member_barrier_exclusivity
  BEFORE INSERT OR UPDATE OF organization_id, user_id ON auth.member
  FOR EACH ROW EXECUTE FUNCTION auth.assert_barrier_membership();
