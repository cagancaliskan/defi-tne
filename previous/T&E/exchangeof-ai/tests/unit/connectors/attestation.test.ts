/* The real attestation (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST rows 30–32; 08 §2.2, §2.5; critic A1). Which
   source answers is the honest part: a provider read surface (Azure reservation / deployment, Bedrock provisioned
   throughput) is STRONG; the register's own record is WEAK, upgraded only by a probe receipt and only for OpenAI and
   Anthropic; an instrument that has a surface but no provider reference on its commitment is `not_found` by name. The
   register read and the send are injected — no database, no network. */
import { describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { createRealAttestation, fromRegister, routeOf, type CommitmentRecord } from '@/adapters/real/attestation'
import type { AwsSigning } from '@/adapters/real/connectors/aws'
import { scriptedSend } from './_fakes'

const ID = '0b5f3c1e-7a2d-4c11-9e0f-2a6b8c4d1e01'
const AT = '2026-10-12T09:00:00.000Z'
const base: CommitmentRecord = {
  id: ID, provider: 'openai', instrument: 'openai_gc', amount: '50000.000000', endsOn: '2027-06-30', committedRate: null, committedRateUnit: null,
  providerRef: null, providerKind: null, connection: null, hasReceipt: false,
}
const SIGNING: AwsSigning = { own: async () => ({ accessKeyId: 'ASIATEOWN', secretAccessKey: 's', sessionToken: 't' }), now: () => new Date('2026-10-12T09:00:00Z') }
const STS_OK = '<AssumeRoleResponse><AssumeRoleResult><Credentials><AccessKeyId>ASIACUSTOMER</AccessKeyId><SecretAccessKey>c</SecretAccessKey><SessionToken>cs</SessionToken><Expiration>2026-10-12T09:15:00Z</Expiration></Credentials></AssumeRoleResult></AssumeRoleResponse>'
const AZ_ENV = { AZURE_CONNECTOR_CLIENT_ID: 'te-app-id', AZURE_CONNECTOR_CLIENT_SECRET: 'te-app-secret-value' }

describe('the route a commitment is attested by', () => {
  it('a strong provider reference goes to the provider; a surface instrument without one is refused by name; the rest read the register', () => {
    expect(routeOf({ ...base, provider: 'azure_foundry', instrument: 'azure_ptu', providerKind: 'azure_reservation', providerRef: '/providers/Microsoft.Capacity/reservationOrders/x/reservations/y' })).toMatchObject({ via: 'provider', kind: 'azure_reservation' })
    expect(routeOf({ ...base, provider: 'aws_bedrock', instrument: 'bedrock_pt' })).toEqual({ via: 'refuse', reason: 'provider_commitment_ref_missing' })
    expect(routeOf(base)).toEqual({ via: 'register' })
    expect(routeOf({ ...base, provider: 'google_vertex', instrument: 'vertex_gsu', providerKind: 'vertex_reservation', providerRef: 'projects/p/reservations/r' })).toEqual({ via: 'register' })
  })
})

describe('the weak answer: the register\'s record', () => {
  it('OpenAI GC: active, dollars remaining, weak — and strong only with a probe receipt on file', () => {
    const weak = fromRegister(base, AT, null)
    expect(weak).toMatchObject({ commitmentRef: ID, status: 'active', strength: 'weak', result: 'ok', hardFail: false, remainingUnit: 'USD' })
    expect(weak.remaining?.toString()).toBe('50000')
    expect(weak.raw).toMatchObject({ source: 'register_record', has_probe_receipt: false })
    expect(fromRegister({ ...base, hasReceipt: true }, AT, null).strength).toBe('strong')
  })

  it('Vertex stays weak even with a receipt (no read surface confirmed); an ended commitment is expired and fails', () => {
    const vertex = { ...base, provider: 'google_vertex' as const, instrument: 'vertex_gsu' as const, amount: '1200', committedRate: '12', committedRateUnit: 'GSU-month', hasReceipt: true }
    const r = fromRegister(vertex, AT, null)
    expect(r).toMatchObject({ strength: 'weak', status: 'active', remainingUnit: 'GSU-month' })
    expect(r.remaining?.toString()).toBe('100')
    expect(fromRegister({ ...base, endsOn: '2026-10-01' }, AT, null)).toMatchObject({ status: 'expired', result: 'fail', hardFail: true })
  })
})

describe('the strong answer: the provider\'s read surface', () => {
  it('an Azure PTU reservation: sign in through the seller\'s Entra grant, read the reservation — strong, PTU remaining', async () => {
    const ref = '/providers/Microsoft.Capacity/reservationOrders/0b5f3c1e-7a2d-4c11-9e0f-2a6b8c4d1e02/reservations/0b5f3c1e-7a2d-4c11-9e0f-2a6b8c4d1e03'
    const rec: CommitmentRecord = { ...base, provider: 'azure_foundry', instrument: 'azure_ptu', providerKind: 'azure_reservation', providerRef: ref, connection: { mode: 'entra_consent', tenantId: '11111111-2222-4333-8444-555555555555', subscriptionIds: ['s'] } }
    const { send, sent } = scriptedSend([{ json: { access_token: 'tok' } }, { json: { properties: { displayProvisioningState: 'Succeeded', quantity: 100, expiryDateTime: '2027-09-30T00:00:00Z' } } }])
    const a = createRealAttestation({ env: AZ_ENV, send, read: async () => rec, now: () => AT })
    const r = await a.poll(ID, null)
    expect(r).toMatchObject({ commitmentRef: ID, status: 'active', strength: 'strong', result: 'ok', remainingUnit: 'PTU', raw: { source: 'provider', kind: 'azure_reservation' } })
    expect(r.remaining?.toString()).toBe('100')
    expect(new URL(sent[1]!.url).pathname).toBe(ref)
  })

  it('a Bedrock provisioned throughput: assume the seller\'s role, GetProvisionedModelThroughput — strong, MU remaining; expired fails', async () => {
    const arn = 'arn:aws:bedrock:us-east-1:123456789012:provisioned-model/abc123'
    const rec: CommitmentRecord = { ...base, provider: 'aws_bedrock', instrument: 'bedrock_pt', providerKind: 'bedrock_provisioned_model', providerRef: arn, connection: { mode: 'aws_role', roleArn: 'arn:aws:iam::123456789012:role/te', externalId: 'ext-123' } }
    const live = scriptedSend([{ text: STS_OK }, { json: { status: 'InService', modelUnits: 4, commitmentExpirationTime: '2027-04-01T00:00:00Z' } }])
    const r = await createRealAttestation({ send: live.send, signing: SIGNING, read: async () => rec, now: () => AT }).poll(ID, null)
    expect(r).toMatchObject({ status: 'active', strength: 'strong', remainingUnit: 'MU' })
    const gone = scriptedSend([{ text: STS_OK }, { json: { status: 'InService', modelUnits: 4, commitmentExpirationTime: '2026-10-01T00:00:00Z' } }])
    expect(await createRealAttestation({ send: gone.send, signing: SIGNING, read: async () => rec, now: () => AT }).poll(ID, null)).toMatchObject({ status: 'expired', result: 'fail' })
  })

  it('stage A: a strong read refuses before the network (ADAPTER_ATTESTATION), the weak path needs no network at all', async () => {
    const rec: CommitmentRecord = { ...base, provider: 'aws_bedrock', instrument: 'bedrock_pt', providerKind: 'bedrock_provisioned_model', providerRef: 'arn:aws:bedrock:us-east-1:123456789012:provisioned-model/abc', connection: { mode: 'aws_role', roleArn: 'arn:aws:iam::123456789012:role/te', externalId: 'ext-123' } }
    await expect(createRealAttestation({ signing: SIGNING, read: async () => rec, now: () => AT }).poll(ID, null)).rejects.toBeInstanceOf(AdapterNotBuiltError)
    expect((await createRealAttestation({ read: async () => base, now: () => AT }).poll(ID, null)).strength).toBe('weak')
  })
})

describe('not found is an answer, never an exception', () => {
  it('a ref that is not a commitment id, a commitment the register lacks, a surface instrument without a reference, a grant missing', async () => {
    const a = createRealAttestation({ read: async () => null, now: () => AT })
    expect(await a.poll('p4atest-cmt-missing', null)).toMatchObject({ status: 'not_found', result: 'fail', raw: { reason: 'not_a_commitment_id' } })
    expect(await a.poll(ID, null)).toMatchObject({ status: 'not_found', raw: { reason: 'not_in_register' } })
    const noRef = createRealAttestation({ read: async () => ({ ...base, provider: 'azure_foundry', instrument: 'azure_ptu' }), now: () => AT })
    expect(await noRef.poll(ID, 'te/acme/azure_cm_export')).toMatchObject({ status: 'not_found', raw: { reason: 'provider_commitment_ref_missing', secret_name: 'te/acme/azure_cm_export' } })
    const noGrant = createRealAttestation({ read: async () => ({ ...base, provider: 'azure_foundry', instrument: 'azure_ptu', providerKind: 'azure_deployment', providerRef: '/subscriptions/x/resourceGroups/r/providers/Microsoft.CognitiveServices/accounts/a/deployments/d' }), now: () => AT })
    expect(await noGrant.poll(ID, null)).toMatchObject({ status: 'not_found', raw: { reason: 'connection_missing' } })
  })

  it('arm is the mock\'s knob: the real attestation refuses it', async () => {
    await expect(createRealAttestation({ read: async () => base }).arm({})).rejects.toBeInstanceOf(AdapterNotBuiltError)
  })
})
