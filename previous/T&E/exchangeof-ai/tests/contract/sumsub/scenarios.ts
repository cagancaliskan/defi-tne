/* What scripts/record-vendor.ts runs to record the Sumsub fixtures (Round 4 · Part 3 · Stage A, lane L4; CONNECT LIST
   rows 12–15; ADR-0017 §3 decision 6). AN OPERATOR ACT AGAINST THE SANDBOX, in stage E (F21), with the staging keys:

     RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts sumsub <scenario> --source "Sumsub sandbox, T&E's account"

   Until then the fixtures beside this file are HAND-WRITTEN (their `source` says SYNTHETIC) from Sumsub's public API
   reference, and the contract test replays them through the one network path. Each scenario talks to Sumsub through
   `sumsubFetch` — the send stage E wires into the adapters — so the recording observes exactly the requests the
   adapters make. The externalUserIds are the scenario's own, never a real person's. */
import { createSumsubKyb, createSumsubLiveness, createSumsubSanctions, sumsubFetch } from '@/adapters/real/identity/sumsub'

const send = () => sumsubFetch(process.env)

export const SCENARIOS: Record<string, () => Promise<void>> = {
  'person-case': async () => {
    const kyb = createSumsubKyb({ send: send() })
    const { caseId } = await kyb.startCase(
      {
        subject: 'person',
        legalName: 'Deniz Kaya',
        dateOfBirth: '1990-04-12',
        nationality: 'TR',
        residence: 'TR',
        residentialAddress: { line1: 'Contract scenario', city: 'İstanbul', postalCode: '34710', country: 'TR' },
        idDocument: { kind: 'national_id', country: 'TR' },
      },
      'T1',
      { externalRef: 'check-1', hosted: true },
    )
    await kyb.poll(caseId)
  },
  'company-conflict-link': async () => {
    const kyb = createSumsubKyb({ send: send() })
    const company = { legalName: 'Northwind Systems Inc', registrationNumber: 'C-1001', jurisdiction: 'US', registeredAddress: {}, officers: [] }
    const { caseId } = await kyb.startCase(company, 'T1', { externalRef: 'check-2', hosted: true })
    await kyb.hostedLink(caseId, { locale: 'en', ttlSec: 1800, returnUrl: 'https://app.example/en/back/verify' })
  },
  'aml-screen': async () => {
    const sanctions = createSumsubSanctions({ send: send() })
    const first = await sanctions.screen([{ name: 'Imogen Hart', country: 'GB', kind: 'person' }], { reason: 'onboarding' })
    if (first.status === 'pending') await sanctions.result(first.caseRef)
  },
  liveness: async () => {
    const live = createSumsubLiveness({ send: send() })
    const { sessionId } = await live.start({ userId: 'contract-user', name: 'Dana Whitfield', referenceCaseId: 'check-3' }, { hosted: true, locale: 'tr' })
    await live.result(sessionId)
  },
}
