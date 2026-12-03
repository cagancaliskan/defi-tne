/* Invoice tax — migrations 0114 and 0611, lib/invoicing, the invoice_issue job, against a real database (Round 4 ·
   Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12; CONNECT LIST rows 21 and 22).

   What it holds:
     · 0611's CHECKs on BOTH invoice tables: the issuer follows the bill's currency (Invariant 7) and is named by the
       insert trigger for a writer that predates 0611; the stamp IS the issue; net + tax = gross with the net the bill
       to the cent; a TR zero-rated invoice names its exemption; GİB's document is the TR issuer's and an issued TR
       invoice carries it; waiting only while pending; a failure carries its code;
     · Invariant 15 unchanged: no runtime role updates a row; the definer door `<schema>.fee_invoice_record` (app_staff
       only) moves a pending row once to issued, an issued row never moves, and what an invoice SAYS never changes;
     · 0114: the tax number's shape by kind, a VKN's tax office, the alias only for a Turkish number, no tenant access;
     · the flow on the mock issuer: the settlement's after-commit step writes the slice's pending rows with the issuer
       and the tax (KDV on top for a TR party), issues the US party's at once (number, PDF as a core.document), holds
       the TR party's `tax_identity_missing` (Home's count says one); once the party saves its details the
       invoice_issue job issues it as an e-Arşiv with its ETTN; a second run issues nothing;
     · `invoiceCustomerOf` addresses a party by its legal name, never its id;
     · the party is told once its invoice is issued (`fee.invoice_issued`, to its billing email from Invoice details,
       else its owner), and a party with nowhere to send it is not a failure. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { testDatabase, type TestDb } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser } from '../helpers/factories'

const db: TestDb = testDatabase('invoicetax')
const EPOCH = '2026-10-12T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  fees: typeof import('@/lib/actions/transfers/core/fees')
  job: typeof import('@/lib/jobs/invoice-issue')
  customer: typeof import('@/lib/invoicing/customer')
  taxIdentity: typeof import('@/lib/invoicing/tax-identity')
  withSession: typeof import('@/lib/db/withSession')
}
let m: Mod

/** The SQLSTATE and constraint of a refusal. */
async function refusal(p: Promise<unknown>): Promise<{ code?: string; constraint?: string; message: string }> {
  try {
    await p
  } catch (e) {
    const x = e as { code?: string; constraint_name?: string; message: string }
    return { code: x.code, constraint: x.constraint_name, message: x.message }
  }
  throw new Error('expected a refusal')
}

type Fixture = { seller: string; buyer: string; slice: string; assessment: string }

/** A settled slice with a finalised assessment: seller fee 100 USD, buyer fee 50 USD; the seller is a US company,
 *  the buyer a TR company (invoiced in TRY by the TR entity). */
async function settledSlice(name: string, opts: { provider?: string } = {}): Promise<Fixture> {
  const seller = (await makeTenant(db, { kybTier: 'T2', name: `${name} Seller Inc` })).id
  const buyer = (await makeTenant(db, { kybTier: 'T2', name: `${name} Alıcı A.Ş.`, jurisdiction: 'TR', taxResidency: 'TR' })).id
  const user = await makeUser(db)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller, await makeCommitment(db, seller), rule, { state: 'listed' })
  const slice = await makeSlice(db, listing, seller, buyer, { state: 'settled' })
  let assessment = ''
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    const [sched] = await tx<{ id: string }[]>`INSERT INTO market.fee_schedule (code, effective_from) VALUES (${`invoice-tax-${name}`}, now()) RETURNING id`
    await tx`INSERT INTO market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency, payer_tenant_id, payee_tenant_id, funds_collected_at, payout_at, payout_amount)
             VALUES (${seller}, ${buyer}, ${listing}, ${slice}, 6000, 'USD', ${buyer}, ${seller}, now(), now(), 6000)`
    const [fa] = await tx<{ id: string }[]>`
      INSERT INTO market.fee_assessment (tenant_id, buyer_tenant_id, listing_id, slice_id, schedule_id, base_face_value, base_currency, seller_fee, buyer_fee, provider_share, provider_tenant_id, invoice_currency, finalised_at, status)
      VALUES (${seller}, ${buyer}, ${listing}, ${slice}, ${sched.id}, 6000, 'USD', 100, 50, ${opts.provider ? 40 : 0}, ${opts.provider ?? null}, 'USD', now(), 'finalised') RETURNING id`
    assessment = fa.id
  })
  void user
  return { seller, buyer, slice, assessment }
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  delete process.env.ADAPTER_INVOICING
  delete process.env.STRIPE_TAX_ENABLED
  m = {
    client: await import('@/lib/db/client'),
    fees: await import('@/lib/actions/transfers/core/fees'),
    job: await import('@/lib/jobs/invoice-issue'),
    customer: await import('@/lib/invoicing/customer'),
    taxIdentity: await import('@/lib/invoicing/tax-identity'),
    withSession: await import('@/lib/db/withSession'),
  }
  const { setMockSql } = await import('@/adapters/mock/db')
  setMockSql(db.login as never)
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
  await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-10-09', 41.5, 'test') ON CONFLICT DO NOTHING`
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

// ══ 0611 · the CHECKs ═══════════════════════════════════════════════════════════════════════════════════════════════
describe('0611 · what a fee invoice row may say', () => {
  let f: Fixture
  beforeAll(async () => {
    f = await settledSlice('checks')
  })
  const insert = (over: Record<string, unknown>) => {
    const row = { fee_assessment_id: f.assessment, party_tenant_id: f.seller, side: 'provider', amount: 100, currency: 'USD', issued_at: null as string | null, status: 'pending', ...over }
    return db.migrator`INSERT INTO market.fee_invoice ${db.migrator(row)}`
  }

  it('a writer that predates 0611 gets its issuer from the currency, and an issued row is stamped', async () => {
    const [r] = await db.migrator<{ issuer: string; status: string }[]>`
      INSERT INTO market.fee_invoice (fee_assessment_id, party_tenant_id, side, amount, currency, usd_ref) VALUES (${f.assessment}, ${f.buyer}, 'buyer', 2075, 'TRY', 50)
      RETURNING issuer, status`
    expect(r).toEqual({ issuer: 'TR', status: 'issued' })
    await db.migrator`DELETE FROM market.fee_invoice WHERE fee_assessment_id = ${f.assessment}`
  })

  it('the issuer follows the bill (Invariant 7); the stamp is the issue', async () => {
    expect((await refusal(insert({ issuer: 'US', currency: 'TRY', usd_ref: 1 }))).constraint).toBe('market_fee_invoice_issuer')
    expect((await refusal(insert({ issued_at: EPOCH }))).constraint).toBe('market_fee_invoice_status_stamp')
    expect((await refusal(insert({ status: 'issued' }))).constraint).toBe('market_fee_invoice_status_stamp')
  })

  it('net + tax = gross, the net is the bill to the cent, the regime matches the issuer', async () => {
    const tax = { tax_regime: 'us_none', tax_rate: 0, net_amount: 100, tax_amount: 0, gross_amount: 100 }
    expect((await refusal(insert({ ...tax, gross_amount: 101 }))).constraint).toBe('market_fee_invoice_tax_complete')
    expect((await refusal(insert({ ...tax, net_amount: 99 }))).constraint).toBe('market_fee_invoice_tax_complete')
    expect((await refusal(insert({ ...tax, tax_regime: 'tr_kdv_standard' }))).constraint).toBe('market_fee_invoice_regime')
    expect((await refusal(insert({ tax_regime: 'us_none' }))).constraint).toBe('market_fee_invoice_tax_complete')
    // Stripe Tax: no tax yet while pending — never once issued.
    await insert({ tax_regime: 'us_stripe_tax', net_amount: 100 })
    await db.migrator`DELETE FROM market.fee_invoice WHERE fee_assessment_id = ${f.assessment}`
  })

  it('a zero-rated TR invoice names its exemption; an exemption is zero tax', async () => {
    const tr = { party_tenant_id: f.buyer, currency: 'TRY', usd_ref: 1, issuer: 'TR', amount: 100, net_amount: 100 }
    expect((await refusal(insert({ ...tr, tax_regime: 'tr_kdv_standard', tax_rate: 0, tax_amount: 0, gross_amount: 100 }))).constraint).toBe('market_fee_invoice_exemption')
    expect((await refusal(insert({ ...tr, tax_regime: 'tr_kdv_standard', tax_rate: 0.2, tax_amount: 20, gross_amount: 120, tax_exemption_code: '302' }))).constraint).toBe('market_fee_invoice_exemption')
    await insert({ ...tr, tax_regime: 'tr_export_exempt', tax_rate: 0, tax_amount: 0, gross_amount: 100, tax_exemption_code: '302' })
    await db.migrator`DELETE FROM market.fee_invoice WHERE fee_assessment_id = ${f.assessment}`
  })

  it('GİB\'s document is the TR issuer\'s, and an issued TR invoice with a regime carries it', async () => {
    const tr = { party_tenant_id: f.buyer, currency: 'TRY', usd_ref: 1, issuer: 'TR', amount: 100, net_amount: 100, tax_regime: 'tr_kdv_standard', tax_rate: 0.2, tax_amount: 20, gross_amount: 120 }
    expect((await refusal(insert({ einvoice_kind: 'e_arsiv' }))).constraint).toBe('market_fee_invoice_einvoice')
    expect((await refusal(insert({ ...tr, status: 'issued', issued_at: EPOCH }))).constraint).toBe('market_fee_invoice_einvoice')
    expect((await refusal(insert({ ...tr, ettn: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b' }))).constraint).toBe('market_fee_invoice_einvoice')
  })

  it('waiting is only while pending; a failure carries its code', async () => {
    expect((await refusal(insert({ status: 'failed' }))).constraint).toBe('market_fee_invoice_failure')
    expect((await refusal(insert({ status: 'failed', failure_code: 'x', waiting_on: 'tax_identity_missing' }))).constraint).toBe('market_fee_invoice_waiting')
    expect((await refusal(insert({ waiting_on: 'something_else' }))).constraint).toBe('market_fee_invoice_waiting')
  })

  it('the desk table holds the same rules on its bill (the invoiced currency)', async () => {
    const t = (await makeTenant(db, { taxResidency: 'TR' })).id
    const [deal] = await db.migrator<{ id: string }[]>`INSERT INTO desk.deal (tenant_id) VALUES (${t}) RETURNING id`
    const [r] = await db.migrator<{ issuer: string }[]>`
      INSERT INTO desk.fee_invoice (tenant_id, deal_id, recovered, fee, currency, usd_ref, recompute_delta_pct, issued_at)
      VALUES (${t}, ${deal.id}, 1000, 6225, 'TRY', 150, 0, now()) RETURNING issuer`
    expect(r.issuer).toBe('TR')
    expect(
      (await refusal(db.migrator`INSERT INTO desk.fee_invoice (tenant_id, deal_id, recovered, fee, currency, issuer, recompute_delta_pct, status)
                                  VALUES (${t}, ${deal.id}, 2000, 150, 'USD', 'TR', 0, 'pending')`)).constraint,
    ).toBe('desk_fee_invoice_issuer')
    expect(
      (await refusal(db.migrator`INSERT INTO desk.fee_invoice (tenant_id, deal_id, recovered, fee, currency, recompute_delta_pct, status, tax_regime, net_amount, tax_rate, tax_amount, gross_amount)
                                  VALUES (${t}, ${deal.id}, 3000, 150.004, 'USD', 0, 'pending', 'us_none', 150.01, 0, 0, 150.01)`)).constraint,
    ).toBe('desk_fee_invoice_tax_complete')
  })
})

// ══ Invariant 15 · append-only by grant, one door ═══════════════════════════════════════════════════════════════════
describe('0611 · a row moves only through its door, only forward', () => {
  let f: Fixture
  let id: string
  beforeAll(async () => {
    f = await settledSlice('door')
    ;[{ id }] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.fee_invoice (fee_assessment_id, party_tenant_id, side, amount, currency, issued_at, status, issuer, tax_regime, net_amount, tax_rate, tax_amount, gross_amount)
      VALUES (${f.assessment}, ${f.seller}, 'seller', 100, 'USD', null, 'pending', 'US', 'us_none', 100, 0, 0, 100) RETURNING id`
  })

  it('no runtime role updates a row', async () => {
    const r = await refusal(db.as('app_staff', {}, (tx) => tx`UPDATE market.fee_invoice SET status = 'issued', issued_at = now() WHERE id = ${id}`))
    expect(r.code).toBe('42501')
  })

  it('the door is app_staff\'s alone', async () => {
    expect((await refusal(db.as('app_tenant', { tenantId: f.seller }, (tx) => tx`SELECT market.fee_invoice_record(${id}::uuid, 'issued', '{}'::jsonb)`))).code).toBe('42501')
    expect((await refusal(db.as('app_staff', {}, (tx) => tx`SELECT market.fee_invoice_record(${id}::uuid, 'sideways', '{}'::jsonb)`))).message).toMatch(/fee_invoice_outcome_unknown/)
  })

  it('waiting, then failed, then issued — and an issued row never moves again', async () => {
    const call = (outcome: string, detail: Record<string, unknown>) =>
      db.as('app_staff', {}, (tx) => tx<{ s: string }[]>`SELECT market.fee_invoice_record(${id}::uuid, ${outcome}, ${JSON.stringify(detail)}::jsonb) AS s`).then((r) => r[0].s)
    expect(await call('waiting', { waiting_on: 'tax_identity_missing' })).toBe('pending')
    expect(await call('failed', { failure_code: 'issuer_failed', next_attempt_at: EPOCH })).toBe('failed')
    expect(await call('issued', { number: 'TE-US-000001', provider_ref: 'inv-1' })).toBe('issued')
    expect(await call('failed', { failure_code: 'late' })).toBe('issued')
    const [r] = await db.migrator<{ status: string; number: string; attempts: number; failure_code: string | null; issued: boolean }[]>`
      SELECT status, stripe_invoice_ref AS number, attempts, failure_code, issued_at IS NOT NULL AS issued FROM market.fee_invoice WHERE id = ${id}`
    expect(r).toEqual({ status: 'issued', number: 'TE-US-000001', attempts: 2, failure_code: null, issued: true })
    expect((await refusal(db.migrator`UPDATE market.fee_invoice SET provider_ref = 'x' WHERE id = ${id}`)).message).toMatch(/fee_invoice_issued_is_final/)
  })

  it('what a pending invoice says is fixed at its insert', async () => {
    const [{ id: other }] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.fee_invoice (fee_assessment_id, party_tenant_id, side, amount, currency, issued_at, status)
      VALUES (${f.assessment}, ${f.buyer}, 'buyer', 50, 'USD', null, 'pending') RETURNING id`
    expect((await refusal(db.migrator`UPDATE market.fee_invoice SET amount = 51 WHERE id = ${other}`)).message).toMatch(/fee_invoice_terms_fixed/)
  })
})

// ══ 0114 · the tax identity ════════════════════════════════════════════════════════════════════════════════════════
describe('0114 · core.tenant_tax_identity', () => {
  let t: string
  beforeAll(async () => {
    t = (await makeTenant(db, { taxResidency: 'TR' })).id
  })
  const put = (over: Record<string, unknown>) => db.migrator`INSERT INTO core.tenant_tax_identity ${db.migrator({ tenant_id: t, tax_id_kind: 'vkn', tax_id: '1234567890', tax_office: 'Kadıköy', ...over })}`

  it('holds the number to its kind, a VKN to its tax office, the alias to a Turkish number', async () => {
    expect((await refusal(put({ tax_id: '123456789' }))).constraint).toBe('tax_identity_number_shape')
    expect((await refusal(put({ tax_id_kind: 'tckn', tax_id: '01234567890' }))).constraint).toBe('tax_identity_number_shape')
    expect((await refusal(put({ tax_office: null }))).constraint).toBe('tax_identity_vkn_office')
    expect((await refusal(put({ tax_id_kind: 'ein', tax_id: '12-3456789', einvoice_alias: 'urn:mail:a@b.com' }))).constraint).toBe('tax_identity_alias_tr')
    expect((await refusal(put({ einvoice_alias: 'mailto:a@b.com' }))).constraint).toBe('tax_identity_alias_shape')
    expect((await refusal(put({ billing_email: 'not-an-email' }))).constraint).toBe('tax_identity_email_shape')
  })

  it('is staff-shaped: the tenant role reads nothing, app_staff writes', async () => {
    expect((await refusal(db.as('app_tenant', { tenantId: t }, (tx) => tx`SELECT * FROM core.tenant_tax_identity`))).code).toBe('42501')
    await db.as('app_staff', {}, (tx) => tx`INSERT INTO core.tenant_tax_identity (tenant_id, tax_id_kind, tax_id, tax_office) VALUES (${t}, 'vkn', '1234567890', 'Kadıköy')`)
    const [r] = await db.as('app_staff', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM core.tenant_tax_identity WHERE tenant_id = ${t}`)
    expect(r.n).toBe(1)
  })

  // 0116: the erasure's DELETE (lib/actions/admin/erasure.ts) — a personal account's TCKN row and no other row.
  it("lets the staff role delete a personal account's TCKN and nothing else", async () => {
    const own = (await makeTenant(db, { taxResidency: 'TR' })).id
    await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${own}`
    await db.migrator`INSERT INTO core.tenant_tax_identity (tenant_id, tax_id_kind, tax_id) VALUES (${own}, 'tckn', '10000000146')`
    expect((await db.as('app_staff', {}, (tx) => tx`DELETE FROM core.tenant_tax_identity WHERE tenant_id = ${t}`)).count).toBe(0)
    expect((await db.as('app_staff', {}, (tx) => tx`DELETE FROM core.tenant_tax_identity WHERE tenant_id = ${own}`)).count).toBe(1)
    expect((await refusal(db.as('app_tenant', { tenantId: own }, (tx) => tx`DELETE FROM core.tenant_tax_identity WHERE tenant_id = ${own}`))).code).toBe('42501')
  })
})

// ══ the flow on the mock issuer ═══════════════════════════════════════════════════════════════════════════════════
describe('pending → issued on the mock issuer, and the TR party who has not given its tax details', () => {
  let f: Fixture
  beforeAll(async () => {
    f = await settledSlice('flow')
  })

  it('addresses a party by its legal name, never its id', async () => {
    const c = await m.withSession.withSession({ tenantId: null, userId: null, orgType: 'te_staff', role: null }, (tx) => m.customer.invoiceCustomerOf(tx as never, f.buyer))
    expect(c?.name).toBe('flow Alıcı A.Ş.')
    expect(c?.country).toBe('TR')
    expect(m.customer.taxIdentityGap('TR', c)).toBe('tax_id')
  })

  it('after the settlement: the US seller is invoiced at once with its PDF; the TR buyer waits for its tax details', async () => {
    const issued = await m.fees.issuePendingFeeInvoices(f.slice)
    expect(issued.map((i) => i.side)).toEqual(['seller'])
    const rows = await db.migrator<{ side: string; status: string; issuer: string; currency: string; net: string; tax: string; gross: string; regime: string; waiting: string | null; number: string | null; pdf: string | null; kind: string | null }[]>`
      SELECT fi.side, fi.status, fi.issuer, btrim(fi.currency) AS currency, fi.net_amount::text AS net, fi.tax_amount::text AS tax, fi.gross_amount::text AS gross,
             fi.tax_regime AS regime, fi.waiting_on AS waiting, fi.stripe_invoice_ref AS number, fi.pdf_document_id::text AS pdf, d.kind
        FROM market.fee_invoice fi LEFT JOIN core.document d ON d.id = fi.pdf_document_id
       WHERE fi.fee_assessment_id = ${f.assessment} ORDER BY fi.side`
    const [buyer, seller] = rows
    expect(seller).toMatchObject({ status: 'issued', issuer: 'US', currency: 'USD', net: '100.000000', tax: '0.000000', gross: '100.000000', regime: 'us_none', kind: 'fee_invoice_pdf' })
    expect(seller.number).toMatch(/^TE-US-/)
    // 50 USD at 41.5 = 2075 TRY, KDV 20 % on top.
    expect(buyer).toMatchObject({ status: 'pending', issuer: 'TR', currency: 'TRY', net: '2075.000000', tax: '415.000000', gross: '2490.000000', regime: 'tr_kdv_standard', waiting: 'tax_identity_missing', number: null })
    expect(await m.taxIdentity.invoicesWaitingOn(f.buyer)).toBe(1)
    // A second ask writes nothing new and issues nothing twice.
    expect((await m.fees.issuePendingFeeInvoices(f.slice)).map((i) => i.side)).toEqual(['seller'])
    // The seller has no member and no billing email: nobody to tell, and the invoice is issued all the same.
    const told = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM ops.outbox_message WHERE template = 'fee.invoice_issued' AND subject LIKE ${'%' + seller.number + '%'}`
    expect(told[0].n).toBe('0')
  })

  it('once the buyer saves its details, the job issues it as an e-Arşiv with its ETTN; the next run has nothing to do', async () => {
    await db.as('app_staff', {}, (tx) => tx`INSERT INTO core.tenant_tax_identity (tenant_id, tax_id_kind, tax_id, tax_office) VALUES (${f.buyer}, 'vkn', '1234567890', 'Kadıköy')`)
    // (The clone's other settled slices are swept by the same run; this slice's buyer is what is asserted.)
    const run = await m.job.invoiceIssue()
    expect(run.detail).toMatchObject({ failed: 0, planRefused: 0 })
    expect(Number(run.detail.issued)).toBeGreaterThanOrEqual(1)
    const [buyer] = await db.migrator<{ status: string; kind: string | null; ettn: string | null; number: string | null; waiting: string | null }[]>`
      SELECT status, einvoice_kind AS kind, ettn::text, stripe_invoice_ref AS number, waiting_on AS waiting
        FROM market.fee_invoice WHERE fee_assessment_id = ${f.assessment} AND side = 'buyer'`
    expect(buyer).toMatchObject({ status: 'issued', kind: 'e_arsiv', waiting: null })
    expect(buyer.ettn).toMatch(/^[0-9a-f-]{36}$/)
    expect(buyer.number).toMatch(/^TE-TR-/)
    expect(await m.taxIdentity.invoicesWaitingOn(f.buyer)).toBe(0)
    const again = await m.job.invoiceIssue()
    expect(again.detail).toMatchObject({ planned: 0, issued: 0 })
  })

  it('the job plans a settled slice whose pending rows were never written', async () => {
    const g = await settledSlice('sweep')
    await db.as('app_staff', {}, (tx) => tx`INSERT INTO core.tenant_tax_identity (tenant_id, tax_id_kind, tax_id, tax_office, einvoice_alias, billing_email) VALUES (${g.buyer}, 'vkn', '1234567890', 'Kadıköy', 'urn:mail:defaultpk@sweep.example', 'muhasebe@sweep.example')`)
    const run = await m.job.invoiceIssue()
    expect(run.detail).toMatchObject({ planned: 2, issued: 2 })
    const kinds = await db.migrator<{ side: string; kind: string | null; number: string | null }[]>`SELECT side, einvoice_kind AS kind, stripe_invoice_ref AS number FROM market.fee_invoice WHERE fee_assessment_id = ${g.assessment} ORDER BY side`
    expect(kinds.map((k) => ({ side: k.side, kind: k.kind }))).toEqual([{ side: 'buyer', kind: 'e_fatura' }, { side: 'seller', kind: null }])

    // The buyer is told at its billing email: the number, the gross with KDV on top, due on the issue date (Paraşüt's due_date).
    const [mail] = await db.migrator<{ to_address: string; locale: string; body: string }[]>`
      SELECT to_address, locale, body FROM ops.outbox_message WHERE template = 'fee.invoice_issued' AND subject LIKE ${'%' + kinds[0].number + '%'}`
    expect(mail).toMatchObject({ to_address: 'muhasebe@sweep.example', locale: 'tr' })
    expect(mail.body).toContain('TRY 2,490.00')
    expect(mail.body).toContain('12 Oct 2026 09:00 UTC')
    // A second run issues nothing and queues nothing twice.
    await m.job.invoiceIssue()
    const again = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM ops.outbox_message WHERE template = 'fee.invoice_issued' AND subject LIKE ${'%' + kinds[0].number + '%'}`
    expect(again[0].n).toBe('1')
  })

  // Orchestrator decision, pending the founder's line (batch 5 checker): the provider share is money T&E pays the
  // provider — no sales invoice addressed to it, no KDV on top, no Home row asking it for tax details.
  it('never invoices the provider side: a TR provider without tax details gets no row and no waiting invoice', async () => {
    const provider = (await makeTenant(db, { kybTier: 'T2', name: 'payee Sağlayıcı A.Ş.', jurisdiction: 'TR', taxResidency: 'TR' })).id
    const g = await settledSlice('payee', { provider })
    await m.fees.issuePendingFeeInvoices(g.slice)
    const run = await m.job.invoiceIssue()
    expect(run.detail).toMatchObject({ planRefused: 0 })
    const sides = await db.migrator<{ side: string }[]>`SELECT side FROM market.fee_invoice WHERE fee_assessment_id = ${g.assessment} ORDER BY side`
    expect(sides.map((s) => s.side)).toEqual(['buyer', 'seller'])
    expect(await m.taxIdentity.invoicesWaitingOn(provider)).toBe(0)
  })
})
