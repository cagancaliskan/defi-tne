/* What scripts/record-vendor.ts runs to record the AWS fixtures (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST rows
   28 and 31). AN OPERATOR ACT in stage H (F24), from a staging deployment's environment (T&E's connector identity is
   AWS_CONNECTOR_ROLE_ARN, assumed with the deployment's Vercel OIDC token; the recording's first interaction is that
   AssumeRoleWithWebIdentity, whose token the scrubber replaces), against the role T&E's quick-create made in T&E's OWN
   account, named by the tooling variables CONTRACT_AWS_ROLE_ARN and CONTRACT_AWS_EXTERNAL_ID (an id and a
   confused-deputy guard, never a secret), and for the throughput a pilot's provisioned model (CONTRACT_AWS_PT_ARN):

     RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts aws cost-day --source "T&E's own AWS account"

   Until then every fixture here is HAND-WRITTEN (SYNTHETIC). */
import { createRealAttestation } from '@/adapters/real/attestation'
import { createAwsConnector } from '@/adapters/real/connectors/aws'
import { vendorSend } from '@/adapters/real/connectors/shared'
import type { ProviderConnection } from '@/adapters/types'

export const CONTRACT_DAY = '2026-10-01'
export const CONTRACT_COMMITMENT = '0b5f3c1e-7a2d-4c11-9e0f-2a6b8c4d1e04'

export const contractRole = (): Extract<ProviderConnection, { mode: 'aws_role' }> => ({
  mode: 'aws_role',
  roleArn: process.env.CONTRACT_AWS_ROLE_ARN ?? 'arn:aws:iam::123456789012:role/te-connector',
  externalId: process.env.CONTRACT_AWS_EXTERNAL_ID ?? 'te-ext-contract-0001',
})
export const contractThroughput = () => process.env.CONTRACT_AWS_PT_ARN ?? 'arn:aws:bedrock:us-east-1:123456789012:provisioned-model/abc123def456'

export const SCENARIOS: Record<string, () => Promise<void>> = {
  'cost-day': async () => {
    await createAwsConnector({ today: () => '2026-10-02', send: vendorSend }).fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractRole())
  },
  throughput: async () => {
    await createRealAttestation({
      send: vendorSend,
      read: async () => ({
        id: CONTRACT_COMMITMENT, provider: 'aws_bedrock', instrument: 'bedrock_pt', amount: '0', endsOn: '2027-12-31', committedRate: null, committedRateUnit: null,
        providerRef: contractThroughput(), providerKind: 'bedrock_provisioned_model', connection: contractRole(), hasReceipt: false,
      }),
    }).poll(CONTRACT_COMMITMENT, null)
  },
  'assume-refused': async () => {
    await createAwsConnector({ today: () => '2026-10-02', send: vendorSend }).fetchWindow('', CONTRACT_DAY, CONTRACT_DAY, contractRole()).catch(() => undefined)
  },
}
