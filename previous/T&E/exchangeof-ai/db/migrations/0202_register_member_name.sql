-- 0202 · register area (P5-A): who did it, by name, without opening the auth schema.
--
-- The Register shows a person beside every act the customer can audit: who verified a
-- commitment (16 §4.4 "a second human"), who reviewed a lease verdict (05 §2.7), who
-- generated a report link and whose save produced the current terms (05 §2.9, the
-- customer-visible audit view). Those ids live on register/ops rows; the names live in
-- `auth."user"`, on which app_tenant has no grant (0012 — the auth schema is Better
-- Auth's, and a customer session must not be able to enumerate users).
--
-- One narrow SECURITY DEFINER door, the same shape as 0201's:
--   · it returns a display name only for a user who holds a seat in the CALLER's own
--     organisation (core.current_tenant() = auth.organization.id, ADR-11);
--   · anyone else — a T&E staff actor on the tenant's chain, a removed member — resolves
--     to NULL, and the page renders the role instead of a name;
--   · it returns the name and nothing else (no email, no status).

CREATE OR REPLACE FUNCTION register.member_name(p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT u.name
    FROM auth."user" u
    JOIN auth.member m ON m.user_id = u.id
   WHERE u.id = p_user_id
     AND m.organization_id = core.current_tenant()
   LIMIT 1
$$;

COMMENT ON FUNCTION register.member_name(uuid) IS
  'P5-A: the display name of a member of the caller''s own organisation, else NULL. The Register''s only read of auth.*; no email, no enumeration.';

REVOKE ALL ON FUNCTION register.member_name(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register.member_name(uuid) TO app_tenant, app_staff, app_regulator;
