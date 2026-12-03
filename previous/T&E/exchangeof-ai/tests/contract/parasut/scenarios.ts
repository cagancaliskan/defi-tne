/* What scripts/record-vendor.ts runs to record the Paraşüt fixtures (Round 4 · Part 3 · Stage A, lane L9; CONNECT
   LIST row 22; ADR-0017 §3 decision 12). AN OPERATOR ACT AGAINST THE PARAŞÜT TEST COMPANY, in stage G (F23):

     RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts parasut <scenario> --source "Paraşüt test company, T&E TR"

   Until then the fixtures beside this file are HAND-WRITTEN (their `source` says SYNTHETIC) from Paraşüt's public API
   v4 reference and replayed by parasut.test.ts. The tax numbers are test numbers, never a real party's. */
import { createParasutIssuer, parasutFetch } from '@/adapters/real/invoicing/parasut'
import { dec } from '@/domain/decimal'

export const CONTRACT_TR_KEY = 'fee:00000000-0000-4000-8000-0000000000f2:seller'
export const PERSON = {
  tenantId: '00000000-0000-4000-8000-0000000000c2', name: 'Deniz Kaya', kind: 'person' as const, country: 'TR',
  taxIdKind: 'tckn' as const, taxId: '10000000146', taxOffice: null, einvoiceAlias: null, email: 'deniz@contract.example',
  address: { line1: 'Contract Sokak 1', line2: null, city: 'İstanbul', postalCode: '34710', country: 'TR' },
}
export const COMPANY = {
  tenantId: '00000000-0000-4000-8000-0000000000c3', name: 'Anadolu Enerji A.Ş.', kind: 'company' as const, country: 'TR',
  taxIdKind: 'vkn' as const, taxId: '1234567890', taxOffice: 'Kadıköy', einvoiceAlias: null, email: 'muhasebe@contract.example',
  address: { line1: 'Contract Cad. 2', line2: null, city: 'İstanbul', postalCode: '34710', country: 'TR' },
}
export const KDV_LINE = { label: 'T&E seller fee', amount: dec('1000.00'), taxRate: dec('0.20'), taxAmount: dec('200.00'), exemptionCode: null }

const issuer = () => createParasutIssuer({ send: parasutFetch(process.env), today: () => '2026-10-12' })

export const SCENARIOS: Record<string, () => Promise<void>> = {
  'e-arsiv-person': async () => {
    await issuer().issue({ idempotencyKey: CONTRACT_TR_KEY, customer: PERSON, lines: [KDV_LINE], description: `T&E fee · ${CONTRACT_TR_KEY}` })
  },
  'e-fatura-company': async () => {
    await issuer().issue({ idempotencyKey: CONTRACT_TR_KEY, customer: COMPANY, lines: [KDV_LINE], description: `T&E fee · ${CONTRACT_TR_KEY}` })
  },
  'document-issued': async () => {
    await issuer().document('7001')
  },
}
