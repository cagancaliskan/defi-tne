/* The three keyless connectors — Azure (Entra consent), AWS (a role with an ExternalId), GCP (Workload Identity
   Federation) — Round 4 · Part 3 · Stage A, lane L10; deviation 3; CONNECT LIST rows 27–29. Request shapes against the
   allowlist, the honest probe (`writeCapable: 'unknown'`, `scopesVerified: false`), the mappings, and the refusals by
   name: no grant of the right mode, no T&E identity in the environment, the stage-A send. Pure. */
import { describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import {
  arnRegion, awsAssumeRoleRequest, awsCostRequest, awsRowsOf, awsUsageClass, awsUsageModel, bedrockThroughputRequest, connectorIdentity,
  connectorIdentityRequest, connectorOwnCredentials, createAwsConnector, type AwsSigning,
} from '@/adapters/real/connectors/aws'
import {
  azureCostRequest, azureMeterClass, azureRowsOf, azureTokenRequest, azureTokensPerUnit, createAzureConnector,
} from '@/adapters/real/connectors/azure'
import {
  bigQueryRecords, createGcpConnector, exportTable, gcpExchangeRequest, gcpIdentity, gcpImpersonateRequest, gcpQueryRequest, gcpRowsOf, gcpUsageSql,
} from '@/adapters/real/connectors/gcp'
import { ConnectionMissingError } from '@/adapters/real/connectors/shared'
import { egressRefusal } from '@/adapters/shared/http'
import type { ProviderConnection } from '@/adapters/types'
import { scriptedSend, TODAY } from './_fakes'

const STAGING = { APP_ENV: 'staging' }
const allowed = (r: { vendor: string; method: 'GET' | 'POST'; url: string; headers?: Record<string, string>; body?: string }) =>
  egressRefusal(r.vendor, r.method, r.url, STAGING, { headers: r.headers, body: r.body })

const ENTRA: ProviderConnection = { mode: 'entra_consent', tenantId: '11111111-2222-4333-8444-555555555555', subscriptionIds: ['aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'] }
const ROLE: ProviderConnection = { mode: 'aws_role', roleArn: 'arn:aws:iam::123456789012:role/te-connector', externalId: 'te-ext-0123456789' }
const EXPORT: ProviderConnection = { mode: 'gcp_wif', projectId: 'acme-billing', datasetId: 'billing_export', tableId: 'gcp_billing_export_resource_v1_0A1B2C' }
const AZ_ENV = { AZURE_CONNECTOR_CLIENT_ID: 'te-app-id', AZURE_CONNECTOR_CLIENT_SECRET: 'te-app-secret-value' }
const GCP_ENV = {
  GCP_WORKLOAD_IDENTITY_PROVIDER: 'projects/123456789/locations/global/workloadIdentityPools/te-pool/providers/vercel',
  GCP_CONNECTOR_SERVICE_ACCOUNT: 'te-connector@te-platform.iam.gserviceaccount.com',
  GCP_BILLING_QUERY_PROJECT: 'te-platform',
}

describe('azure — Entra consent, Cost Management, reservations', () => {
  it('signs in as T&E\'s app INTO the customer\'s directory; the cost query is a POST read on the allowlist', () => {
    const t = azureTokenRequest(ENTRA.mode === 'entra_consent' ? ENTRA.tenantId : '', { clientId: 'id', clientSecret: 'sec' })
    expect(new URL(t.url).pathname).toBe('/11111111-2222-4333-8444-555555555555/oauth2/v2.0/token')
    expect(Object.fromEntries(new URLSearchParams(t.body))).toEqual({ client_id: 'id', client_secret: 'sec', scope: 'https://management.azure.com/.default', grant_type: 'client_credentials' })
    const c = azureCostRequest('tok', 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', { from: '2026-10-01', to: '2026-10-02' })
    expect(c.headers.authorization).toBe('Bearer tok')
    expect(JSON.parse(c.body!)).toMatchObject({ type: 'ActualCost', timeframe: 'Custom', timePeriod: { from: '2026-10-01T00:00:00Z', to: '2026-10-02T23:59:59Z' }, dataset: { granularity: 'Daily' } })
    for (const r of [t, c]) expect(allowed(r)).toBeNull()
    // the nextLink (a $skiptoken on the same path) stays on the allowlist
    expect(allowed(azureCostRequest('tok', 'x', { from: '2026-10-01', to: '2026-10-01' }, 'https://management.azure.com/subscriptions/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/providers/Microsoft.CostManagement/query?api-version=2023-11-01&$skiptoken=abc'))).toBeNull()
  })

  it('names a class only from the meter, tokens only from a token unit; everything else is usd with no class', () => {
    expect(azureMeterClass('gpt-4o-0806-Inp-glbl 1K Tokens')).toBe('input_uncached')
    expect(azureMeterClass('gpt 4o 0806 Outp glbl Tokens')).toBe('output_visible')
    expect(azureMeterClass('gpt-4o cached Inp Tokens')).toBe('input_cache_read')
    expect(azureMeterClass('Provisioned Managed Unit')).toBeNull()
    expect(azureTokensPerUnit('1K')).toBe(1000)
    expect(azureTokensPerUnit('1M Tokens')).toBe(1_000_000)
    expect(azureTokensPerUnit('1 Hour')).toBeNull()
    const page = { properties: {
      columns: [{ name: 'Cost' }, { name: 'UsageQuantity' }, { name: 'UsageDate' }, { name: 'MeterSubCategory' }, { name: 'Meter' }, { name: 'UnitOfMeasure' }, { name: 'ResourceId' }, { name: 'Currency' }],
      rows: [
        [1.25, 500, 20261001, 'Azure OpenAI', 'gpt-4o-0806-Inp-glbl', '1K', '/subscriptions/x/rg/acct', 'USD'],
        [240, 24, 20261001, 'Azure OpenAI', 'Provisioned Managed Unit', '1 Hour', '/subscriptions/x/rg/acct', 'USD'],
      ],
    } }
    const rows = azureRowsOf([page], 'sub-1')
    expect(rows.map((r) => [r.billingClass, r.quantityUnit, r.quantity.toString(), r.cost.toString(), r.occurredAt])).toEqual([
      ['input_uncached', 'token', '500000', '1.25', '2026-10-01T00:00:00Z'],
      [null, 'usd', '240', '240', '2026-10-01T00:00:00Z'],
    ])
    expect(rows[0]!.provider).toBe('azure_foundry')
  })

  it('the probe signs in, runs one day of cost and lists reservations; it cannot see other roles', async () => {
    const { send, sent } = scriptedSend([{ json: { access_token: 'tok' } }, { json: { properties: { columns: [], rows: [] } } }, { status: 403, json: {} }])
    const c = createAzureConnector({ env: AZ_ENV, today: TODAY, send })
    expect(await c.probeScopes('', ENTRA)).toEqual({ scopes: ['cost_management.reader'], writeCapable: 'unknown', requestPathKey: false, scopesVerified: false })
    expect(sent).toHaveLength(3)
  })

  it('refuses by name: no Entra grant on the account, no T&E app in the environment, the stage-A send', async () => {
    await expect(createAzureConnector({ env: AZ_ENV, today: TODAY, send: scriptedSend([]).send }).fetchWindow('', '2026-10-01', '2026-10-01', null)).rejects.toBeInstanceOf(ConnectionMissingError)
    await expect(createAzureConnector({ env: {}, today: TODAY, send: scriptedSend([]).send }).fetchWindow('', '2026-10-01', '2026-10-01', ENTRA)).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(createAzureConnector({ env: AZ_ENV, today: TODAY }).fetchWindow('', '2026-10-01', '2026-10-01', ENTRA)).rejects.toBeInstanceOf(AdapterNotBuiltError)
  })
})

const SIGNING: AwsSigning = {
  own: async () => ({ accessKeyId: 'ASIATEOWN', secretAccessKey: 'own-secret', sessionToken: 'own-session' }),
  now: () => new Date('2026-10-12T09:00:00Z'),
}
const STS_OK = `<AssumeRoleResponse><AssumeRoleResult><Credentials><AccessKeyId>ASIACUSTOMER</AccessKeyId><SecretAccessKey>cust-secret</SecretAccessKey><SessionToken>cust-session</SessionToken><Expiration>2026-10-12T09:15:00Z</Expiration></Credentials></AssumeRoleResult></AssumeRoleResponse>`

const AWS_ENV = { AWS_CONNECTOR_ROLE_ARN: 'arn:aws:iam::210987654321:role/te-connector-identity', AWS_REGION: 'eu-central-1' }
const WEB_IDENTITY_OK = `<AssumeRoleWithWebIdentityResponse><AssumeRoleWithWebIdentityResult><Credentials><AccessKeyId>ASIATEOWN</AccessKeyId><SecretAccessKey>own-secret</SecretAccessKey><SessionToken>own-session</SessionToken><Expiration>2026-10-12T09:15:00Z</Expiration></Credentials></AssumeRoleWithWebIdentityResult></AssumeRoleWithWebIdentityResponse>`

describe('aws — T&E\'s own connector identity (AWS_CONNECTOR_ROLE_ARN through Vercel OIDC)', () => {
  it('is the connector role, never the storage role: an unsigned AssumeRoleWithWebIdentity on the allowlist, named by the variable', () => {
    expect(connectorIdentity(AWS_ENV)).toEqual({ roleArn: AWS_ENV.AWS_CONNECTOR_ROLE_ARN, region: 'eu-central-1' })
    expect(() => connectorIdentity({ AWS_ROLE_ARN: 'arn:aws:iam::1:role/storage', AWS_REGION: 'eu-central-1' })).toThrow(AdapterNotBuiltError)
    const r = connectorIdentityRequest(connectorIdentity(AWS_ENV), 'oidc.jwt')
    expect(r.url).toBe('https://sts.eu-central-1.amazonaws.com/')
    expect(allowed(r)).toBeNull()
    expect(r.headers.authorization).toBeUndefined()
    expect(Object.fromEntries(new URLSearchParams(r.body))).toMatchObject({ Action: 'AssumeRoleWithWebIdentity', RoleArn: AWS_ENV.AWS_CONNECTOR_ROLE_ARN, WebIdentityToken: 'oidc.jwt', RoleSessionName: 'te-connector' })
  })

  it('asks STS once and keeps the answer until five minutes before it expires; no token or a refusal is an error by name', async () => {
    let at = new Date('2026-10-12T09:00:00Z')
    const { send, sent } = scriptedSend([{ text: WEB_IDENTITY_OK }, { text: WEB_IDENTITY_OK.replace('ASIATEOWN', 'ASIATEOWN2') }])
    const own = connectorOwnCredentials(send, AWS_ENV, { now: () => at, oidcToken: () => 'oidc.jwt' })
    expect((await own()).accessKeyId).toBe('ASIATEOWN')
    at = new Date('2026-10-12T09:09:00Z')
    expect((await own()).accessKeyId).toBe('ASIATEOWN')
    at = new Date('2026-10-12T09:10:30Z')
    expect((await own()).accessKeyId).toBe('ASIATEOWN2')
    expect(sent).toHaveLength(2)
    await expect(connectorOwnCredentials(scriptedSend([]).send, AWS_ENV, { oidcToken: () => null })()).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(connectorOwnCredentials(scriptedSend([{ status: 403, text: '<Error/>' }]).send, AWS_ENV, { oidcToken: () => 'oidc.jwt' })()).rejects.toMatchObject({ status: 403 })
  })

  it('the connector with no signing injected: the identity exchange, then the customer\'s AssumeRole signed by it', async () => {
    const { send, sent } = scriptedSend([{ text: WEB_IDENTITY_OK }, { text: STS_OK }, { json: { ResultsByTime: [] } }])
    const w = await createAwsConnector({ env: { ...AWS_ENV, VERCEL_OIDC_TOKEN: 'oidc.jwt' }, today: TODAY, send }).fetchWindow('', '2026-10-01', '2026-10-01', ROLE)
    expect(w.rows).toEqual([])
    expect(Object.fromEntries(new URLSearchParams(sent[0]!.body)).Action).toBe('AssumeRoleWithWebIdentity')
    expect(sent[1]!.headers.authorization).toContain('Credential=ASIATEOWN/')
    expect(Object.fromEntries(new URLSearchParams(sent[1]!.body))).toMatchObject({ Action: 'AssumeRole', ExternalId: 'te-ext-0123456789' })
    expect(sent[2]!.headers.authorization).toContain('Credential=ASIACUSTOMER/')
  })
})

describe('aws — the quick-create role, Cost Explorer, Bedrock provisioned throughput', () => {
  it('assumes the customer\'s role with T&E\'s own credentials and the ExternalId, SigV4-signed (sts, us-east-1)', () => {
    const r = awsAssumeRoleRequest(ROLE as Extract<ProviderConnection, { mode: 'aws_role' }>, { accessKeyId: 'ASIATEOWN', secretAccessKey: 's', sessionToken: 't' }, new Date('2026-10-12T09:00:00Z'))
    expect(allowed(r)).toBeNull()
    expect(Object.fromEntries(new URLSearchParams(r.body))).toMatchObject({ Action: 'AssumeRole', RoleArn: 'arn:aws:iam::123456789012:role/te-connector', ExternalId: 'te-ext-0123456789', DurationSeconds: '900' })
    expect(r.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=ASIATEOWN\/20261012\/us-east-1\/sts\/aws4_request, SignedHeaders=content-type;host;x-amz-date;x-amz-security-token, Signature=[0-9a-f]{64}$/)
    expect(r.headers['x-amz-security-token']).toBe('t')
  })

  it('Cost Explorer is a signed JSON RPC read: DAILY, Bedrock only, by usage type', () => {
    const r = awsCostRequest({ accessKeyId: 'ASIACUSTOMER', secretAccessKey: 's', sessionToken: 't' }, new Date('2026-10-12T09:00:00Z'), { from: '2026-10-01', to: '2026-10-02' })
    expect(allowed(r)).toBeNull()
    expect(r.headers['x-amz-target']).toBe('AWSInsightsIndexService.GetCostAndUsage')
    expect(JSON.parse(r.body!)).toMatchObject({ TimePeriod: { Start: '2026-10-01', End: '2026-10-03' }, Granularity: 'DAILY', Filter: { Dimensions: { Key: 'SERVICE', Values: ['Amazon Bedrock'] } } })
    expect(r.headers.authorization).toContain('/us-east-1/ce/aws4_request')
  })

  it('GetProvisionedModelThroughput takes the ARN as one encoded label, on the region\'s host, inside the allowlist', () => {
    const arn = 'arn:aws:bedrock:eu-central-1:123456789012:provisioned-model/abc123def'
    expect(arnRegion(arn)).toBe('eu-central-1')
    const r = bedrockThroughputRequest(arn, { accessKeyId: 'A', secretAccessKey: 's' }, new Date('2026-10-12T09:00:00Z'))
    expect(r.url).toBe('https://bedrock.eu-central-1.amazonaws.com/provisioned-model-throughput/arn%3Aaws%3Abedrock%3Aeu-central-1%3A123456789012%3Aprovisioned-model%2Fabc123def')
    expect(allowed(r)).toBeNull()
    // a region the allowlist does not name is refused before the network
    const far = bedrockThroughputRequest('arn:aws:bedrock:ap-south-1:123456789012:provisioned-model/abc', { accessKeyId: 'A', secretAccessKey: 's' }, new Date('2026-10-12T09:00:00Z'))
    expect(allowed(far)?.reason).toBe('host')
  })

  it('the allowlist pins the AWS action: STS may only assume a role, Cost Explorer may only read cost and usage, Bedrock takes no POST', () => {
    const sts = 'https://sts.amazonaws.com/'
    const form = (action: string) => ({ headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ Action: action, Version: '2011-06-15' }).toString() })
    for (const ok of ['AssumeRole', 'AssumeRoleWithWebIdentity']) expect(egressRefusal('aws', 'POST', sts, STAGING, form(ok))).toBeNull()
    for (const bad of ['GetCallerIdentity', 'CreateRole', 'AttachRolePolicy', 'GetSessionToken']) {
      expect(egressRefusal('aws', 'POST', sts, STAGING, form(bad))?.reason).toBe('path')
    }
    // a request that does not say what it asks for is refused too: the pin cannot be skipped by omission
    expect(egressRefusal('aws', 'POST', sts, STAGING)?.reason).toBe('path')

    const ce = 'https://ce.us-east-1.amazonaws.com/'
    const target = (t: string) => ({ headers: { 'content-type': 'application/x-amz-json-1.1', 'X-Amz-Target': t }, body: '{}' })
    expect(egressRefusal('aws', 'POST', ce, STAGING, target('AWSInsightsIndexService.GetCostAndUsage'))).toBeNull()
    for (const bad of ['AWSInsightsIndexService.CreateAnomalyMonitor', 'AWSInsightsIndexService.UpdateCostAllocationTagsStatus', 'AWSInsightsIndexService.DeleteAnomalyMonitor']) {
      expect(egressRefusal('aws', 'POST', ce, STAGING, target(bad))?.reason).toBe('path')
    }
    expect(egressRefusal('aws', 'POST', ce, STAGING)?.reason).toBe('path')

    expect(egressRefusal('aws', 'POST', 'https://bedrock.us-east-1.amazonaws.com/', STAGING, form('AssumeRole'))?.reason).toBe('path')
  })

  it('maps a usage type to its model and side; no side → usd with no class', () => {
    expect(awsUsageClass('USE1-Claude3.5Sonnet-input-tokens')).toBe('input_uncached')
    expect(awsUsageClass('USE1-Claude3.5Sonnet-output-tokens')).toBe('output_visible')
    expect(awsUsageClass('EUC1-ProvisionedThroughput-ModelUnits')).toBeNull()
    expect(awsUsageModel('USE1-Claude3.5Sonnet-input-tokens')).toBe('Claude3.5Sonnet')
    const rows = awsRowsOf([{ ResultsByTime: [{ TimePeriod: { Start: '2026-10-01', End: '2026-10-02' }, Groups: [
      { Keys: ['USE1-Claude3.5Sonnet-input-tokens'], Metrics: { UnblendedCost: { Amount: '3.0', Unit: 'USD' }, UsageQuantity: { Amount: '1000000', Unit: 'N/A' } } },
      { Keys: ['EUC1-ProvisionedThroughput-ModelUnits'], Metrics: { UnblendedCost: { Amount: '2400', Unit: 'USD' }, UsageQuantity: { Amount: '24', Unit: 'N/A' } } },
    ] }] }], '123456789012')
    expect(rows.map((r) => [r.provider, r.model, r.billingClass, r.quantityUnit, r.quantity.toString(), r.cost.toString()])).toEqual([
      ['aws_bedrock', 'Claude3.5Sonnet', 'input_uncached', 'token', '1000000', '3'],
      ['aws_bedrock', 'ProvisionedThroughput-ModelUnits', null, 'usd', '2400', '2400'],
    ])
  })

  it('the probe: the trust, Cost Explorer and the Bedrock list — writeCapable unknown; the stage-A send refuses', async () => {
    const { send, sent } = scriptedSend([{ text: STS_OK }, { json: { ResultsByTime: [] } }, { json: { provisionedModelSummaries: [] } }])
    expect(await createAwsConnector({ today: TODAY, send, signing: SIGNING }).probeScopes('', ROLE)).toEqual({
      scopes: ['ce:GetCostAndUsage', 'bedrock:ListProvisionedModelThroughputs'], writeCapable: 'unknown', requestPathKey: false, scopesVerified: false,
    })
    // the reads after the assume are signed with the CUSTOMER's assumed credentials, never T&E's own
    expect(sent[1]!.headers.authorization).toContain('Credential=ASIACUSTOMER/')
    expect(sent[1]!.headers['x-amz-security-token']).toBe('cust-session')
    await expect(createAwsConnector({ today: TODAY, signing: SIGNING }).probeScopes('', ROLE)).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(createAwsConnector({ today: TODAY, send, signing: SIGNING }).probeScopes('', ENTRA)).rejects.toBeInstanceOf(ConnectionMissingError)
  })
})

describe('gcp — Workload Identity Federation and the billing export', () => {
  it('reads T&E\'s federation facts from the environment, refusing a missing or malformed one by name', () => {
    expect(gcpIdentity(GCP_ENV)).toEqual({ provider: GCP_ENV.GCP_WORKLOAD_IDENTITY_PROVIDER, serviceAccount: GCP_ENV.GCP_CONNECTOR_SERVICE_ACCOUNT, queryProject: 'te-platform' })
    expect(() => gcpIdentity({})).toThrow(AdapterNotBuiltError)
    expect(() => gcpIdentity({ ...GCP_ENV, GCP_CONNECTOR_SERVICE_ACCOUNT: 'someone@gmail.com' })).toThrow(AdapterNotBuiltError)
  })

  it('exchanges the OIDC token, impersonates the connector account read-only, queries in T&E\'s project — all on the allowlist', () => {
    const x = gcpExchangeRequest(GCP_ENV.GCP_WORKLOAD_IDENTITY_PROVIDER, 'oidc.jwt')
    expect(JSON.parse(x.body!)).toMatchObject({ audience: `//iam.googleapis.com/${GCP_ENV.GCP_WORKLOAD_IDENTITY_PROVIDER}`, subjectToken: 'oidc.jwt', subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt' })
    const i = gcpImpersonateRequest(GCP_ENV.GCP_CONNECTOR_SERVICE_ACCOUNT, 'fed')
    expect(JSON.parse(i.body!)).toEqual({ scope: ['https://www.googleapis.com/auth/bigquery.readonly'], lifetime: '900s' })
    const q = gcpQueryRequest('te-platform', 'tok', gcpUsageSql(exportTable(EXPORT as Extract<ProviderConnection, { mode: 'gcp_wif' }>)), { from: '2026-10-01', to: '2026-10-02' })
    const body = JSON.parse(q.body!) as { query: string; parameterMode: string; queryParameters: unknown[]; useLegacySql: boolean }
    expect(body).toMatchObject({ parameterMode: 'NAMED', useLegacySql: false })
    expect(body.query).toContain('FROM `acme-billing.billing_export.gcp_billing_export_resource_v1_0A1B2C`')
    expect(body.query).toContain("service.description = 'Vertex AI'")
    expect(body.queryParameters).toEqual([
      { name: 'from', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-10-01' } },
      { name: 'to', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-10-02' } },
    ])
    for (const r of [x, i, q]) expect(allowed(r)).toBeNull()
  })

  it('refuses a table name that is not a BigQuery identifier (it is written into the SQL)', () => {
    expect(() => exportTable({ mode: 'gcp_wif', projectId: 'acme-billing', datasetId: 'x`; DROP', tableId: 't' })).toThrow(TypeError)
  })

  it('maps the export\'s rows: a SKU side with a countable unit is tokens, everything else is usd with no class', () => {
    const page = {
      jobComplete: true,
      schema: { fields: [{ name: 'day' }, { name: 'sku_id' }, { name: 'sku' }, { name: 'project' }, { name: 'unit' }, { name: 'currency' }, { name: 'quantity' }, { name: 'cost' }] },
      rows: [
        { f: [{ v: '2026-10-01' }, { v: 'AB-12' }, { v: 'Gemini 2.5 Pro Input Text' }, { v: 'acme-ai' }, { v: 'count' }, { v: 'USD' }, { v: '2000000' }, { v: '2.5' }] },
        { f: [{ v: '2026-10-01' }, { v: 'CD-34' }, { v: 'Vertex AI Online Prediction' }, { v: 'acme-ai' }, { v: 'hour' }, { v: 'USD' }, { v: '24' }, { v: '9.6' }] },
      ],
    }
    expect(bigQueryRecords(page)[0]).toMatchObject({ day: '2026-10-01', sku: 'Gemini 2.5 Pro Input Text' })
    const rows = gcpRowsOf([page], EXPORT as Extract<ProviderConnection, { mode: 'gcp_wif' }>)
    expect(rows.map((r) => [r.provider, r.billingClass, r.quantityUnit, r.quantity.toString(), r.cost.toString()])).toEqual([
      ['google_vertex', 'input_uncached', 'token', '2000000', '2.5'],
      ['google_vertex', null, 'usd', '9.6', '9.6'],
    ])
  })

  it('fetchWindow: the exchange, the impersonation, the paged query and the export\'s first partition (no backfill)', async () => {
    const page = (rows: unknown[], token?: string) => ({ jobComplete: true, jobReference: { jobId: 'job_1', location: 'EU' }, ...(token ? { pageToken: token } : {}), schema: { fields: [{ name: 'day' }, { name: 'cost' }, { name: 'sku' }, { name: 'unit' }, { name: 'quantity' }] }, rows })
    const { send, sent } = scriptedSend([
      { json: { access_token: 'fed' } },
      { json: { accessToken: 'bq', expireTime: '2026-10-12T09:15:00Z' } },
      { json: page([{ f: [{ v: '2026-10-01' }, { v: '1.5' }, { v: 'Gemini Output Text' }, { v: 'count' }, { v: '100' }] }], 'p2') },
      { json: page([]) },
      { json: { jobComplete: true, schema: { fields: [{ name: 'earliest' }] }, rows: [{ f: [{ v: '2026-08-20' }] }] } },
    ])
    const w = await createGcpConnector({ env: GCP_ENV, today: TODAY, send, oidcToken: () => 'oidc.jwt' }).fetchWindow('', '2026-10-01', '2026-10-01', EXPORT)
    expect(w.earliestAvailable).toBe('2026-08-20')
    expect(w.rows).toHaveLength(1)
    expect(w.rows[0]!.billingClass).toBe('output_visible')
    expect(sent[3]!.method).toBe('GET')
    expect(new URL(sent[3]!.url).searchParams.get('pageToken')).toBe('p2')
    await expect(createGcpConnector({ env: GCP_ENV, today: TODAY, oidcToken: () => 'oidc.jwt' }).fetchWindow('', '2026-10-01', '2026-10-01', EXPORT)).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(createGcpConnector({ env: GCP_ENV, today: TODAY, send: scriptedSend([]).send, oidcToken: () => null }).probeScopes('', EXPORT)).rejects.toBeInstanceOf(AdapterNotBuiltError)
  })
})
