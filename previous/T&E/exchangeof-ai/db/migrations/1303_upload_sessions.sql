-- 1303 · ops.upload + ops.upload_part — chunked uploads, same origin (Round 4 · Part 3 · Stage A, lane L7; plan "PART 3",
-- deviation 2: "Large uploads: chunked, same-origin (≤ 4 MiB parts to our own route handlers, concatenated
-- server-side); CSP unchanged"; "Storage/secrets/audit (AWS)": "chunked uploads (`app/api/uploads/**`,
-- `components/app/chunked-upload.tsx`, migration 1303 `ops.upload`, S3 lifecycle on `tmp/`; the order form and CSV
-- handlers take an `uploadId`)"; ADR-0017 §3 decision 10; CONNECT LIST row 3). Package Q-platform (the 13xx range).
-- Needs 0001 (schemas, ops.now(), core.current_tenant(), core.current_user()), 0003 (core.tenant), 0017.
--   §1  ops.upload — one upload session: who, for what, how big, how many parts, open → consumed
--   §2  ops.upload_part — one received part: where its bytes are (a `tmp/` blob) and their sha256
--   §3  the doors — ops.upload_open / upload_part_put / upload_consume, SECURITY DEFINER, app_tenant only
--   §4  RLS and grants — a tenant READS its own sessions; nobody writes but the doors
--
-- WHY. Vercel refuses a function request body over 4.5 MB, and an Order Form may be 25 MB, a usage CSV 20 MB. A
-- presigned URL to S3 would make the browser talk to a third party (rule 8, CSP `connect-src 'self'`). So the browser
-- (components/app/chunked-upload.tsx) opens a session, PUTs the file in parts of exactly 4 MiB (the last one shorter)
-- to OUR route (`PUT /api/uploads/<id>/parts/<n>`), each part landing in the blob store under `tmp/uploads/<id>/<n>/`
-- (S3 lifecycle expires `tmp/` after a day), and then posts the upload's id — not the file — to the handler that was
-- always going to take the file (lib/actions/register/{order-form,csv}-handler.ts). That handler CONSUMES the session
-- (§3): one use, its purpose, its tenant and its person only, every part present; it concatenates the parts server-side,
-- checks the total, and goes on exactly as if the file had arrived in one body. Without JavaScript the form still posts
-- the file in one body to the same handler, as before.
--
-- WHO MAY. The route asks the session, the customer organisation and the purpose's permission (the order form's
-- `register.commitment.write`, the CSV's `register.source.connect`) before it calls a door. The doors take the tenant
-- and the person from the transaction's own `app.*` settings (withSession) — never from a parameter — so a session can
-- only ever open, fill and consume ITS OWN uploads, and the handler that consumes must be the same person.
--
-- LIMITS, IN THE DATABASE TOO. The part size is 4 MiB exactly (4 194 304 bytes; the route refuses a bigger body before
-- it reads it); the file sizes are the handlers' own caps (25 MiB order form, 20 MiB CSV); a session lives one hour;
-- a tenant holds at most eight open sessions at once; opening a session prunes the tenant's sessions that expired more
-- than a day ago (their parts go with them, ON DELETE CASCADE).
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE / INDEX IF NOT EXISTS, CREATE OR REPLACE FUNCTION, DROP POLICY IF EXISTS then
-- CREATE, REVOKE then GRANT. Three SECURITY DEFINER functions, appended to tests/db/definer-catalog.test.ts and
-- tests/db/tenant-read-perimeter.test.ts DEFINER_EXECUTE. No enum, no job kind, no 0014 object. Two Drizzle mirror
-- tables (lib/db/schema/ops.ts `opsUpload`, `opsUploadPart`).

-- ══ §1 · the session ═════════════════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ops.upload (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL,
  purpose     text NOT NULL CONSTRAINT upload_purpose CHECK (purpose IN ('order_form', 'usage_csv')),
  mime        text NOT NULL CONSTRAINT upload_mime CHECK (mime ~ '^[a-z0-9.+-]+/[a-z0-9.+-]+$' AND length(mime) <= 100),
  byte_size   bigint NOT NULL,
  part_size   integer NOT NULL DEFAULT 4194304 CONSTRAINT upload_part_size CHECK (part_size = 4194304),
  part_count  integer NOT NULL,
  state       text NOT NULL DEFAULT 'open' CONSTRAINT upload_state CHECK (state IN ('open', 'consumed')),
  created_at  timestamptz NOT NULL DEFAULT ops.now(),
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  CONSTRAINT upload_byte_size CHECK (
    byte_size > 0 AND byte_size <= CASE purpose WHEN 'order_form' THEN 26214400 ELSE 20971520 END),
  CONSTRAINT upload_part_count CHECK (part_count = ((byte_size + part_size - 1) / part_size)::integer),
  CONSTRAINT upload_consumed CHECK ((state = 'consumed') = (consumed_at IS NOT NULL)),
  CONSTRAINT upload_expiry CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS upload_tenant_open_idx ON ops.upload (tenant_id, state, expires_at);

COMMENT ON TABLE ops.upload IS
  '1303 (Round 4 · Part 3, ADR-0017 §3 decision 10): a chunked upload session — a file sent to our own origin in 4 MiB parts, then consumed once by the handler of its purpose (order_form, usage_csv), which concatenates the parts server-side. Written only by ops.upload_open / upload_part_put / upload_consume (SECURITY DEFINER, app_tenant, the tenant and person from the session); read by the tenant (its own), staff and the regulator.';

-- ══ §2 · the parts ═══════════════════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS ops.upload_part (
  upload_id   uuid NOT NULL REFERENCES ops.upload(id) ON DELETE CASCADE,
  tenant_id   uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  n           integer NOT NULL CONSTRAINT upload_part_n CHECK (n >= 0 AND n < 16),
  storage_key text NOT NULL CONSTRAINT upload_part_storage_key CHECK (storage_key ~ '^tmp/uploads/[0-9a-f-]{36}/[0-9]+/[0-9a-f]{64}$'),
  sha256      char(64) NOT NULL CONSTRAINT upload_part_sha256 CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  byte_size   integer NOT NULL CONSTRAINT upload_part_byte_size CHECK (byte_size BETWEEN 1 AND 4194304),
  received_at timestamptz NOT NULL DEFAULT ops.now(),
  PRIMARY KEY (upload_id, n)
);

COMMENT ON TABLE ops.upload_part IS
  '1303: one received part of an ops.upload — its bytes are a blob under tmp/uploads/<upload>/<n>/<sha256> (S3 lifecycle expires tmp/). Written only by ops.upload_part_put; a resent part replaces the earlier one.';

-- ══ §3 · the doors ═══════════════════════════════════════════════════════════════════════════════════════════════
-- Owned by app_migrator (no BYPASSRLS), admitted by `migrator_all`. The tenant and the person are the transaction's
-- (core.current_tenant(), core.current_user()); a session without both is refused (42501). A refusal names its code
-- first in the message (`upload_<code>: …`), which lib/uploads/sessions.ts maps; 22023 for a bad argument, 42501 for
-- someone else's upload or a missing session, P0001 for a state (expired, consumed, incomplete, too many open).

CREATE OR REPLACE FUNCTION ops.upload_open(p_purpose text, p_byte_size bigint, p_mime text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  t uuid := core.current_tenant();
  u uuid := core.current_user();
  open_count integer;
  new_id uuid;
BEGIN
  IF t IS NULL OR u IS NULL THEN
    RAISE EXCEPTION 'upload_no_session: an upload belongs to a signed-in person of an organisation' USING ERRCODE = '42501';
  END IF;
  -- The tenant's own sessions that expired more than a day ago go (their parts with them).
  DELETE FROM ops.upload x WHERE x.tenant_id = t AND x.expires_at < ops.now() - interval '1 day';
  SELECT count(*) INTO open_count FROM ops.upload x WHERE x.tenant_id = t AND x.state = 'open' AND x.expires_at > ops.now();
  IF open_count >= 8 THEN
    RAISE EXCEPTION 'upload_too_many_open: finish or wait out an earlier upload first' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO ops.upload (tenant_id, user_id, purpose, mime, byte_size, part_count, expires_at)
  VALUES (t, u, p_purpose, p_mime, p_byte_size, ((p_byte_size + 4194304 - 1) / 4194304)::integer, ops.now() + interval '1 hour')
  RETURNING id INTO new_id;
  RETURN new_id;
EXCEPTION
  WHEN check_violation OR not_null_violation THEN
    RAISE EXCEPTION 'upload_invalid: the purpose, size or type is not one an upload may have' USING ERRCODE = '22023';
END
$fn$;

CREATE OR REPLACE FUNCTION ops.upload_part_put(p_upload uuid, p_n integer, p_storage_key text, p_sha256 text, p_byte_size integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  t uuid := core.current_tenant();
  u uuid := core.current_user();
  up ops.upload%ROWTYPE;
  want integer;
BEGIN
  SELECT * INTO up FROM ops.upload x WHERE x.id = p_upload FOR UPDATE;
  IF NOT FOUND OR t IS NULL OR u IS NULL OR up.tenant_id <> t OR up.user_id <> u THEN
    RAISE EXCEPTION 'upload_not_found: no such upload for this person' USING ERRCODE = '42501';
  END IF;
  IF up.state <> 'open' THEN
    RAISE EXCEPTION 'upload_consumed: this upload was already used' USING ERRCODE = 'P0001';
  END IF;
  IF up.expires_at <= ops.now() THEN
    RAISE EXCEPTION 'upload_expired: this upload is more than an hour old' USING ERRCODE = 'P0001';
  END IF;
  IF p_n IS NULL OR p_n < 0 OR p_n >= up.part_count THEN
    RAISE EXCEPTION 'upload_part_invalid: no such part' USING ERRCODE = '22023';
  END IF;
  -- Every part is exactly part_size bytes but the last, which is what is left.
  want := CASE WHEN p_n = up.part_count - 1 THEN (up.byte_size - up.part_size::bigint * (up.part_count - 1))::integer ELSE up.part_size END;
  IF p_byte_size IS DISTINCT FROM want THEN
    RAISE EXCEPTION 'upload_part_size: part % must be % bytes', p_n, want USING ERRCODE = '22023';
  END IF;
  IF p_storage_key IS NULL OR p_storage_key NOT LIKE 'tmp/uploads/' || p_upload::text || '/' || p_n::text || '/%' THEN
    RAISE EXCEPTION 'upload_part_invalid: the part is stored under another upload' USING ERRCODE = '22023';
  END IF;
  INSERT INTO ops.upload_part AS p (upload_id, tenant_id, n, storage_key, sha256, byte_size)
  VALUES (p_upload, t, p_n, p_storage_key, p_sha256, p_byte_size)
  ON CONFLICT (upload_id, n) DO UPDATE
     SET storage_key = EXCLUDED.storage_key, sha256 = EXCLUDED.sha256, byte_size = EXCLUDED.byte_size, received_at = ops.now();
EXCEPTION
  WHEN check_violation THEN
    RAISE EXCEPTION 'upload_part_invalid: the part''s key or hash is malformed' USING ERRCODE = '22023';
END
$fn$;

-- One use: the purpose must match, every part must be there; the session is consumed and its parts are returned in
-- order for the caller to concatenate (and to check against the declared size).
CREATE OR REPLACE FUNCTION ops.upload_consume(p_upload uuid, p_purpose text)
RETURNS TABLE (n integer, storage_key text, sha256 text, byte_size integer, mime text, total_bytes bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  t uuid := core.current_tenant();
  u uuid := core.current_user();
  up ops.upload%ROWTYPE;
  have integer;
BEGIN
  SELECT * INTO up FROM ops.upload x WHERE x.id = p_upload FOR UPDATE;
  IF NOT FOUND OR t IS NULL OR u IS NULL OR up.tenant_id <> t OR up.user_id <> u OR up.purpose IS DISTINCT FROM p_purpose THEN
    RAISE EXCEPTION 'upload_not_found: no such upload for this person and purpose' USING ERRCODE = '42501';
  END IF;
  IF up.state <> 'open' THEN
    RAISE EXCEPTION 'upload_consumed: this upload was already used' USING ERRCODE = 'P0001';
  END IF;
  IF up.expires_at <= ops.now() THEN
    RAISE EXCEPTION 'upload_expired: this upload is more than an hour old' USING ERRCODE = 'P0001';
  END IF;
  SELECT count(*) INTO have FROM ops.upload_part p WHERE p.upload_id = p_upload;
  IF have <> up.part_count THEN
    RAISE EXCEPTION 'upload_incomplete: % of % parts arrived', have, up.part_count USING ERRCODE = 'P0001';
  END IF;
  UPDATE ops.upload x SET state = 'consumed', consumed_at = ops.now() WHERE x.id = p_upload;
  RETURN QUERY
    SELECT p.n, p.storage_key, p.sha256::text, p.byte_size, up.mime, up.byte_size
      FROM ops.upload_part p WHERE p.upload_id = p_upload ORDER BY p.n;
END
$fn$;

COMMENT ON FUNCTION ops.upload_open(text, bigint, text) IS
  '1303: opens a chunked upload for the session''s own tenant and person (purpose, total size, declared type); one hour; at most eight open per tenant. SECURITY DEFINER; EXECUTE app_tenant only.';
COMMENT ON FUNCTION ops.upload_part_put(uuid, integer, text, text, integer) IS
  '1303: records one received part (its tmp/ blob key, sha256 and size — exactly 4 MiB but the last) of the session''s own open upload. SECURITY DEFINER; EXECUTE app_tenant only.';
COMMENT ON FUNCTION ops.upload_consume(uuid, text) IS
  '1303: consumes the session''s own complete upload of that purpose, once, returning its parts in order. SECURITY DEFINER; EXECUTE app_tenant only.';

REVOKE ALL ON FUNCTION ops.upload_open(text, bigint, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION ops.upload_part_put(uuid, integer, text, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION ops.upload_consume(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops.upload_open(text, bigint, text) TO app_tenant;
GRANT EXECUTE ON FUNCTION ops.upload_part_put(uuid, integer, text, text, integer) TO app_tenant;
GRANT EXECUTE ON FUNCTION ops.upload_consume(uuid, text) TO app_tenant;

-- ══ §4 · RLS and grants ══════════════════════════════════════════════════════════════════════════════════════════
ALTER TABLE ops.upload ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.upload FORCE ROW LEVEL SECURITY;
ALTER TABLE ops.upload_part ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.upload_part FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON ops.upload;
CREATE POLICY migrator_all ON ops.upload TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON ops.upload;
CREATE POLICY reg_r ON ops.upload FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON ops.upload;
CREATE POLICY staff_r ON ops.upload FOR SELECT TO app_staff USING (true);
-- Named `tenant_rw` for tests/db/grants-rls-coverage.test.ts; FOR SELECT only — the doors are the only writers.
DROP POLICY IF EXISTS tenant_rw ON ops.upload;
CREATE POLICY tenant_rw ON ops.upload FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

DROP POLICY IF EXISTS migrator_all ON ops.upload_part;
CREATE POLICY migrator_all ON ops.upload_part TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON ops.upload_part;
CREATE POLICY reg_r ON ops.upload_part FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS staff_r ON ops.upload_part;
CREATE POLICY staff_r ON ops.upload_part FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS tenant_rw ON ops.upload_part;
CREATE POLICY tenant_rw ON ops.upload_part FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());

REVOKE ALL ON ops.upload FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
REVOKE ALL ON ops.upload_part FROM PUBLIC, app_tenant, app_staff, app_index, app_regulator, app_auth;
GRANT SELECT ON ops.upload TO app_tenant, app_staff, app_regulator;
GRANT SELECT ON ops.upload_part TO app_tenant, app_staff, app_regulator;
