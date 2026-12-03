-- 0203 · one vault entry per provider account (SECURITY-R1 SEC-047). Owner SEC-L6.
--
-- `register.provider_account.secret_name` is the app's POINTER into the secret store (0040;
-- Invariant 1, 16 §10.1). The connect flow named it `te/<fixture slug>/<adapter>`, and the
-- fixture slug is shared by aliased tenants (lib/jobs/register.ts `fixtureSlugFor`:
-- harbourline → seller-04, meridian → greenfield-ai) and by two accounts of one provider in
-- one tenant. Two accounts therefore pointed at ONE vault entry: the second connect overwrote
-- the first tenant's credential, the nightly ingest read one organisation's usage with the
-- other's key, and revoking one account emptied the entry the other was still reading.
--
-- The connect flow now names every attempt `te/<slug>/<adapter>/<uuid>` (adapters/mock/rules.ts)
-- and the seed names each account by its own id. This file makes a shared pointer impossible:
-- a UNIQUE index on `secret_name` (NULLs — an account with no credential yet — stay free).
--
-- EXISTING ROWS. A database seeded before the change may already hold shared pointers. Each
-- group keeps its oldest account on the shared name; every other account in the group is
-- re-pointed to `<name>/<its own id>`, and — where the mock vault exists in this database
-- (1201; it is dropped in production) — the vault entry is copied to that name first, so the
-- account keeps reading what it read before. Nothing is revoked here: whether the shared
-- credential was the right one for each tenant is not something a migration can know; the
-- next rotation (connect) replaces it under a fresh name.
--
-- Idempotent: the re-point only touches duplicate groups (none after the first run) and the
-- index is IF NOT EXISTS. No 0014 object is touched, so no `reapply-after` line. No new table,
-- column, grant or policy: the Drizzle mirror (lib/db/schema/register.ts) is unchanged.

DO $$
DECLARE
  r record;
  vault boolean := to_regclass('mock.secret') IS NOT NULL;
BEGIN
  FOR r IN
    SELECT id, secret_name
      FROM (
        SELECT id, secret_name,
               row_number() OVER (PARTITION BY secret_name ORDER BY created_at, id) AS n
          FROM register.provider_account
         WHERE secret_name IS NOT NULL
      ) ranked
     WHERE n > 1
  LOOP
    IF vault THEN
      EXECUTE format(
        'INSERT INTO mock.secret (name, material, prefix, created_at, rotated_at, revoked_at)
           SELECT %L, material, prefix, created_at, rotated_at, revoked_at FROM mock.secret WHERE name = %L
         ON CONFLICT (name) DO NOTHING',
        r.secret_name || '/' || r.id::text, r.secret_name);
    END IF;
    UPDATE register.provider_account
       SET secret_name = r.secret_name || '/' || r.id::text
     WHERE id = r.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS provider_account_secret_name_key
  ON register.provider_account (secret_name);

COMMENT ON INDEX register.provider_account_secret_name_key IS
  'SEC-047 (0203): one vault entry per provider account. The connect flow names each attempt te/<slug>/<adapter>/<uuid>; two accounts can never share a credential pointer.';
