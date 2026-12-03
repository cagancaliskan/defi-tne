/* The real attestation (Round 4 · Part 3 · Stage A, lane L10; plan "PART 3": "attestation real for azure_ptu
   (reservations/deployments) and bedrock_pt (`GetProvisionedModelThroughput`), vertex weak until a read surface is
   confirmed, openai/anthropic weak + probe receipt"; CONNECT LIST rows 30–32; 08 §2.2, §2.5; critic A1).

   "Does this commitment still exist, and how much of it is left?" — asked by commitment id (every poll site passes
   `register.commitment.id`). The answer's STRENGTH is the honest part, and it decides which source is asked:

     strong   a read-only provider surface answers for the provider's OWN id of the commitment (0213
              `provider_commitment_ref` + `provider_commitment_kind`), through the seller's own grant (0211
              `connection`):
                azure_reservation           Microsoft.Capacity reservation (Reservations Reader) — Azure PTU
                azure_deployment            a provisioned Cognitive Services deployment (its sku capacity) — Azure PTU
                bedrock_provisioned_model   Bedrock GetProvisionedModelThroughput (the customer's role) — Bedrock PT
              An instrument that HAS such a surface (azure_ptu, bedrock_pt) but whose commitment carries no provider
              ref answers `not_found` with the reason — never the register's word dressed as the provider's.
     weak     no read surface exists (OpenAI Guaranteed Capacity, Anthropic Priority Tier — 19 §2; Vertex until Google
              documents one; a neocloud): the answer is the REGISTER'S verified record of the commitment — found, ended
              or not, the remaining figure the seller entered (`fallbackRemaining`, the same rule 1203's mock record
              uses) — and it says so (`raw.source = 'register_record'`). A probe receipt on file
              (`register.probe_receipt_on_file`, 0212, lane L5) upgrades OpenAI and Anthropic to strong (critic A1:
              "a receipt on file upgrades the strength, and nothing else does"); Vertex stays weak.

   The weak path is the application's own data and works in stage A; the strong reads are `AdapterNotBuiltError` until
   stage H (F24 — "no sandbox for provisioned-throughput attestation": pilot fixtures). `arm` is the mock's knob and
   refuses here. */
import { AdapterNotBuiltError } from '@/adapters/errors'
import type { AttestationReadingSnapshot, AttestationSnapshot, ProviderConnection } from '@/adapters/types'
import { DOLLAR_INSTRUMENTS, fallbackRemaining, instrumentFor } from '@/lib/actions/market-seller/rules'
import type { InstrumentKind, ProviderKind } from '@/domain/enums'
import { dec, type Decimal } from '@/domain/decimal'
import { clock } from '@/lib/clock'
import { azureDeploymentRequest, azureDeploymentSnapshot, azureReservationRequest, azureReservationSnapshot, azureSignIn } from './connectors/azure'
import { awsAssume, bedrockThroughputRequest, bedrockThroughputSnapshot, defaultSigning, type AwsSigning } from './connectors/aws'
import { call, notBuiltSend, type ConnectorSend } from './connectors/shared'

type Env = Readonly<Record<string, string | undefined>>

export const STRONG_KINDS = ['azure_reservation', 'azure_deployment', 'bedrock_provisioned_model'] as const
export type StrongKind = (typeof STRONG_KINDS)[number]
/** Instruments a provider read surface exists for: their attestation is the provider's or nothing. */
export const SURFACE_INSTRUMENTS: readonly InstrumentKind[] = ['azure_ptu', 'bedrock_pt']
/** Weak instruments a probe receipt upgrades (critic A1; adapters/mock/rules.ts WEAK_BY_DEFAULT_INSTRUMENTS). */
export const RECEIPT_INSTRUMENTS: readonly InstrumentKind[] = ['openai_gc', 'anthropic_pt']

/** What the register holds about one commitment, as the attestation reads it (staff). */
export interface CommitmentRecord {
  id: string
  provider: ProviderKind
  instrument: InstrumentKind | null
  amount: string
  endsOn: string
  committedRate: string | null
  committedRateUnit: string | null
  providerRef: string | null
  providerKind: string | null
  connection: ProviderConnection | null
  hasReceipt: boolean
}

/** The reading the bundle hands back (the shape `market.attestation_poll` stores). */
export type RealAttestationReading = AttestationReadingSnapshot

export interface RealAttestation {
  poll(commitmentRef: string, secretName: string | null): Promise<RealAttestationReading>
  arm(input: unknown): Promise<void>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ── the decisions (pure) ──────────────────────────────────────────────────────────────────────────────────────────

function finish(snap: Omit<AttestationSnapshot, 'polledAt' | 'hardFail'>, strength: 'strong' | 'weak', at: string, raw: Record<string, unknown>): RealAttestationReading {
  const result = snap.status === 'active' ? 'ok' : 'fail'
  return { ...snap, polledAt: at, hardFail: result === 'fail', strength, result, raw }
}

/** No commitment by that id (or not an id at all). */
export function notFound(ref: string, at: string, reason: string, secretName: string | null): RealAttestationReading {
  return finish({ commitmentRef: ref, status: 'not_found' }, 'weak', at, { reason, secret_name: secretName })
}

/** The instrument of a record: the commitment's own column, else the provider's (lib/actions/market-seller/rules.ts). */
export const instrumentOf = (r: Pick<CommitmentRecord, 'instrument' | 'provider'>): InstrumentKind | null => r.instrument ?? instrumentFor(r.provider)

/** The weak answer: the register's verified record, upgraded only by a probe receipt for the two receipt instruments. */
export function fromRegister(r: CommitmentRecord, at: string, secretName: string | null): RealAttestationReading {
  const instrument = instrumentOf(r)
  const ended = r.endsOn < at.slice(0, 10)
  const remaining: Decimal | null = fallbackRemaining({ instrument, amount: r.amount, committedRate: r.committedRate })
  const upgraded = r.hasReceipt && instrument !== null && RECEIPT_INSTRUMENTS.includes(instrument)
  const unit = instrument && DOLLAR_INSTRUMENTS.includes(instrument) ? 'USD' : (r.committedRateUnit ?? undefined)
  return finish(
    {
      commitmentRef: r.id,
      status: ended ? 'expired' : 'active',
      ...(remaining !== null && !ended ? { remaining, ...(unit ? { remainingUnit: unit } : {}) } : {}),
    },
    upgraded ? 'strong' : 'weak',
    at,
    { source: 'register_record', has_probe_receipt: r.hasReceipt, instrument, secret_name: secretName },
  )
}

/** Which way a record is attested: the provider's surface, the register's record, or a refusal by name. */
export function routeOf(r: CommitmentRecord): { via: 'provider'; kind: StrongKind; ref: string } | { via: 'register' } | { via: 'refuse'; reason: string } {
  const instrument = instrumentOf(r)
  if (r.providerRef && r.providerKind && (STRONG_KINDS as readonly string[]).includes(r.providerKind)) {
    return { via: 'provider', kind: r.providerKind as StrongKind, ref: r.providerRef }
  }
  if (instrument && SURFACE_INSTRUMENTS.includes(instrument)) return { via: 'refuse', reason: 'provider_commitment_ref_missing' }
  return { via: 'register' }
}

// ── the reads ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** The register's row for a commitment id, as the platform (staff) reads it. */
export async function readCommitment(id: string): Promise<CommitmentRecord | null> {
  // Imported on use: the database client opens its pool at import, and the decisions above are pure.
  const [{ withStaff }, { sql }] = await Promise.all([import('@/lib/db/withSession'), import('drizzle-orm')])
  const rows = (await withStaff({ userId: null, role: null }, (tx) =>
    tx.execute(sql`
      SELECT c.id::text AS id, c.provider::text AS provider, c.instrument::text AS instrument, c.amount::text AS amount,
             c.ends_on::text AS ends_on, c.committed_rate::text AS committed_rate, c.committed_rate_unit,
             c.provider_commitment_ref, c.provider_commitment_kind, pa.connection,
             register.probe_receipt_on_file(c.id::text) AS has_receipt
        FROM register.commitment c
        -- the account must belong to the commitment tenant: a foreign key bypasses RLS, so a uuid copied from another
        -- tenant would otherwise attach that other tenant grant here. A foreign account reads as connection_missing.
        LEFT JOIN register.provider_account pa ON pa.id = c.provider_account_id AND pa.tenant_id = c.tenant_id
       WHERE c.id = ${id}::uuid
    `),
  )) as unknown as {
    id: string; provider: string; instrument: string | null; amount: string; ends_on: string; committed_rate: string | null
    committed_rate_unit: string | null; provider_commitment_ref: string | null; provider_commitment_kind: string | null
    connection: ProviderConnection | string | null; has_receipt: boolean
  }[]
  const r = rows[0]
  if (!r) return null
  const connection = typeof r.connection === 'string' ? (JSON.parse(r.connection) as ProviderConnection) : r.connection
  return {
    id: r.id,
    provider: r.provider as ProviderKind,
    instrument: r.instrument as InstrumentKind | null,
    amount: r.amount,
    endsOn: r.ends_on,
    committedRate: r.committed_rate,
    committedRateUnit: r.committed_rate_unit,
    providerRef: r.provider_commitment_ref,
    providerKind: r.provider_commitment_kind,
    connection,
    hasReceipt: r.has_receipt === true,
  }
}

/** Stage A: refuse before the network. Stage H replaces this with `vendorSend` (./connectors/shared). */
const STAGE_H_SEND: ConnectorSend = notBuiltSend('ADAPTER_ATTESTATION')

export type RealAttestationDeps = {
  env?: Env
  send?: ConnectorSend
  signing?: AwsSigning
  read?: (id: string) => Promise<CommitmentRecord | null>
  now?: () => string
}

export function createRealAttestation(deps: RealAttestationDeps = {}): RealAttestation {
  const env = deps.env ?? process.env
  const send = deps.send ?? STAGE_H_SEND
  const signing = deps.signing ?? defaultSigning(env, send)
  const read = deps.read ?? readCommitment
  const now = deps.now ?? (() => clock().iso())

  async function fromProvider(r: CommitmentRecord, kind: StrongKind, ref: string, at: string, secretName: string | null): Promise<RealAttestationReading> {
    const raw = { source: 'provider', kind, provider_ref: ref, secret_name: secretName }
    if (kind === 'bedrock_provisioned_model') {
      if (r.connection?.mode !== 'aws_role') return notFound(r.id, at, 'connection_missing', secretName)
      const assumed = await awsAssume(send, signing, r.connection)
      const answer = await call(send, bedrockThroughputRequest(ref, assumed, signing.now()))
      return finish({ ...bedrockThroughputSnapshot(ref, answer, at), commitmentRef: r.id }, 'strong', at, raw)
    }
    if (r.connection?.mode !== 'entra_consent') return notFound(r.id, at, 'connection_missing', secretName)
    const token = await azureSignIn(send, env, r.connection)
    if (kind === 'azure_reservation') {
      const answer = await call(send, azureReservationRequest(token, ref))
      return finish({ ...azureReservationSnapshot(ref, answer, at), commitmentRef: r.id }, 'strong', at, raw)
    }
    const answer = await call(send, azureDeploymentRequest(token, ref))
    return finish({ ...azureDeploymentSnapshot(ref, answer), commitmentRef: r.id }, 'strong', at, raw)
  }

  return {
    async poll(commitmentRef, secretName) {
      const at = now()
      if (!UUID.test(commitmentRef)) return notFound(commitmentRef, at, 'not_a_commitment_id', secretName)
      const r = await read(commitmentRef)
      if (!r) return notFound(commitmentRef, at, 'not_in_register', secretName)
      const route = routeOf(r)
      if (route.via === 'refuse') return notFound(r.id, at, route.reason, secretName)
      if (route.via === 'register') return fromRegister(r, at, secretName)
      return fromProvider(r, route.kind, route.ref, at, secretName)
    },

    async arm() {
      throw new AdapterNotBuiltError('ADAPTER_ATTESTATION', 'real (arm is the mock\'s test knob; a real provider is not armed)')
    },
  }
}

/** For tests: a record's remaining as the reading carries it. */
export const remainingOf = (r: RealAttestationReading): string | null => (r.remaining ? dec(r.remaining).toDP(6).toString() : null)
