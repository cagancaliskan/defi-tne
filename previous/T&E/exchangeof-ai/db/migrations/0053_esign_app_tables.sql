-- 0053 · the first-party e-signature: core.esign_envelope, core.esign_signer, core.esign_signature, written only through
-- SECURITY DEFINER doors (Round 4 · Part 3 · Stage A, lane L5; plan "PART 3", "First-party e-signature" and deviation 7
-- "E-sign has no mock"; ADR-0017 §3 decision 8; CONNECT LIST row 23). The plan's 0052 — 0052 is the staff audit barrier,
-- so L0 renumbered it to 0053 (P3-CONTRACTS). P1-schema's 00xx range (the core schema), as a carve-out.
--
--   §1  the three tables — the envelope (one document sha256, its signers, its state and completion), the signer (who
--       is named, in which role), the signature (the act itself: who, as which organisation, from which network and
--       user agent, over which consent words, over which document sha256, in which session, after which MFA time, and
--       the audit row that records it)
--   §2  the doors — core.esign_create, core.esign_sign, core.esign_decline (app_staff: adapters/real/esign.ts runs
--       asStaff, with app.user_id = the person signing) and core.esign_envelopes_visible (app_tenant: the documents
--       inbox and the document page, bound to the session's own person and organisation)
--   §3  core.esign_completion_sha256(envelope) — the completion hash, recomputable by anyone who can read the rows
--   §4  RLS and grants — app_staff and app_regulator read; NO runtime role writes; app_tenant reads only through §2
--
-- WHY FIRST-PARTY, AND WHY IN core. Deviation 7: a simple electronic signature is a person's own act in an
-- authenticated session — there is no vendor to be `real` about. The record has to stand on its own: the click is a
-- row (critic C17), the reference a third party recomputes is the document's sha256 (critic C28, Invariant 11 — the
-- `countersignature_ref` kept from the mock), and the completion sha256 binds every signature of the envelope to the
-- document in one value. Until this file the rows lived in `mock.esign_*` (1201), on the bare app_login connection;
-- 1206 copies them here (envelope ids keep their uuid-v5 values — desk.deal.baseline_envelope_id and
-- market.buyer_confirmation.envelope_id hold them) and drops the mock tables.
--
-- THE RULES core.esign_sign HOLDS (each one a refusal the adapter maps to EsignRefusedError, adapters/errors.ts):
--   esign_not_the_signer  the session's person (app.user_id, core.current_user()) is not the person signing — a staff
--                         caller cannot sign on someone's behalf;
--   esign_envelope_unknown no such envelope;
--   esign_declined        the envelope was declined;
--   esign_not_named       the person is not named on the envelope in that role (named signers only);
--   esign_hash_mismatch   the document sha256 the person was shown is not the envelope's;
--   esign_audit_missing   the audit row the act names is not this person's `esign.sign` row for this envelope
--                         (the adapter writes it FIRST, required — SEC-033's fail-closed order);
--   esign_invalid         a malformed consent key/sha, session hash or user agent.
--   SEC2-005, the empty-group rule, in SQL: a role group with NOBODY in it is never satisfied — `signed` needs at least
--   one named signer and every one of them signed; `countersigned` needs that AND at least one named countersigner,
--   every one of them signed. A signer-only envelope stops at `signed` (and is complete there); a countersigner-only
--   envelope never leaves `sent`. A second signature by the same person is the same signature (no new row).
--   COMPLETION: when every named person has signed and the signer group is not empty, completed_at and
--   completion_sha256 are stamped once (§3) and never move.
--
-- WHAT IS NOT STORED. No name or email on the signature (the person is their user id; the signer row keeps the name
-- the envelope named them by, which the document page shows), and the address is the NETWORK (IPv4 /24, IPv6 /48 —
-- lib/auth/client-ip.ts coarsenIp, the audit chain's own rule, founder question 12): the signature is kept as long as
-- the document, and the exact address lives only in auth.session. The session is a sha256 (lib/auth/signing-act.ts),
-- never the id.
--
-- FRESH vs LIVE. Idempotent: CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE FUNCTION, DROP POLICY IF EXISTS then
-- CREATE, REVOKE then GRANT. Six SECURITY DEFINER functions, appended to tests/db/definer-catalog.test.ts and
-- tests/db/tenant-read-perimeter.test.ts DEFINER_EXECUTE. No enum, no job kind. tests/db/esign-sign.test.ts holds the
-- rules.

-- ══ §1 · the tables ═══════════════════════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS core.esign_envelope (
  id                  uuid PRIMARY KEY,
  title               text NOT NULL CONSTRAINT esign_envelope_title CHECK (length(title) BETWEEN 1 AND 300),
  -- The document kind (the title's head before ' · '): ESIGN_QUALIFIED_KINDS names kinds, never titles.
  kind                text NOT NULL CONSTRAINT esign_envelope_kind CHECK (length(kind) BETWEEN 1 AND 120),
  document_sha256     char(64) NOT NULL CONSTRAINT esign_envelope_document_hex CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  state               text NOT NULL DEFAULT 'sent'
                      CONSTRAINT esign_envelope_state CHECK (state IN ('sent', 'signed', 'countersigned', 'declined')),
  -- When every named signer had signed (the state first read `signed` or `countersigned`).
  signed_at           timestamptz,
  -- Invariant 11 / critic C28: the DOCUMENT's sha256 once countersigned — recomputable from the bytes.
  countersignature_ref char(64) CONSTRAINT esign_envelope_countersignature_hex CHECK (countersignature_ref ~ '^[0-9a-f]{64}$'),
  completed_at        timestamptz,
  completion_sha256   char(64) CONSTRAINT esign_envelope_completion_hex CHECK (completion_sha256 ~ '^[0-9a-f]{64}$'),
  declined_reason     text CONSTRAINT esign_envelope_declined_reason CHECK (declined_reason IS NULL OR length(declined_reason) BETWEEN 1 AND 500),
  declined_at         timestamptz,
  -- 'first_party' since 0053; 'mock_copy' for an envelope 1206 copied from mock.esign_envelope.
  origin              text NOT NULL DEFAULT 'first_party' CONSTRAINT esign_envelope_origin CHECK (origin IN ('first_party', 'mock_copy')),
  created_at          timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT esign_envelope_complete CHECK ((completed_at IS NULL) = (completion_sha256 IS NULL)),
  CONSTRAINT esign_envelope_declined CHECK ((state = 'declined') = (declined_at IS NOT NULL)),
  CONSTRAINT esign_envelope_countersigned CHECK (state <> 'countersigned' OR countersignature_ref = document_sha256)
);
CREATE INDEX IF NOT EXISTS esign_envelope_document_idx ON core.esign_envelope (document_sha256);

COMMENT ON TABLE core.esign_envelope IS
  '0053 (Round 4 · Part 3, ADR-0017 §3 decision 8): the first-party e-signature envelope over one document sha256. Ids are uuid v5 of the document and its signers (envelopeIdFor in the first-party adapter, the mock''s own values kept). Written only by core.esign_create / esign_sign / esign_decline (SECURITY DEFINER); staff and the regulator read it; a tenant reads through core.esign_envelopes_visible.';

CREATE TABLE IF NOT EXISTS core.esign_signer (
  envelope_id uuid NOT NULL REFERENCES core.esign_envelope(id) ON DELETE RESTRICT,
  user_id     uuid NOT NULL REFERENCES auth."user"(id) ON DELETE RESTRICT,
  role        text NOT NULL CONSTRAINT esign_signer_role CHECK (role IN ('signer', 'countersigner')),
  -- The name the envelope named the person by (shown on the document page: "Signed by …, waiting for …").
  name        text NOT NULL CONSTRAINT esign_signer_name CHECK (length(name) <= 200),
  position    smallint NOT NULL CONSTRAINT esign_signer_position CHECK (position >= 0),
  PRIMARY KEY (envelope_id, user_id),
  CONSTRAINT esign_signer_role_key UNIQUE (envelope_id, user_id, role)
);
CREATE INDEX IF NOT EXISTS esign_signer_user_idx ON core.esign_signer (user_id);

COMMENT ON TABLE core.esign_signer IS
  '0053: who an envelope names, in which role (signer | countersigner), once each. Written only by core.esign_create.';

CREATE TABLE IF NOT EXISTS core.esign_signature (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  envelope_id         uuid NOT NULL,
  user_id             uuid NOT NULL,
  role                text NOT NULL CONSTRAINT esign_signature_role CHECK (role IN ('signer', 'countersigner')),
  -- The organisation the person signed for (their session's active organisation); NULL for a person with no seat.
  tenant_id           uuid REFERENCES core.tenant(id) ON DELETE RESTRICT,
  ip                  inet,
  user_agent          text CONSTRAINT esign_signature_user_agent CHECK (user_agent IS NULL OR length(user_agent) <= 512),
  -- lint-schema: allow consent_text_key the message key naming the consent words the person agreed to — not a credential.
  -- `esign.consent.first_party.v1` (the general words), or the tick's own message key with the language the form
  -- posted, `market-seller.sell.act.confirmPersonal@tr` (lib/auth/signing-act.ts consentWordsOf).
  consent_text_key    text NOT NULL CONSTRAINT esign_signature_consent_key CHECK (consent_text_key ~ '^[a-zA-Z][a-zA-Z0-9_.@-]{2,119}$'),
  consent_text_sha256 char(64) NOT NULL CONSTRAINT esign_signature_consent_hex CHECK (consent_text_sha256 ~ '^[0-9a-f]{64}$'),
  document_sha256     char(64) NOT NULL CONSTRAINT esign_signature_document_hex CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  session_sha256      char(64) CONSTRAINT esign_signature_session_hex CHECK (session_sha256 ~ '^[0-9a-f]{64}$'),
  -- When the session last confirmed the person (password and, with two-step on, the code): AppSession.stepUpAt.
  mfa_at              timestamptz,
  audit_event_id      bigint REFERENCES ops.audit_event(id) ON DELETE RESTRICT,
  origin              text NOT NULL DEFAULT 'first_party' CONSTRAINT esign_signature_origin CHECK (origin IN ('first_party', 'mock_copy')),
  signed_at           timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT esign_signature_once UNIQUE (envelope_id, user_id),
  CONSTRAINT esign_signature_named FOREIGN KEY (envelope_id, user_id, role)
    REFERENCES core.esign_signer (envelope_id, user_id, role) ON DELETE RESTRICT,
  -- A first-party act always names its audit row; only a copy of a mock click (1206) has none.
  CONSTRAINT esign_signature_audited CHECK (origin = 'mock_copy' OR audit_event_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS esign_signature_user_idx ON core.esign_signature (user_id);
CREATE INDEX IF NOT EXISTS esign_signature_tenant_idx ON core.esign_signature (tenant_id);

COMMENT ON TABLE core.esign_signature IS
  '0053: one signature — the act. Signer identity (user, organisation, role), network (coarsened), user agent, consent text key + sha256, the document sha256 the person was shown, the session sha256, the MFA time and the audit event. Append-only: written only by core.esign_sign, never updated.';

-- ══ §3 · the completion hash (before §2: core.esign_sign stamps it) ══════════════════════════════════════════════
-- sha256 over a canonical text anyone who can read the rows rebuilds (adapters/real/esign.ts `completionText` is the
-- TypeScript twin; tests/db/esign-sign.test.ts holds the two equal):
--   esign-completion/v1
--   envelope:<id>
--   document:<document_sha256>
--   <role>|<user_id>|<consent_text_sha256>|<document_sha256 signed>|<signed_at in UTC, ms, Z>   one line per signature,
--                                                           signers first, then countersigners, each ordered by user id
-- Invoker rights (not a door): it reads what its caller may read.
CREATE OR REPLACE FUNCTION core.esign_completion_text(p_envelope_id uuid) RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $fn$
  SELECT 'esign-completion/v1' || E'\n' || 'envelope:' || e.id::text || E'\n' || 'document:' || e.document_sha256::text
         || coalesce(E'\n' || (
              SELECT string_agg(
                       g.role || '|' || g.user_id::text || '|' || g.consent_text_sha256::text || '|' || g.document_sha256::text || '|'
                         || to_char(g.signed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                       E'\n' ORDER BY (g.role = 'countersigner'), g.user_id::text)
                FROM core.esign_signature g
               WHERE g.envelope_id = e.id), '')
    FROM core.esign_envelope e
   WHERE e.id = p_envelope_id
$fn$;

COMMENT ON FUNCTION core.esign_completion_text(uuid) IS
  '0053: the canonical text the completion sha256 is taken over (esign-completion/v1). Invoker rights; completionText in the first-party adapter is its TypeScript twin.';

-- ══ §2 · the doors ═══════════════════════════════════════════════════════════════════════════════════════════════
-- Owned by app_migrator (no BYPASSRLS): the `migrator_all` policies below admit them. Every name is qualified; the
-- search_path is pinned. A refusal is `esign_<code>: …` (the adapter reads the code before the colon).

-- Create (or find) the envelope. The id is the caller's uuid v5 of the document and its signers, so a retried Server
-- Action finds the same envelope; the same id over a different document is refused.
CREATE OR REPLACE FUNCTION core.esign_create(
  p_id uuid, p_title text, p_kind text, p_document_sha256 text, p_signers jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  v_inserted integer;
  v_existing text;
  v_signer jsonb;
  v_position integer := 0;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'esign_invalid: an envelope needs an id' USING ERRCODE = '22023';
  END IF;
  IF p_signers IS NULL OR jsonb_typeof(p_signers) <> 'array' OR jsonb_array_length(p_signers) = 0 THEN
    RAISE EXCEPTION 'esign_invalid: an envelope names at least one person' USING ERRCODE = '22023';
  END IF;

  INSERT INTO core.esign_envelope (id, title, kind, document_sha256)
  VALUES (p_id, p_title, p_kind, p_document_sha256)
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted = 0 THEN
    SELECT e.document_sha256::text INTO v_existing FROM core.esign_envelope e WHERE e.id = p_id;
    IF v_existing IS DISTINCT FROM p_document_sha256 THEN
      RAISE EXCEPTION 'esign_envelope_conflict: envelope % exists over another document', p_id USING ERRCODE = '23505';
    END IF;
    RETURN p_id;
  END IF;

  FOR v_signer IN SELECT value FROM jsonb_array_elements(p_signers) LOOP
    IF coalesce(v_signer->>'role', '') NOT IN ('signer', 'countersigner') THEN
      RAISE EXCEPTION 'esign_invalid: a signer''s role is signer or countersigner' USING ERRCODE = '22023';
    END IF;
    INSERT INTO core.esign_signer (envelope_id, user_id, role, name, position)
    VALUES (p_id, (v_signer->>'userId')::uuid, v_signer->>'role', left(coalesce(v_signer->>'name', ''), 200), v_position);
    v_position := v_position + 1;
  END LOOP;
  RETURN p_id;
END
$fn$;

-- The act. The person in the session (app.user_id) signs, as themselves, an envelope that names them in that role,
-- over the document sha256 they were shown, after their `esign.sign` audit row was written. The SEC2-005 rule sets the
-- state; completion is stamped once.
CREATE OR REPLACE FUNCTION core.esign_sign(
  p_envelope_id uuid, p_user_id uuid, p_role text, p_tenant_id uuid, p_ip inet, p_user_agent text,
  p_consent_text_key text, p_consent_text_sha256 text, p_document_sha256 text, p_session_sha256 text,
  p_mfa_at timestamptz, p_audit_event_id bigint
) RETURNS TABLE (o_state text, o_completion_sha256 text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  v_document text;
  v_state text;
  v_now timestamptz := date_trunc('milliseconds', ops.now());
  v_signers integer;
  v_signers_done integer;
  v_counters integer;
  v_counters_done integer;
  v_next text;
  v_complete boolean;
BEGIN
  IF p_user_id IS NULL OR p_user_id IS DISTINCT FROM core.current_user() THEN
    RAISE EXCEPTION 'esign_not_the_signer: a signature is the session''s own person''s act' USING ERRCODE = '42501';
  END IF;
  IF p_role IS NULL OR p_role NOT IN ('signer', 'countersigner') THEN
    RAISE EXCEPTION 'esign_invalid: the role is signer or countersigner' USING ERRCODE = '22023';
  END IF;

  SELECT e.document_sha256::text, e.state INTO v_document, v_state
    FROM core.esign_envelope e WHERE e.id = p_envelope_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'esign_envelope_unknown: no envelope %', p_envelope_id USING ERRCODE = 'P0002';
  END IF;
  IF v_state = 'declined' THEN
    RAISE EXCEPTION 'esign_declined: envelope % was declined', p_envelope_id USING ERRCODE = '55000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM core.esign_signer s
                  WHERE s.envelope_id = p_envelope_id AND s.user_id = p_user_id AND s.role = p_role) THEN
    RAISE EXCEPTION 'esign_not_named: the envelope does not name this person as %', p_role USING ERRCODE = '42501';
  END IF;
  IF p_document_sha256 IS NULL OR p_document_sha256 <> v_document THEN
    RAISE EXCEPTION 'esign_hash_mismatch: the document shown is not the envelope''s' USING ERRCODE = '22023';
  END IF;

  -- A second signature by the same person is the same signature: no new row, the state as it stands.
  IF NOT EXISTS (SELECT 1 FROM core.esign_signature g WHERE g.envelope_id = p_envelope_id AND g.user_id = p_user_id) THEN
    IF p_consent_text_key IS NULL OR p_consent_text_key !~ '^[a-zA-Z][a-zA-Z0-9_.@-]{2,119}$'
       OR p_consent_text_sha256 IS NULL OR p_consent_text_sha256 !~ '^[0-9a-f]{64}$' THEN
      RAISE EXCEPTION 'esign_invalid: the consent words are named by a key and their sha256' USING ERRCODE = '22023';
    END IF;
    IF p_session_sha256 IS NOT NULL AND p_session_sha256 !~ '^[0-9a-f]{64}$' THEN
      RAISE EXCEPTION 'esign_invalid: the session is a sha256' USING ERRCODE = '22023';
    END IF;
    IF p_user_agent IS NOT NULL AND length(p_user_agent) > 512 THEN
      RAISE EXCEPTION 'esign_invalid: the user agent is at most 512 characters' USING ERRCODE = '22023';
    END IF;
    -- The audit row is written FIRST (SEC-033): it must be this person's `esign.sign` over this envelope, and back no
    -- other signature.
    IF p_audit_event_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM ops.audit_event a
                       WHERE a.id = p_audit_event_id AND a.actor_user_id = p_user_id AND a.action = 'esign.sign'
                         AND a.resource_type = 'esign_envelope' AND a.resource_id = p_envelope_id::text)
       OR EXISTS (SELECT 1 FROM core.esign_signature g WHERE g.audit_event_id = p_audit_event_id) THEN
      RAISE EXCEPTION 'esign_audit_missing: the act names no audit row of its own' USING ERRCODE = '23514';
    END IF;

    INSERT INTO core.esign_signature (
      envelope_id, user_id, role, tenant_id, ip, user_agent, consent_text_key, consent_text_sha256, document_sha256,
      session_sha256, mfa_at, audit_event_id, origin, signed_at)
    VALUES (
      p_envelope_id, p_user_id, p_role, p_tenant_id, p_ip, p_user_agent, p_consent_text_key, p_consent_text_sha256,
      p_document_sha256, p_session_sha256, p_mfa_at, p_audit_event_id, 'first_party', v_now);
  END IF;

  -- SEC2-005 in SQL: an empty group is never satisfied.
  SELECT count(*) FILTER (WHERE s.role = 'signer'),
         count(g.id) FILTER (WHERE s.role = 'signer'),
         count(*) FILTER (WHERE s.role = 'countersigner'),
         count(g.id) FILTER (WHERE s.role = 'countersigner')
    INTO v_signers, v_signers_done, v_counters, v_counters_done
    FROM core.esign_signer s
    LEFT JOIN core.esign_signature g ON g.envelope_id = s.envelope_id AND g.user_id = s.user_id
   WHERE s.envelope_id = p_envelope_id;

  v_next := CASE
              WHEN v_signers > 0 AND v_signers_done = v_signers AND v_counters > 0 AND v_counters_done = v_counters THEN 'countersigned'
              WHEN v_signers > 0 AND v_signers_done = v_signers THEN 'signed'
              ELSE 'sent'
            END;
  v_complete := v_signers > 0 AND v_signers_done = v_signers AND v_counters_done = v_counters;

  UPDATE core.esign_envelope e
     SET state = v_next,
         signed_at = coalesce(e.signed_at, CASE WHEN v_next IN ('signed', 'countersigned') THEN v_now END),
         countersignature_ref = CASE WHEN v_next = 'countersigned' THEN e.document_sha256 ELSE e.countersignature_ref END,
         completed_at = CASE WHEN v_complete AND e.completed_at IS NULL THEN v_now ELSE e.completed_at END,
         completion_sha256 = CASE
                               WHEN v_complete AND e.completion_sha256 IS NULL
                                 THEN encode(public.digest(core.esign_completion_text(e.id), 'sha256'), 'hex')
                               ELSE e.completion_sha256
                             END
   WHERE e.id = p_envelope_id;

  RETURN QUERY SELECT e.state, e.completion_sha256::text FROM core.esign_envelope e WHERE e.id = p_envelope_id;
END
$fn$;

-- Decline: the envelope stops; nothing signs it again. A complete envelope cannot be declined.
CREATE OR REPLACE FUNCTION core.esign_decline(p_envelope_id uuid, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  v_state text;
  v_completed timestamptz;
BEGIN
  SELECT e.state, e.completed_at INTO v_state, v_completed FROM core.esign_envelope e WHERE e.id = p_envelope_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'esign_envelope_unknown: no envelope %', p_envelope_id USING ERRCODE = 'P0002';
  END IF;
  IF v_state = 'declined' THEN
    RETURN v_state;
  END IF;
  IF v_completed IS NOT NULL THEN
    RAISE EXCEPTION 'esign_complete: envelope % is complete and cannot be declined', p_envelope_id USING ERRCODE = '55000';
  END IF;
  UPDATE core.esign_envelope e
     SET state = 'declined', declined_reason = left(coalesce(nullif(p_reason, ''), 'declined'), 500), declined_at = ops.now()
   WHERE e.id = p_envelope_id;
  RETURN 'declined';
END
$fn$;

-- Erasure (SEC-037, lib/actions/admin/erasure.ts; ADR-0017 §3 decision 8 (d)): the signer row keeps the name the
-- envelope named the person by, for the document page — the one place outside auth."user" a signer's name lives. When
-- the person is erased, their signer rows take the name auth."user" now holds (the erased shape, "Former member"), and
-- nothing else changes: the signature, its hashes and its audit row stand (the chain never held the name). Only an
-- erased person: the door copies a name, it never takes one, so a staff session cannot rename a live signer with it.
CREATE OR REPLACE FUNCTION core.esign_signer_erase(p_user_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
  v_name text;
  v_n integer;
BEGIN
  SELECT u.name INTO v_name FROM auth."user" u WHERE u.id = p_user_id AND u.ban_reason = 'erased';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'esign_not_erased: % is not an erased person', p_user_id USING ERRCODE = '42501';
  END IF;
  UPDATE core.esign_signer s SET name = v_name WHERE s.user_id = p_user_id AND s.name IS DISTINCT FROM v_name;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END
$fn$;

-- The tenant's one window: envelopes that name the session's own person, or that are over a document of the session's
-- own organisation — by id, by document sha256, or (p_named) every envelope naming the person. Signers carry the name
-- the envelope named them by; `signed_by_me` is the person's own signature. Never another signer's act.
CREATE OR REPLACE FUNCTION core.esign_envelopes_visible(p_ids uuid[], p_shas text[], p_named boolean)
RETURNS TABLE (
  o_id uuid, o_title text, o_kind text, o_document_sha256 text, o_state text, o_signed_at timestamptz,
  o_countersignature_ref text, o_completion_sha256 text, o_signers jsonb, o_signed_by_me boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
  WITH me AS (SELECT core.current_user() AS uid, core.current_tenant() AS tid),
  seen AS (
    SELECT e.*,
           EXISTS (SELECT 1 FROM core.esign_signer s, me WHERE s.envelope_id = e.id AND s.user_id = me.uid) AS named,
           EXISTS (SELECT 1 FROM core.document d, me
                    WHERE me.tid IS NOT NULL AND d.tenant_id = me.tid AND d.sha256 = e.document_sha256) AS own_document
      FROM core.esign_envelope e
     WHERE e.id = ANY (coalesce(p_ids, '{}'::uuid[]))
        OR e.document_sha256::text = ANY (coalesce(p_shas, '{}'::text[]))
        OR (coalesce(p_named, false) AND EXISTS (SELECT 1 FROM core.esign_signer s, me WHERE s.envelope_id = e.id AND s.user_id = me.uid))
  )
  SELECT x.id, x.title, x.kind, x.document_sha256::text, x.state, x.signed_at, x.countersignature_ref::text,
         x.completion_sha256::text,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('userId', s.user_id::text, 'role', s.role, 'name', s.name) ORDER BY s.position), '[]'::jsonb)
            FROM core.esign_signer s WHERE s.envelope_id = x.id),
         EXISTS (SELECT 1 FROM core.esign_signature g, me WHERE g.envelope_id = x.id AND g.user_id = me.uid)
    FROM seen x, me
   WHERE me.uid IS NOT NULL AND (x.named OR x.own_document)
$fn$;

COMMENT ON FUNCTION core.esign_create(uuid, text, text, text, jsonb) IS
  '0053: create (or find, by its uuid v5) an envelope over one document sha256 and name its signers. SECURITY DEFINER; EXECUTE app_staff only (the first-party adapter).';
COMMENT ON FUNCTION core.esign_sign(uuid, uuid, text, uuid, inet, text, text, text, text, text, timestamptz, bigint) IS
  '0053: the signature — the session''s own person, named in that role, over the document sha256 they were shown, after their esign.sign audit row; the SEC2-005 empty-group rule sets the state; completion stamped once. SECURITY DEFINER; EXECUTE app_staff only.';
COMMENT ON FUNCTION core.esign_decline(uuid, text) IS
  '0053: decline an envelope that is not complete. SECURITY DEFINER; EXECUTE app_staff only.';
COMMENT ON FUNCTION core.esign_envelopes_visible(uuid[], text[], boolean) IS
  '0053: the tenant''s window on envelopes — naming the session''s person or over its organisation''s document; signers by name, and only the person''s own signature. SECURITY DEFINER; EXECUTE app_tenant only.';
COMMENT ON FUNCTION core.esign_signer_erase(uuid) IS
  '0053: erasure — an erased person''s signer rows take the name auth."user" now holds (the erased shape); the signatures stand. Refuses a person who is not erased. SECURITY DEFINER; EXECUTE app_staff only (lib/actions/admin/erasure.ts).';

REVOKE ALL ON FUNCTION core.esign_completion_text(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION core.esign_create(uuid, text, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION core.esign_sign(uuid, uuid, text, uuid, inet, text, text, text, text, text, timestamptz, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION core.esign_decline(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION core.esign_envelopes_visible(uuid[], text[], boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION core.esign_signer_erase(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.esign_completion_text(uuid) TO app_staff, app_regulator;
GRANT EXECUTE ON FUNCTION core.esign_create(uuid, text, text, text, jsonb) TO app_staff;
GRANT EXECUTE ON FUNCTION core.esign_sign(uuid, uuid, text, uuid, inet, text, text, text, text, text, timestamptz, bigint) TO app_staff;
GRANT EXECUTE ON FUNCTION core.esign_decline(uuid, text) TO app_staff;
GRANT EXECUTE ON FUNCTION core.esign_envelopes_visible(uuid[], text[], boolean) TO app_tenant;
GRANT EXECUTE ON FUNCTION core.esign_signer_erase(uuid) TO app_staff;

-- ══ §4 · RLS and grants ══════════════════════════════════════════════════════════════════════════════════════════
-- Forced RLS on all three. Staff and the regulator read every row (ADR-10); no runtime role writes (the doors do, as
-- the migrator). The signature carries a tenant_id, so it has the tenant policy the coverage net asks for — read-only,
-- the person's own signature in their own organisation — but app_tenant holds NO privilege on any of the three: a
-- tenant reads only through core.esign_envelopes_visible (one row shape, never another signer's act).
ALTER TABLE core.esign_envelope ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.esign_envelope FORCE ROW LEVEL SECURITY;
ALTER TABLE core.esign_signer ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.esign_signer FORCE ROW LEVEL SECURITY;
ALTER TABLE core.esign_signature ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.esign_signature FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS migrator_all ON core.esign_envelope;
CREATE POLICY migrator_all ON core.esign_envelope TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON core.esign_envelope;
CREATE POLICY staff_r ON core.esign_envelope FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS reg_r ON core.esign_envelope;
CREATE POLICY reg_r ON core.esign_envelope FOR SELECT TO app_regulator USING (true);

DROP POLICY IF EXISTS migrator_all ON core.esign_signer;
CREATE POLICY migrator_all ON core.esign_signer TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON core.esign_signer;
CREATE POLICY staff_r ON core.esign_signer FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS reg_r ON core.esign_signer;
CREATE POLICY reg_r ON core.esign_signer FOR SELECT TO app_regulator USING (true);

DROP POLICY IF EXISTS migrator_all ON core.esign_signature;
CREATE POLICY migrator_all ON core.esign_signature TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS staff_r ON core.esign_signature;
CREATE POLICY staff_r ON core.esign_signature FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS reg_r ON core.esign_signature;
CREATE POLICY reg_r ON core.esign_signature FOR SELECT TO app_regulator USING (true);
DROP POLICY IF EXISTS party_rw ON core.esign_signature;
CREATE POLICY party_rw ON core.esign_signature FOR SELECT TO app_tenant
  USING (tenant_id = core.current_tenant() AND user_id = core.current_user());

REVOKE ALL ON core.esign_envelope, core.esign_signer, core.esign_signature
  FROM PUBLIC, app_login, app_tenant, app_staff, app_compliance, app_index, app_regulator, app_auth;
GRANT SELECT ON core.esign_envelope, core.esign_signer, core.esign_signature TO app_staff, app_regulator;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.esign_envelope, core.esign_signer, core.esign_signature TO app_migrator;
