/* The AWS connector and the Bedrock attestation read (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST rows 28 and 31;
   plan "PART 3": "AWS quick-create role with ExternalId → Cost Explorer + Bedrock provisioned throughput"; deviation 3).

   KEYLESS FOR THE CUSTOMER. The customer runs T&E's CloudFormation quick-create, which makes an IAM role in ITS account
   that trusts T&E's CONNECTOR role under an ExternalId, with `ce:GetCostAndUsage` and the two Bedrock provisioned-
   throughput reads. The account row keeps `{mode: 'aws_role', roleArn, externalId}` (0211); the ExternalId is a
   confused-deputy guard AWS documents as not secret. T&E itself holds no access key either: its connector identity is
   `AWS_CONNECTOR_ROLE_ARN` — a role of T&E's own that may do nothing but AssumeRole into customers' roles — reached with
   the deployment's Vercel OIDC token (STS AssumeRoleWithWebIdentity, unsigned: the token is the proof; the same door as
   adapters/real/aws/credentials.ts, lane L7, which serves the STORAGE role `AWS_ROLE_ARN`; the two roles are kept apart
   so the principal a customer trusts can touch no bucket, key or archive of T&E's). With the connector role's credentials
   it calls STS AssumeRole on the customer's role. Every signed request is SigV4 by adapters/real/aws/sigv4.ts on the WALL
   clock (AWS checks its own clock).

   THE CALLS (adapters/shared/http.ts `aws`):
     identity POST sts.<AWS_REGION>.amazonaws.com/  Action=AssumeRoleWithWebIdentity, RoleArn=AWS_CONNECTOR_ROLE_ARN,
              WebIdentityToken — unsigned; cached in the connector until five minutes before expiry
     assume   POST sts.amazonaws.com/  Action=AssumeRole, RoleArn, ExternalId, RoleSessionName, DurationSeconds=900
              — signed with the connector role's credentials (service sts, us-east-1)
     cost     POST ce.us-east-1.amazonaws.com/  X-Amz-Target AWSInsightsIndexService.GetCostAndUsage — a read by
              contract (JSON RPC): DAILY, UnblendedCost + UsageQuantity, SERVICE = Amazon Bedrock, grouped by USAGE_TYPE;
              paged by NextPageToken — signed with the ASSUMED role's credentials (service ce, us-east-1)
     throughput GET bedrock.<region>.amazonaws.com/provisioned-model-throughput/<ARN, percent-encoded>
              (GetProvisionedModelThroughput — the attestation, strong) and /provisioned-model-throughputs (the probe)

   HONEST ROWS. A Cost Explorer usage type (`USE1-Claude3.5Sonnet-input-tokens`) carries a side only when it says
   input/output tokens; the quantity is the usage quantity in tokens only then (Bedrock reports per 1,000 tokens in some
   usage types — first draft: the usage type's own `-tokens` suffix means a token count). Everything else is the cost in
   `usd` with a null class. No stated invoice (Cost Explorer is what is ingested).

   HONEST PROBE. Assuming the role proves the trust; one day of Cost Explorer proves `ce:GetCostAndUsage`; listing the
   provisioned throughputs proves the Bedrock read. What else the customer's role allows is not visible from here
   without IAM reads (not on the allowlist): `writeCapable: 'unknown'`, `scopesVerified: false`. The quick-create
   template T&E publishes grants exactly these reads; stage H records it.

   STAGE A. Requests and mappings are unit-tested (tests/unit/connectors/keyless-connectors.test.ts) and replayed from
   SYNTHETIC fixtures (tests/contract/aws/); the send is `notBuiltSend` until stage H (F24). First drafts to confirm then:
   the usage-type spellings, Bedrock's per-1K units, the Bedrock regions the allowlist names, and the `status` values. */
import { AdapterNotBuiltError, VendorHttpError } from '@/adapters/errors'
import { assumeRoleRequest, parseAssumeRoleResponse, signingNow, vercelOidcToken } from '@/adapters/real/aws/credentials'
import { sha256Hex, signRequest, type AwsCredentials } from '@/adapters/real/aws/sigv4'
import { addDaysToIsoDate } from '@/adapters/shared/time'
import type { AttestationSnapshot, CanonicalRow, FetchWindow, IsoDate, ProbeResult, ProviderConnection, ProviderConnector } from '@/adapters/types'
import type { BillingClass } from '@/domain/enums'
import { arr, call, connectionOf, nextDay, notBuiltSend, num, obj, str, type ConnectorRequest, type ConnectorSend } from './shared'

type Env = Readonly<Record<string, string | undefined>>
type AwsRole = Extract<ProviderConnection, { mode: 'aws_role' }>

export const STS_URL = 'https://sts.amazonaws.com/'
export const CE_URL = 'https://ce.us-east-1.amazonaws.com/'
export const BEDROCK_SERVICE = 'Amazon Bedrock'
const MAX_PAGES = 50

/** What signs a request: the credentials, the instant (the wall clock), and nothing else. Injected for tests. */
export interface AwsSigning {
  /** T&E's own connector credentials (`AWS_CONNECTOR_ROLE_ARN` through Vercel OIDC). */
  own(): Promise<AwsCredentials>
  now(): Date
}

/** The connector role and the STS region, or a refusal naming the missing variable (never a value). */
export function connectorIdentity(env: Env): { roleArn: string; region: string } {
  const roleArn = (env.AWS_CONNECTOR_ROLE_ARN ?? '').trim()
  const region = (env.AWS_REGION ?? '').trim()
  if (!roleArn || !region) throw new AdapterNotBuiltError('AWS_CONNECTOR_ROLE_ARN', 'unset (T&E\'s own connector role, assumed through Vercel OIDC; F24)')
  return { roleArn, region }
}

/** The unsigned AssumeRoleWithWebIdentity for T&E's connector role (pure; the token is the proof). */
export function connectorIdentityRequest(id: { roleArn: string; region: string }, token: string): ConnectorRequest {
  const req = assumeRoleRequest({ region: id.region, roleArn: id.roleArn, token, sessionName: 'te-connector' })
  return { vendor: 'aws', method: 'POST', url: req.url, headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8', accept: 'application/xml' }, body: req.body.toString() }
}

const REFRESH_MARGIN_MS = 5 * 60_000

/** T&E's connector credentials for this connector: `AWS_CONNECTOR_ROLE_ARN` assumed with the deployment's OIDC token
 *  through the same send as every other call (the stage-A stub, a test's script, stage H's `vendorSend`), cached until
 *  five minutes before STS's expiry on the wall clock. Never the storage role, never a key from the environment. */
export function connectorOwnCredentials(send: ConnectorSend, env: Env, deps: { now?: () => Date; oidcToken?: () => string | null } = {}): () => Promise<AwsCredentials> {
  const now = deps.now ?? signingNow
  const oidc = deps.oidcToken ?? (() => vercelOidcToken(env))
  let cached: { creds: AwsCredentials; refreshAfterMs: number } | null = null
  return async () => {
    const id = connectorIdentity(env)
    const nowMs = now().getTime()
    if (cached && nowMs < cached.refreshAfterMs) return cached.creds
    const token = oidc()
    if (!token) throw new AdapterNotBuiltError('AWS_CONNECTOR_ROLE_ARN', 'no Vercel OIDC token in this process (deployments and `vercel env pull` provide one)')
    const res = await send(connectorIdentityRequest(id, token))
    if (res.status !== 200) throw new VendorHttpError('aws', res.status, res.requestId, res.status === 429 || res.status >= 500)
    const c = parseAssumeRoleResponse(res.text)
    const expiresMs = Date.parse(c.expiration)
    cached = {
      creds: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, sessionToken: c.sessionToken },
      refreshAfterMs: (Number.isFinite(expiresMs) ? expiresMs : nowMs + 2 * REFRESH_MARGIN_MS) - REFRESH_MARGIN_MS,
    }
    return cached.creds
  }
}

export const defaultSigning = (env: Env, send: ConnectorSend): AwsSigning => ({ own: connectorOwnCredentials(send, env), now: signingNow })

// ── the requests (pure: a signing instant and credentials in, headers out) ────────────────────────────────────────

function signed(vendor: 'aws', method: 'GET' | 'POST', url: string, base: Record<string, string>, body: string, region: string, service: string, creds: AwsCredentials, now: Date): ConnectorRequest {
  const headers = signRequest({ method, url, headers: base, payloadSha256: sha256Hex(body), region, service, credentials: creds, now })
  return { vendor, method, url, headers, ...(method === 'POST' ? { body } : {}) }
}

export function awsAssumeRoleRequest(role: AwsRole, creds: AwsCredentials, now: Date): ConnectorRequest {
  const body = new URLSearchParams({
    Action: 'AssumeRole',
    Version: '2011-06-15',
    RoleArn: role.roleArn,
    RoleSessionName: 'te-connector',
    ExternalId: role.externalId,
    DurationSeconds: '900',
  }).toString()
  return signed('aws', 'POST', STS_URL, { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8', accept: 'application/xml' }, body, 'us-east-1', 'sts', creds, now)
}

export function awsCostBody(w: { from: IsoDate; to: IsoDate; nextPageToken?: string | null }): Record<string, unknown> {
  return {
    TimePeriod: { Start: w.from, End: nextDay(w.to) },
    Granularity: 'DAILY',
    Metrics: ['UnblendedCost', 'UsageQuantity'],
    Filter: { Dimensions: { Key: 'SERVICE', Values: [BEDROCK_SERVICE] } },
    GroupBy: [{ Type: 'DIMENSION', Key: 'USAGE_TYPE' }],
    ...(w.nextPageToken ? { NextPageToken: w.nextPageToken } : {}),
  }
}

export function awsCostRequest(assumed: AwsCredentials, now: Date, w: { from: IsoDate; to: IsoDate; nextPageToken?: string | null }): ConnectorRequest {
  return signed(
    'aws', 'POST', CE_URL,
    { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'AWSInsightsIndexService.GetCostAndUsage', accept: 'application/json' },
    JSON.stringify(awsCostBody(w)), 'us-east-1', 'ce', assumed, now,
  )
}

/** The region an ARN names (`arn:aws:bedrock:<region>:…`), or null. */
export function arnRegion(arn: string): string | null {
  const m = /^arn:aws:bedrock:([a-z0-9-]+):\d{12}:provisioned-model\/[a-z0-9]+$/.exec(arn)
  return m ? m[1]! : null
}

/** GetProvisionedModelThroughput: the ARN is one path label, percent-encoded whole (`:` and `/` included). */
export function bedrockThroughputRequest(arn: string, assumed: AwsCredentials, now: Date): ConnectorRequest {
  const region = arnRegion(arn)
  if (!region) throw new TypeError(`bedrock: not a provisioned-model ARN: ${JSON.stringify(arn)}`)
  const url = `https://bedrock.${region}.amazonaws.com/provisioned-model-throughput/${encodeURIComponent(arn)}`
  return signed('aws', 'GET', url, { accept: 'application/json' }, '', region, 'bedrock', assumed, now)
}

export function bedrockListRequest(region: string, assumed: AwsCredentials, now: Date): ConnectorRequest {
  return signed('aws', 'GET', `https://bedrock.${region}.amazonaws.com/provisioned-model-throughputs?maxResults=1`, { accept: 'application/json' }, '', region, 'bedrock', assumed, now)
}

// ── the answers (pure) ────────────────────────────────────────────────────────────────────────────────────────────

/** The usage type's side, when it says one (`…-input-tokens`, `…-output-tokens`, `…-cache-read-input-tokens`). */
export function awsUsageClass(usageType: string): BillingClass | null {
  const u = usageType.toLowerCase()
  if (/cache-?read.*-tokens?$/.test(u)) return 'input_cache_read'
  if (/cache-?write.*-tokens?$/.test(u)) return 'input_cache_write_5m'
  if (/input-tokens?$/.test(u)) return 'input_uncached'
  if (/output-tokens?$/.test(u)) return 'output_visible'
  return null
}

/** `USE1-Claude3.5Sonnet-input-tokens` → `Claude3.5Sonnet` (region prefix and side suffix removed); the type itself otherwise. */
export function awsUsageModel(usageType: string): string {
  const noRegion = usageType.replace(/^[A-Z]{2,4}\d?-/, '')
  return noRegion.replace(/-(cache-?(read|write)-)?(input|output)-tokens?$/i, '') || usageType
}

export function awsRowsOf(pages: readonly unknown[], accountRef: string): CanonicalRow[] {
  const rows: CanonicalRow[] = []
  for (const page of pages) {
    for (const t of arr(obj(page).ResultsByTime)) {
      const start = str(obj(obj(t).TimePeriod).Start)
      if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) continue
      for (const g of arr(obj(t).Groups)) {
        const usageType = str(arr(obj(g).Keys)[0]) ?? 'unattributed'
        const metrics = obj(obj(g).Metrics)
        const costM = obj(metrics.UnblendedCost)
        const cost = num(costM.Amount)
        if (cost === null) continue
        const qty = num(obj(metrics.UsageQuantity).Amount)
        const cls = awsUsageClass(usageType)
        const tokens = cls && qty !== null && !qty.isNegative() ? qty : null
        rows.push({
          provider: 'aws_bedrock',
          model: awsUsageModel(usageType),
          billingClass: tokens ? cls : null,
          quantity: tokens ?? cost,
          quantityUnit: tokens ? 'token' : 'usd',
          cost,
          currency: (str(costM.Unit) ?? 'USD').toUpperCase(),
          occurredAt: `${start}T00:00:00Z`,
          sourceLineId: `aws:${accountRef}:${start}:${usageType}`,
          dimensions: { usage_type: usageType },
        })
      }
    }
  }
  return rows
}

/** GetProvisionedModelThroughput → the attestation's facts. `asOf` is the business instant. */
export function bedrockThroughputSnapshot(arn: string, answer: unknown, asOf: string): Omit<AttestationSnapshot, 'polledAt' | 'hardFail'> {
  const o = obj(answer)
  const status = (str(o.status) ?? '').toLowerCase()
  const expiry = str(o.commitmentExpirationTime)
  const units = num(o.modelUnits)
  if (expiry !== null && expiry <= asOf) return { commitmentRef: arn, status: 'expired' }
  if (status === 'failed' || !status) return { commitmentRef: arn, status: 'not_found' }
  // Creating/Updating: the commitment exists and is being changed; it is the provider's own record that it is held.
  return { commitmentRef: arn, status: 'active', ...(units ? { remaining: units, remainingUnit: 'MU' } : {}) }
}

/** STS's AssumeRole answer (XML) → the assumed role's credentials. Never echoes the body. */
export function assumedCredentialsOf(xml: string): AwsCredentials {
  const c = parseAssumeRoleResponse(xml)
  return { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, sessionToken: c.sessionToken }
}

// ── the connector ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Stage A: refuse before the network. Stage H replaces this with `vendorSend` (./shared). */
const STAGE_H_SEND: ConnectorSend = notBuiltSend('ADAPTER_PROVIDERS')

export type AwsDeps = { env?: Env; today: () => IsoDate; send?: ConnectorSend; signing?: AwsSigning }

/** Assume the customer's role with T&E's own credentials. */
export async function awsAssume(send: ConnectorSend, signing: AwsSigning, role: AwsRole): Promise<AwsCredentials> {
  const res = await send(awsAssumeRoleRequest(role, await signing.own(), signing.now()))
  if (res.status !== 200) throw new VendorHttpError('aws', res.status, res.requestId, res.status === 429 || res.status >= 500)
  return assumedCredentialsOf(res.text)
}

/** The 12-digit account a role ARN lives in (the account ref the rows carry). */
export const accountOfRole = (roleArn: string): string => /^arn:aws:iam::(\d{12}):/.exec(roleArn)?.[1] ?? 'unknown'

export function createAwsConnector(deps: AwsDeps): ProviderConnector {
  const send = deps.send ?? STAGE_H_SEND
  const env = deps.env ?? process.env
  const signing = deps.signing ?? defaultSigning(env, send)

  return {
    provider: 'aws_bedrock',
    adapter: 'aws_cur_v2',

    async probeScopes(_secretName, connection) {
      const role = connectionOf(connection, 'aws_role', 'aws_cur_v2')
      const assumed = await awsAssume(send, signing, role)
      const day = addDaysToIsoDate(deps.today(), -1)
      const region = role.regions?.[0] ?? 'us-east-1'
      const scopes: string[] = []
      const tries: [string, () => ConnectorRequest][] = [
        ['ce:GetCostAndUsage', () => awsCostRequest(assumed, signing.now(), { from: day, to: day })],
        ['bedrock:ListProvisionedModelThroughputs', () => bedrockListRequest(region, assumed, signing.now())],
      ]
      for (const [scope, req] of tries) {
        try {
          await call(send, req())
          scopes.push(scope)
        } catch (e) {
          if (!(e instanceof VendorHttpError && (e.status === 401 || e.status === 403))) throw e
        }
      }
      return { scopes, writeCapable: 'unknown', requestPathKey: false, scopesVerified: false } satisfies ProbeResult
    },

    async fetchWindow(_secretName, from, to, connection): Promise<FetchWindow> {
      const role = connectionOf(connection, 'aws_role', 'aws_cur_v2')
      const assumed = await awsAssume(send, signing, role)
      const pages: unknown[] = []
      let token: string | null = null
      for (let i = 0; i < MAX_PAGES; i++) {
        const p = await call(send, awsCostRequest(assumed, signing.now(), { from, to, nextPageToken: token }))
        pages.push(p)
        token = str(p.NextPageToken)
        if (!token) break
      }
      // Cost Explorer marks the last day `Estimated` until AWS closes it; a later fetch restates it, and the ingest's
      // natural key (source line id × statement version) takes the restatement.
      return { rows: awsRowsOf(pages, accountOfRole(role.roleArn)), statementVersion: 1, earliestAvailable: null }
    },

    async statedInvoiceTotal() {
      return null
    },
  }
}
