-- 0211 · how T&E reaches a provider account without holding its key (Round 4 · Part 3 · Stage A, lane L10; plan
-- "PART 3", deviation 3 and "Connectors, attestation, third leg": "migrations 0211 (`provider_account.connection
-- jsonb`)"; ADR-0017 §3 decision 9 as amended by F5; CONNECT LIST rows 25–29). Owner A-register (the register's 02xx
-- range); the number is the plan's, unchanged by L0 (P3-CONTRACTS).
--
-- WHY. Until Part 3 every connector read a credential the customer pasted: the account row kept its NAME in the secret
-- store (`secret_name`, 0040) and the connector read the value through `SecretStore.withSecret`. Deviation 3 makes three
-- of the five keyless: the customer GRANTS T&E's own identity a reader role and nothing is pasted at all —
--
--   entra_consent  Azure: the customer's Entra admin consents to T&E's multi-tenant app and assigns it Cost Management
--                  Reader and Reservations Reader on the subscriptions named here. T&E signs in as its own app
--                  (AZURE_CONNECTOR_CLIENT_ID / _SECRET, T&E's env) INTO the customer's directory (`tenantId`).
--   aws_role       AWS: the customer runs T&E's CloudFormation quick-create, which makes an IAM role trusting T&E's
--                  account under an ExternalId (`roleArn`, `externalId`). T&E assumes it with its own OIDC role
--                  (AWS_CONNECTOR_ROLE_ARN: a role of its own, so customers never trust the storage role) and
--                  reads Cost Explorer and Bedrock provisioned throughput.
--                  The ExternalId is a confused-deputy guard, not a credential (AWS: "not a secret"); it is stored so
--                  the app can present it, and it is unique per customer.
--   gcp_wif        GCP: the customer grants T&E's connector service account (GCP_CONNECTOR_SERVICE_ACCOUNT) BigQuery
--                  Data Viewer on its billing-export dataset (`projectId`, `datasetId`, `tableId`); T&E reaches its own
--                  service account through Workload Identity Federation (GCP_WORKLOAD_IDENTITY_PROVIDER) and runs the
--                  query in its own project (GCP_BILLING_QUERY_PROJECT).
--   admin_key      Anthropic and OpenAI have no grant to give: an ADMIN key is pasted and kept in the secret store
--                  (`secret_name`), read only through the GET-only allowlist on usage and cost paths (founder F5,
--                  pending; adapters/shared/http.ts). `connection` then only says so.
--
-- WHAT IT ADDS. `register.provider_account.connection jsonb` — the non-secret facts of that grant, one object with a
-- `mode`. The CHECKs hold the shape per mode and refuse any top-level member whose NAME is a credential's
-- (secret, password, token, private key …): Invariant 1 / 16 §10.1 — the application keeps names and ids, never a
-- value. A row written before 0211 keeps NULL (the mock connectors and the pasted-key flow need none).
--
-- WHO WRITES IT. The platform, never the tenant: the consent/quick-create/grant returns are the app's own flows
-- (stage H), exactly like `secret_name` (0040) — a tenant session that could write `connection` could point its account
-- at another organisation's subscription or role and have the nightly ingest read it. app_tenant's INSERT/UPDATE on this
-- table are column lists (0040, carried by 0913's perimeter), so a new column is NOT granted to it; app_staff gains a
-- column UPDATE on this one column, under the `staff_secret_u` policy 0040 created for the same kind of write.
--
-- Idempotent: ADD COLUMN IF NOT EXISTS, guarded constraints, GRANT. Needs 0005 (the table) and 0040 (the staff
-- UPDATE policy). Re-applies cleanly.

ALTER TABLE register.provider_account ADD COLUMN IF NOT EXISTS connection jsonb;

COMMENT ON COLUMN register.provider_account.connection IS
  '0211 (Round 4 · Part 3, deviation 3): the non-secret facts of a keyless grant — {mode: entra_consent, tenantId, subscriptionIds} | {mode: aws_role, roleArn, externalId, regions?} | {mode: gcp_wif, projectId, datasetId, tableId} | {mode: admin_key} (the key itself is in the secret store under secret_name). Written by the platform (app_staff), never by the tenant. NULL before 0211 and for the mock.';

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'provider_account_connection_shape' AND conrelid = 'register.provider_account'::regclass) THEN
    ALTER TABLE register.provider_account ADD CONSTRAINT provider_account_connection_shape CHECK (
      connection IS NULL OR (
        jsonb_typeof(connection) = 'object'
        AND connection->>'mode' IN ('entra_consent', 'aws_role', 'gcp_wif', 'admin_key')
        AND CASE connection->>'mode'
          WHEN 'entra_consent' THEN
            coalesce(connection->>'tenantId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            AND jsonb_typeof(connection->'subscriptionIds') = 'array'
            AND jsonb_array_length(connection->'subscriptionIds') BETWEEN 1 AND 50
          WHEN 'aws_role' THEN
            coalesce(connection->>'roleArn', '') ~ '^arn:aws:iam::[0-9]{12}:role/[A-Za-z0-9+=,.@_/-]{1,512}$'
            AND coalesce(connection->>'externalId', '') ~ '^[A-Za-z0-9+=,.@:/-]{2,1224}$'
          WHEN 'gcp_wif' THEN
            coalesce(connection->>'projectId', '') ~ '^[a-z][a-z0-9-]{4,28}[a-z0-9]$'
            AND coalesce(connection->>'datasetId', '') ~ '^[A-Za-z0-9_]{1,1024}$'
            AND coalesce(connection->>'tableId', '') ~ '^[A-Za-z0-9_]{1,1024}$'
          WHEN 'admin_key' THEN secret_name IS NOT NULL
          ELSE false
        END
      )
    );
  END IF;
  -- Invariant 1 / 16 §10.1, structurally: no member of the object may be named like a credential.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'provider_account_connection_holds_no_secret' AND conrelid = 'register.provider_account'::regclass) THEN
    ALTER TABLE register.provider_account ADD CONSTRAINT provider_account_connection_holds_no_secret CHECK (
      connection IS NULL OR NOT (connection ?| ARRAY[
        'secret', 'clientSecret', 'client_secret', 'password', 'token', 'accessToken', 'access_token', 'refreshToken',
        'refresh_token', 'apiKey', 'api_key', 'key', 'privateKey', 'private_key', 'secretAccessKey', 'sessionToken',
        'credentials', 'credential'
      ])
    );
  END IF;
END
$do$;

-- The platform's one column (the staff UPDATE policy `staff_secret_u` is 0040's; app_staff already reads the table).
GRANT UPDATE (connection) ON register.provider_account TO app_staff;
