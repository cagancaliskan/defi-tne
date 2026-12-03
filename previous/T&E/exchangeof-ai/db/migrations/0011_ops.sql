-- 0011 · ops — the audit chain, halts, four-eyes, the outbox, idempotency, the job queue.
-- Owner P1. Corpus: 16 §10 (audit, redaction) · 08 §11 (halts, CB table) · integrity.md
-- §1.9, §4.1; ADR-05 (hash in TypeScript, linkage in the database), ADR-17 (job queue),
-- Invariant 23 (idempotent replay).

-- ── the audit chain (ADR-05) ──────────────────────────────────────────────────────────
-- The hash itself is computed in TypeScript (RFC 8785 canonical JSON, sha256(prev || row))
-- because canonicalisation must be testable and byte-pinned. What the database guarantees
-- is LINKAGE: every row's prev_hash is the chain head at the moment it was written, under
-- a row lock, so two concurrent writers cannot fork the chain.
CREATE TABLE IF NOT EXISTS ops.audit_chain_head (
  -- lint-schema: allow chain_key the chain's identity (a tenant id, or the zero uuid for the platform chain) — not a credential.
  chain_key uuid PRIMARY KEY,
  last_hash char(64) NOT NULL,
  last_id   bigint,
  updated_at timestamptz NOT NULL DEFAULT ops.now()
);

CREATE TABLE IF NOT EXISTS ops.audit_event (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id     uuid REFERENCES core.tenant(id) ON DELETE RESTRICT,   -- NULL ⇒ platform chain
  actor_user_id uuid REFERENCES auth."user"(id),
  actor_role    text,
  action        text NOT NULL,
  resource_type text,
  resource_id   text,
  ip            inet,
  at            timestamptz NOT NULL DEFAULT ops.now(),
  detail        jsonb NOT NULL DEFAULT '{}',
  prev_hash     char(64) NOT NULL,
  hash          char(64) NOT NULL,
  CONSTRAINT audit_hash_is_hex CHECK (hash ~ '^[0-9a-f]{64}$' AND prev_hash ~ '^[0-9a-f]{64}$')
);
CREATE INDEX IF NOT EXISTS audit_event_tenant_idx ON ops.audit_event (tenant_id, id);
CREATE INDEX IF NOT EXISTS audit_event_action_idx ON ops.audit_event (action, at DESC);

CREATE OR REPLACE FUNCTION ops.link_audit_event() RETURNS trigger AS $$
DECLARE chain uuid; head ops.audit_chain_head; genesis char(64);
BEGIN
  chain := coalesce(NEW.tenant_id, core.zero_uuid());
  SELECT * INTO head FROM ops.audit_chain_head WHERE chain_key = chain FOR UPDATE;

  IF NOT FOUND THEN
    genesis := encode(public.digest(chain::text, 'sha256'), 'hex');
    IF NEW.prev_hash <> genesis THEN
      RAISE EXCEPTION 'audit_chain_genesis: the first event on chain % must carry prev_hash = sha256(chain_key) = %, got %', chain, genesis, NEW.prev_hash
        USING ERRCODE = '23514';
    END IF;
    INSERT INTO ops.audit_chain_head (chain_key, last_hash, last_id, updated_at)
    VALUES (chain, NEW.hash, NEW.id, ops.now());
  ELSE
    IF NEW.prev_hash <> head.last_hash THEN
      RAISE EXCEPTION 'audit_chain_break: prev_hash % does not match the head % of chain % (ADR-05)', NEW.prev_hash, head.last_hash, chain
        USING ERRCODE = '23514';
    END IF;
    UPDATE ops.audit_chain_head
       SET last_hash = NEW.hash, last_id = NEW.id, updated_at = ops.now()
     WHERE chain_key = chain;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_event_chain ON ops.audit_event;
CREATE TRIGGER audit_event_chain
  BEFORE INSERT ON ops.audit_event
  FOR EACH ROW EXECUTE FUNCTION ops.link_audit_event();

-- The genesis hash, exported so the TypeScript writer and verifyChain agree with the DB.
CREATE OR REPLACE FUNCTION ops.audit_genesis(p_tenant uuid) RETURNS char(64) AS $$
  SELECT encode(public.digest(coalesce(p_tenant, core.zero_uuid())::text, 'sha256'), 'hex')::char(64)
$$ LANGUAGE sql STABLE;

-- ── halts (08 §11, circuit breakers CB1-CB9) ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ops.halt (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope               ops.halt_scope NOT NULL,
  scope_ref           text,
  halted_by           uuid NOT NULL REFERENCES auth."user"(id),
  trigger             text NOT NULL,
  evidence            jsonb NOT NULL DEFAULT '{}',
  halted_at           timestamptz NOT NULL DEFAULT ops.now(),
  restored_at         timestamptz,
  restore_four_eyes_id uuid,
  disclosed_to_members_at timestamptz,             -- CB4: within four hours (job)
  CONSTRAINT halt_restore_needs_four_eyes CHECK (restored_at IS NULL OR restore_four_eyes_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS halt_open_idx ON ops.halt (scope, restored_at);

CREATE TABLE IF NOT EXISTS ops.four_eyes_action (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind         ops.four_eyes_kind NOT NULL,
  subject_ref  text NOT NULL,
  requested_by uuid NOT NULL REFERENCES auth."user"(id),
  approved_by  uuid REFERENCES auth."user"(id),
  requested_at timestamptz NOT NULL DEFAULT ops.now(),
  approved_at  timestamptz,
  executed_at  timestamptz,
  amount       numeric(20,6),
  currency     char(3),
  note         text,
  -- Four eyes means four eyes.
  CONSTRAINT four_eyes_two_people CHECK (approved_by IS NULL OR approved_by <> requested_by),
  CONSTRAINT four_eyes_approval_pairs CHECK ((approved_by IS NULL) = (approved_at IS NULL)),
  CONSTRAINT four_eyes_amount_currency CHECK ((amount IS NULL) = (currency IS NULL)),
  -- The guarantee-payment kind exists because the amount is over $25,000 (08 §11).
  CONSTRAINT four_eyes_guarantee_threshold CHECK (kind <> 'guarantee_payment_over_25k' OR (amount IS NOT NULL AND amount > 25000))
);

DO $$ BEGIN
  ALTER TABLE ops.halt ADD CONSTRAINT halt_four_eyes_fk FOREIGN KEY (restore_four_eyes_id) REFERENCES ops.four_eyes_action(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE compliance.sanction_event ADD CONSTRAINT sanction_lift_four_eyes_fk FOREIGN KEY (lift_four_eyes_id) REFERENCES ops.four_eyes_action(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE compliance.trusted_payout_account ADD CONSTRAINT payout_change_four_eyes_fk FOREIGN KEY (change_four_eyes_id) REFERENCES ops.four_eyes_action(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE index.oversight_decision ADD CONSTRAINT oversight_four_eyes_fk FOREIGN KEY (four_eyes_id) REFERENCES ops.four_eyes_action(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── outbox and the internal pager ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ops.outbox_message (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid REFERENCES core.tenant(id) ON DELETE CASCADE,
  channel    ops.outbox_channel NOT NULL,
  to_address text NOT NULL,
  locale     text NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'tr')),
  template   text,
  subject    text NOT NULL,
  body       text NOT NULL,
  queued_at  timestamptz NOT NULL DEFAULT ops.now(),
  sent_at    timestamptz
);
CREATE INDEX IF NOT EXISTS outbox_queued_idx ON ops.outbox_message (sent_at, queued_at);

DO $$ BEGIN
  ALTER TABLE register.alert_delivery ADD CONSTRAINT alert_delivery_outbox_fk FOREIGN KEY (outbox_message_id) REFERENCES ops.outbox_message(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS ops.internal_alert (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  severity    int NOT NULL,
  title       text NOT NULL,
  body        text NOT NULL,
  subject_ref text,
  paged_at    timestamptz NOT NULL DEFAULT ops.now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid REFERENCES auth."user"(id)
);

-- ── idempotency (Invariant 23) ────────────────────────────────────────────────────────
-- Every mutating action takes a client-generated key; the stored response is replayed for
-- 24 hours, so a double-submitted settlement collects once.
CREATE TABLE IF NOT EXISTS ops.idempotency_key (
  -- lint-schema: allow key the client's idempotency token is an opaque request id, never a credential (Invariant 23).
  key             text PRIMARY KEY,
  tenant_id       uuid REFERENCES core.tenant(id) ON DELETE CASCADE,
  action          text NOT NULL,
  response_sha256 char(64),
  response        jsonb,
  created_at      timestamptz NOT NULL DEFAULT ops.now(),
  expires_at      timestamptz NOT NULL DEFAULT (ops.now() + interval '24 hours')
);
CREATE INDEX IF NOT EXISTS idempotency_expiry_idx ON ops.idempotency_key (expires_at);

-- ── the job queue (ADR-17) ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ops.job (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        ops.job_kind NOT NULL,
  payload     jsonb NOT NULL DEFAULT '{}',
  run_after   timestamptz NOT NULL DEFAULT ops.now(),
  status      ops.job_status NOT NULL DEFAULT 'queued',
  attempts    int NOT NULL DEFAULT 0,
  locked_at   timestamptz,
  locked_by   text,
  created_at  timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS job_due_idx ON ops.job (status, run_after);

CREATE TABLE IF NOT EXISTS ops.job_run (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id      uuid REFERENCES ops.job(id) ON DELETE SET NULL,
  kind        ops.job_kind NOT NULL,
  started_at  timestamptz NOT NULL DEFAULT ops.now(),
  finished_at timestamptz,
  status      text NOT NULL DEFAULT 'running',
  detail      jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS job_run_kind_idx ON ops.job_run (kind, started_at DESC);

-- A token bucket in the database, for /r/[id] and sign-in (16 §10.8).
CREATE TABLE IF NOT EXISTS ops.rate_limit_bucket (
  bucket_key  text PRIMARY KEY,
  -- lint-schema: allow tokens the token-BUCKET count for rate limiting; an integer of requests left, not a credential.
  tokens      int NOT NULL,
  refilled_at timestamptz NOT NULL DEFAULT ops.now()
);
