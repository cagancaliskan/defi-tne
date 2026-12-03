-- 1206 · the moved tables leave the mock schema: mock.esign_envelope, mock.esign_signature and mock.probe_receipt are
-- copied into the application's own tables and dropped (Round 4 · Part 3 · Stage A, lane L5; plan "PART 3",
-- "First-party e-signature": "1206 drops `mock.esign_*` and `mock.probe_receipt` after copies"; ADR-0017 §3
-- decision 8 and its migration table, "1206 … after 0053 and 0212"). P4a's 12xx range; the number is the plan's.
--
--   §1  the envelopes, their signers and their clicks → core.esign_envelope / esign_signer / esign_signature (0053),
--       origin 'mock_copy'. Envelope ids KEEP their uuid-v5 values (desk.deal.baseline_envelope_id and
--       market.buyer_confirmation.envelope_id name them). An envelope is copied only when every signer it names is a
--       known person (a uuid in auth."user") in a known role, at most once; a click is copied only when its person is
--       named on the envelope in the role the click was made in. A copied click carries no network, user agent, session
--       or audit row (the mock never recorded them) and the consent key `esign.consent.mock_copy`. A copied envelope
--       whose every named person had clicked, signer group not empty, gets its completion sha256 (0053 §3) at its last
--       click.
--   §2  the probe receipts → register.probe_receipt (0212), origin 'mock_copy', for a ref that is a commitment id (the
--       organisation is the commitment's; the document is that organisation's document with the receipt's sha256).
--   §3  the drop, in every tier: e-signature has no mock (deviation 7) and the receipt is the application's record. Then
--       the production guard as in 1201: a production run leaves no mock schema at all.
--
-- What is skipped is counted in a NOTICE, never guessed. Idempotent: a row already copied is not copied twice, and
-- with the mock tables gone (a re-run, or production after 1201's drop) §1–§2 do nothing — `to_regclass` throughout.
-- Postgres's own jsonb: the mock wrote `signers` / `headroom` from JSON text, which a driver may have stored as a
-- jsonb STRING holding the JSON; both shapes are read.

DO $mig$
DECLARE
  v_source integer := 0;
  v_envelopes integer := 0;
  v_signatures integer := 0;
  v_receipts integer := 0;
  v_receipts_source integer := 0;
BEGIN
  -- ══ §1 · the e-signatures ══════════════════════════════════════════════════════════════════════════════════════
  IF to_regclass('mock.esign_envelope') IS NOT NULL AND to_regclass('mock.esign_signature') IS NOT NULL THEN
    DROP TABLE IF EXISTS pg_temp.esign_copy;
    CREATE TEMP TABLE esign_copy AS
      SELECT e.id, e.title, e.document_sha256::text AS document_sha256, e.state, e.signed_at, e.declined_reason, e.created_at,
             CASE
               WHEN jsonb_typeof(e.signers) = 'array' THEN e.signers
               WHEN jsonb_typeof(e.signers) = 'string' AND left(e.signers #>> '{}', 1) = '[' THEN (e.signers #>> '{}')::jsonb
               ELSE '[]'::jsonb
             END AS signers
        FROM mock.esign_envelope e
       WHERE NOT EXISTS (SELECT 1 FROM core.esign_envelope c WHERE c.id = e.id);
    SELECT count(*) INTO v_source FROM esign_copy;

    DELETE FROM esign_copy s
     WHERE jsonb_array_length(s.signers) = 0
        OR s.document_sha256 !~ '^[0-9a-f]{64}$'
        OR s.state NOT IN ('sent', 'signed', 'countersigned', 'declined')
        OR (SELECT count(DISTINCT lower(x->>'userId')) FROM jsonb_array_elements(s.signers) x) <> jsonb_array_length(s.signers)
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(s.signers) x
                    WHERE coalesce(x->>'role', '') NOT IN ('signer', 'countersigner')
                       OR NOT EXISTS (SELECT 1 FROM auth."user" u WHERE u.id::text = lower(coalesce(x->>'userId', ''))));

    INSERT INTO core.esign_envelope (
      id, title, kind, document_sha256, state, signed_at, countersignature_ref, declined_reason, declined_at, origin, created_at)
    SELECT s.id,
           left(coalesce(nullif(btrim(s.title), ''), 'document'), 300),
           left(coalesce(nullif(btrim(split_part(s.title, ' · ', 1)), ''), 'document'), 120),
           s.document_sha256,
           s.state,
           s.signed_at,
           CASE WHEN s.state = 'countersigned' THEN s.document_sha256 END,
           CASE WHEN s.state = 'declined' THEN left(coalesce(nullif(s.declined_reason, ''), 'declined'), 500) END,
           CASE WHEN s.state = 'declined' THEN coalesce(s.signed_at, s.created_at) END,
           'mock_copy',
           s.created_at
      FROM esign_copy s
    ON CONFLICT (id) DO NOTHING;
    GET DIAGNOSTICS v_envelopes = ROW_COUNT;

    INSERT INTO core.esign_signer (envelope_id, user_id, role, name, position)
    SELECT s.id, lower(x.value->>'userId')::uuid, x.value->>'role', left(coalesce(x.value->>'name', ''), 200), (x.n - 1)::smallint
      FROM esign_copy s, jsonb_array_elements(s.signers) WITH ORDINALITY AS x(value, n)
    ON CONFLICT DO NOTHING;

    INSERT INTO core.esign_signature (
      envelope_id, user_id, role, consent_text_key, consent_text_sha256, document_sha256, origin, signed_at)
    SELECT c.envelope_id, c.user_id, c.role,
           'esign.consent.mock_copy', encode(public.digest('esign.consent.mock_copy', 'sha256'), 'hex'),
           s.document_sha256, 'mock_copy', g.signed_at
      FROM mock.esign_signature g
      JOIN esign_copy s ON s.id = g.envelope_id
      JOIN core.esign_signer c ON c.envelope_id = g.envelope_id AND c.user_id::text = lower(g.user_id::text) AND c.role = g.party
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_signatures = ROW_COUNT;

    -- Completion for a copied envelope every named person clicked (signer group not empty), at its last click.
    UPDATE core.esign_envelope e
       SET completed_at = x.last_at,
           completion_sha256 = encode(public.digest(core.esign_completion_text(e.id), 'sha256'), 'hex')
      FROM (SELECT s.envelope_id,
                   max(g.signed_at) AS last_at,
                   count(*) FILTER (WHERE s.role = 'signer') AS signers,
                   count(g.id) AS done,
                   count(*) AS named
              FROM core.esign_signer s
              LEFT JOIN core.esign_signature g ON g.envelope_id = s.envelope_id AND g.user_id = s.user_id
             WHERE s.envelope_id IN (SELECT id FROM esign_copy)
             GROUP BY s.envelope_id) x
     WHERE e.id = x.envelope_id AND x.signers > 0 AND x.done = x.named
       AND e.completed_at IS NULL AND e.state <> 'declined';

    DROP TABLE IF EXISTS pg_temp.esign_copy;
    RAISE NOTICE '1206: % mock envelope(s) found, % copied with % click(s); % skipped (an unknown person or role, a duplicate signer, a malformed sha256)',
      v_source, v_envelopes, v_signatures, v_source - v_envelopes;
  END IF;

  -- ══ §2 · the probe receipts ════════════════════════════════════════════════════════════════════════════════════
  IF to_regclass('mock.probe_receipt') IS NOT NULL THEN
    SELECT count(*) INTO v_receipts_source FROM mock.probe_receipt;
    INSERT INTO register.probe_receipt (
      commitment_ref, tenant_id, document_id, document_sha256, observed_at, headroom, origin, created_at, updated_at)
    SELECT r.commitment_ref,
           c.tenant_id,
           (SELECT d.id FROM core.document d
             WHERE d.sha256 = r.document_sha256 AND d.tenant_id = c.tenant_id
             ORDER BY d.uploaded_at DESC LIMIT 1),
           r.document_sha256,
           r.observed_at,
           CASE
             WHEN jsonb_typeof(r.headroom) = 'object' THEN r.headroom
             WHEN jsonb_typeof(r.headroom) = 'string' AND left(r.headroom #>> '{}', 1) = '{' THEN (r.headroom #>> '{}')::jsonb
             ELSE '{}'::jsonb
           END,
           'mock_copy',
           r.created_at,
           r.created_at
      FROM mock.probe_receipt r
      JOIN register.commitment c ON c.id::text = r.commitment_ref
     WHERE r.document_sha256 ~ '^[0-9a-f]{64}$'
    ON CONFLICT (commitment_ref) DO NOTHING;
    GET DIAGNOSTICS v_receipts = ROW_COUNT;
    RAISE NOTICE '1206: % mock probe receipt(s) found, % copied; the rest name no commitment (an armed test ref) or are already here',
      v_receipts_source, v_receipts;
  END IF;
END
$mig$;

-- ══ §3 · the drop, then the production guard (1201) ══════════════════════════════════════════════════════════════
DROP TABLE IF EXISTS mock.esign_signature;
DROP TABLE IF EXISTS mock.esign_envelope;
DROP TABLE IF EXISTS mock.probe_receipt;

DO $$
BEGIN
  IF coalesce(current_setting('app.env', true), '') = 'production' THEN
    DROP SCHEMA IF EXISTS mock CASCADE;
    RAISE NOTICE 'mock schema dropped: app.env = production (1206_mock_drop_moved_tables.sql)';
  END IF;
END
$$;
