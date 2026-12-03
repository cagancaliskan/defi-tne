-- 0213 · the provider's own name for a commitment (Round 4 · Part 3 · Stage A, lane L10; plan "PART 3", "Connectors,
-- attestation, third leg": "0213 (`commitment.provider_commitment_ref` + kind)"; CONNECT LIST rows 30–32). Owner
-- A-register (the register's 02xx range); the number is the plan's, unchanged by L0 (P3-CONTRACTS).
--
-- WHY. The attestation is polled by T&E's commitment id (every poll site passes `register.commitment.id`), and until Part 3
-- the mock answered from the register itself (1203). A real provider does not know T&E's id: it knows ITS OWN — the
-- Azure reservation (`/providers/Microsoft.Capacity/reservationOrders/<order>/reservations/<id>`), the Azure OpenAI
-- provisioned deployment (`…/accounts/<account>/deployments/<name>`), the Bedrock provisioned model throughput
-- (`arn:aws:bedrock:<region>:<account>:provisioned-model/<id>`). The real attestation (adapters/real/attestation.ts)
-- reads this pair to know WHAT to ask and WHICH read surface answers it:
--
--   provider_commitment_ref   the provider's identifier, as the provider prints it (no secret: an id)
--   provider_commitment_kind  azure_reservation | azure_deployment | bedrock_provisioned_model   — a read surface exists
--                             (strong attestation, 08 §2.2)
--                             vertex_reservation | openai_scale_tier | anthropic_priority_tier | other
--                             — no read surface yet: the attestation stays weak (a probe receipt upgrades the
--                             two OpenAI/Anthropic instruments, critic A1; Vertex waits for a read surface)
--
-- Both or neither (`commitment_provider_ref_pair`). NULL on every row written before 0213 and on every commitment
-- whose holder has not entered it; the real strong attestation answers `not_found` (reason
-- `provider_commitment_ref_missing`) for such a row rather than guessing. The mock ignores both columns.
--
-- WHO WRITES IT. The commitment's holder, like every other term of its commitment (register.commitment is tenant-authored,
-- 0023/0913 class T: the table-level grant covers a new column). A tenant pointing its commitment at a reference it does
-- not hold gains nothing: the provider is asked through THAT tenant's own grant (0211), which cannot read another
-- customer's reservation, and answers not found. Every change is snapshotted by 0005's commitment_revision trigger.
--
-- Idempotent: ADD COLUMN IF NOT EXISTS, guarded constraints. Needs 0005. Re-applies cleanly.

ALTER TABLE register.commitment ADD COLUMN IF NOT EXISTS provider_commitment_ref text;
ALTER TABLE register.commitment ADD COLUMN IF NOT EXISTS provider_commitment_kind text;

COMMENT ON COLUMN register.commitment.provider_commitment_ref IS
  '0213 (Round 4 · Part 3): the provider''s own identifier of this commitment (an Azure reservation or deployment id, a Bedrock provisioned-model ARN …) — what the provider attestation asks about. NULL until the holder enters it.';
COMMENT ON COLUMN register.commitment.provider_commitment_kind IS
  '0213: which read surface answers provider_commitment_ref — azure_reservation | azure_deployment | bedrock_provisioned_model (strong) | vertex_reservation | openai_scale_tier | anthropic_priority_tier | other (no read surface: weak).';

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commitment_provider_ref_pair' AND conrelid = 'register.commitment'::regclass) THEN
    ALTER TABLE register.commitment ADD CONSTRAINT commitment_provider_ref_pair
      CHECK ((provider_commitment_ref IS NULL) = (provider_commitment_kind IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commitment_provider_ref_kind' AND conrelid = 'register.commitment'::regclass) THEN
    ALTER TABLE register.commitment ADD CONSTRAINT commitment_provider_ref_kind
      CHECK (provider_commitment_kind IS NULL OR provider_commitment_kind IN (
        'azure_reservation', 'azure_deployment', 'bedrock_provisioned_model',
        'vertex_reservation', 'openai_scale_tier', 'anthropic_priority_tier', 'other'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commitment_provider_ref_shape' AND conrelid = 'register.commitment'::regclass) THEN
    -- An identifier, printable and bounded; the strong kinds also carry the provider's own shape.
    ALTER TABLE register.commitment ADD CONSTRAINT commitment_provider_ref_shape
      CHECK (provider_commitment_ref IS NULL OR (
        length(provider_commitment_ref) BETWEEN 1 AND 512
        AND provider_commitment_ref ~ '^[A-Za-z0-9:/._()@=+,-]+$'
        AND CASE provider_commitment_kind
          WHEN 'azure_reservation' THEN provider_commitment_ref ~* '^/providers/Microsoft\.Capacity/reservationOrders/[0-9a-f-]{36}/reservations/[0-9a-f-]{36}$'
          WHEN 'azure_deployment' THEN provider_commitment_ref ~* '^/subscriptions/[0-9a-f-]{36}/resourceGroups/[A-Za-z0-9_.()-]+/providers/Microsoft\.CognitiveServices/accounts/[A-Za-z0-9_-]+/deployments/[A-Za-z0-9_.-]+$'
          WHEN 'bedrock_provisioned_model' THEN provider_commitment_ref ~ '^arn:aws:bedrock:[a-z0-9-]+:[0-9]{12}:provisioned-model/[a-z0-9]+$'
          ELSE true
        END
      ));
  END IF;
END
$do$;
