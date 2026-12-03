/* THE PROVIDERS T&E CONNECTS, AND WHAT IT MAY HOLD FOR EACH (Round 4 · Part 3 · Stage A, lane L1; the planner's §2A:
   "MOCK_ADAPTERS / READ_ONLY_SCOPES / secretNameFor / secretPrefix → @/adapters/shared/providers").

   These are facts about the PROVIDERS and about T&E's own naming, not about the mock: which adapter id each provider
   surface is connected through (PRD §2.2.1), the read-only scopes that is all T&E may ever hold (Invariant 16; 16
   §10.3), the recognisable prefixes kept beside a refused key, and the secret-name convention. They lived in
   adapters/mock/rules.ts, so product code (the connect sheet, the sources action, the wizard, the seed) imported the
   MOCK to read them. A real connector reads them from here too; adapters/mock/rules.ts re-exports them under their
   old names for the mocks and their tests.

   Pure: no I/O, no clock, no database. */
import type { ProviderKind } from '@/domain/enums'

/** The adapter ids this build connects, one per provider surface of PRD §2.2.1. */
export const PROVIDER_ADAPTERS = {
  anthropic: 'anthropic_admin_api',
  openai: 'openai_admin_api',
  azure_foundry: 'azure_cm_export',
  aws_bedrock: 'aws_cur_v2',
  google_vertex: 'gcp_billing_export',
} as const satisfies Partial<Record<ProviderKind, string>>

/** A provider with a connector surface. */
export type ConnectedProvider = keyof typeof PROVIDER_ADAPTERS

export const CONNECTED_PROVIDERS = Object.keys(PROVIDER_ADAPTERS) as ConnectedProvider[]

/** PRD §2.2.1, "Scope (exact)" column — the read-only scopes each connector may hold, and the ONLY scopes T&E ever
 *  accepts. `register.provider_account.read_only_scopes` CHECK refuses write/admin/billing.write/iam.write/*.
 *
 *  AWS, as built (Round 4 · Part 3 · Stage A, the SEAMS lane, item 13; lane L10's hand-over): the real connector reads
 *  Cost Explorer (`ce:GetCostAndUsage`), not the CUR bucket, and its probe and the Bedrock attestation exercise
 *  `bedrock:ListProvisionedModelThroughputs` and `bedrock:GetProvisionedModelThroughput` (adapters/real/connectors/aws.ts,
 *  adapters/real/attestation.ts) — so those three are the list, and the CUR `s3:GetObject` / `s3:ListBucket` the PRD
 *  row named are dropped: a role holding them would be over-scoped for what T&E reads. PRD §2.2.1's "Scope (exact)"
 *  cell for AWS is to be read as this list (noted for the PRD owner). */
export const READ_ONLY_SCOPES: Record<ConnectedProvider, readonly string[]> = {
  anthropic: ['usage.read', 'cost.read'],
  openai: ['api.usage.read', 'api.costs.read'],
  azure_foundry: ['cost_management.reader', 'foundry.reader', 'reservation.utilization.read'],
  aws_bedrock: ['ce:GetCostAndUsage', 'bedrock:ListProvisionedModelThroughputs', 'bedrock:GetProvisionedModelThroughput'],
  google_vertex: ['roles/billing.viewer', 'bigquery.dataViewer'],
}

/** The recognisable prefixes, longest first. `register.connector_refusal` records which of these was pasted; the
 *  value itself is discarded (16 §10.3, §10.4). lib/log.ts mirrors the list for its redaction. */
export const KNOWN_SECRET_PREFIXES = [
  'sk-ant-admin01-', 'sk-ant-api03-', 'sk-ant-admin-', 'sk-proj-', 'sk-write-', 'sk-live-',
  'sk-test-', 'sk-ant-', 'AIza', 'gsk_', 'AKIA', 'ASIA', 'sk-',
] as const

/** The recognisable prefix kept beside a refusal, never the value (16 §10.4). */
export function secretPrefix(value: string): string {
  for (const p of KNOWN_SECRET_PREFIXES) if (value.startsWith(p)) return p
  const m = /^([A-Za-z][A-Za-z0-9]{1,7}[-_])/.exec(value)
  return m ? m[1] : value.slice(0, Math.min(4, value.length))
}

/* THE SECRET-NAME CONVENTION. The connect flow names a secret `te/<tenantSlug>/<adapter>/<attempt>`; that is the ONLY
   thing the application stores (`register.provider_account.secret_name`). Every connect attempt puts its credential
   under a fresh uuid (SECURITY-R1 SEC-047; 0203_provider_secret_unique.sql); the three-segment form still parses for
   rows written before. In Part 3 the real store keys its envelope (`ops.secret_envelope`, L7) by the same name. */
export interface SecretName {
  tenantSlug: string
  adapter: string
  /** The connect attempt's uuid; null on a name written before SEC-047. */
  attempt: string | null
}

export function secretNameFor(tenantSlug: string, adapter: string, attempt?: string): string {
  return attempt ? `te/${tenantSlug}/${adapter}/${attempt}` : `te/${tenantSlug}/${adapter}`
}

export function parseSecretName(name: string): SecretName | null {
  const m = /^te\/([a-z0-9][a-z0-9-]*)\/([a-z0-9_]+)(?:\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))?$/.exec(name)
  return m ? { tenantSlug: m[1], adapter: m[2], attempt: m[3] ?? null } : null
}
