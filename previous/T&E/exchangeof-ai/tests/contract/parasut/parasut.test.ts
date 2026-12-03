/* The Paraşüt contract — the TR issuer (Round 4 · Part 3 · Stage A, lane L9; CONNECT LIST row 22; ADR-0017 §3
   decision 12).

   Stage A has no Paraşüt test company (F23), so the fixtures are HAND-WRITTEN from Paraşüt's public API v4 reference
   (`source` says SYNTHETIC) and replayed through adapters/shared/http.ts as a recording would be. The issuer is built
   with `parasutFetch`, the send stage G wires in place of `notBuiltSend`. Held here:
     · REQUEST SHAPE: the password grant, then JSON:API with a bearer token; the contact found by tax number or made
       with its tax office; the sales invoice in TRL with the KDV line (vat_rate 20) and our key as `order_no`;
     · e-Fatura when GİB's registry answers an alias, else e-Arşiv — both answered as a trackable job (`pending`);
     · document(): the active e-document's uuid is the ETTN, its number the invoice number;
     · REPLAY SAMENESS. */
import { describe, expect, it } from 'vitest'

import { createParasutIssuer, parasutFetch } from '@/adapters/real/invoicing/parasut'
import { loadFixture } from '../_harness/fixture'
import { replayFixture } from '../_harness/replay'
import { COMPANY, CONTRACT_TR_KEY, KDV_LINE, PERSON } from './scenarios'

const ENV = {
  APP_ENV: 'staging',
  PARASUT_CLIENT_ID: 'contract-client',
  PARASUT_CLIENT_SECRET: 'contract-secret',
  PARASUT_USERNAME: 'contract@example.com',
  PARASUT_PASSWORD: 'contract-password',
  PARASUT_COMPANY_ID: '123456',
}
const issuer = () => createParasutIssuer({ env: ENV, send: parasutFetch(ENV), today: () => '2026-10-12' })

async function replay<T>(scenario: string, run: () => Promise<T>) {
  const r = replayFixture(loadFixture('parasut', scenario))
  try {
    const out = await run()
    r.assertAllConsumed()
    return { out, sent: r.sent }
  } finally {
    r.done()
  }
}

describe('parasut — the hand-written replay (stage A; recorded in stage G)', () => {
  it('a person (TCKN): a contact is made, the sales invoice carries KDV and our key, and an e-Arşiv is filed', async () => {
    const run = () => issuer().issue({ idempotencyKey: CONTRACT_TR_KEY, customer: PERSON, lines: [KDV_LINE], description: 'T&E fee' })
    const a = await replay('e-arsiv-person', run)
    expect(a.out).toEqual({ invoiceId: 'parasut:7001', number: '', state: 'pending', providerRef: '7001', einvoice: null })
    const [token, , contact, , invoice, , , earchive] = a.sent
    expect(Object.fromEntries(new URLSearchParams(token!.body ?? ''))).toMatchObject({ grant_type: 'password', client_id: 'contract-client', redirect_uri: 'urn:ietf:wg:oauth:2.0:oob' })
    expect(contact!.headers.authorization).toBe('Bearer contract-access')
    expect(JSON.parse(contact!.body!).data.attributes).toMatchObject({ name: 'Deniz Kaya', contact_type: 'person', tax_number: '10000000146', account_type: 'customer' })
    const inv = JSON.parse(invoice!.body!).data
    expect(inv.attributes).toMatchObject({ item_type: 'invoice', currency: 'TRL', issue_date: '2026-10-12', order_no: CONTRACT_TR_KEY })
    expect(inv.relationships.details.data[0].attributes).toMatchObject({ quantity: 1, unit_price: '1000', vat_rate: 20 })
    expect(earchive!.url).toBe('https://api.parasut.com/v4/123456/e_archives')
    expect(JSON.parse(earchive!.body!).data.relationships.sales_invoice.data).toEqual({ id: '7001', type: 'sales_invoices' })
    const b = await replay('e-arsiv-person', run)
    expect(b.out).toEqual(a.out)
  })

  it('a registered company (VKN): found by tax number, and an e-Fatura goes to the alias GİB holds', async () => {
    const { out, sent } = await replay('e-fatura-company', () => issuer().issue({ idempotencyKey: CONTRACT_TR_KEY, customer: COMPANY, lines: [KDV_LINE], description: 'T&E fee' }))
    expect(out.state).toBe('pending')
    const last = sent[sent.length - 1]!
    expect(last.url).toBe('https://api.parasut.com/v4/123456/e_invoices')
    expect(JSON.parse(last.body!).data.attributes).toEqual({ scenario: 'commercial', to: 'urn:mail:defaultpk@contract.example' })
  })

  it('the filed document: its uuid is the ETTN and its number the invoice number', async () => {
    const { out } = await replay('document-issued', () => issuer().document('7001'))
    expect(out).toEqual({ state: 'issued', number: 'TEA2026000000001', einvoice: { kind: 'e_arsiv', ettn: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b' }, pdf: null })
  })
})
