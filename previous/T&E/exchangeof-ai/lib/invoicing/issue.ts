/* The invoice issuer's engine: pending row first, issuer after the commit, the answer recorded (Round 4 · Part 3 ·
   Stage A, lane L9; plan deviation 4 and "Invoicing + tax"; ADR-0017 §3 decision 12; migration 0611).

   ONE SHAPE FOR BOTH INVOICE TABLES (market.fee_invoice — the transfer fee per side; desk.fee_invoice — the desk's
   success fee):

     1. PENDING   a row is INSERTED `pending` with everything the invoice will say — issuer (Invariant 7), the net,
                  the tax and the gross (domain/fees/tax.ts), the regime and exemption — and nothing about its issuing.
                  A TR party whose tax details are missing (lib/invoicing/customer.ts `taxIdentityGap`) is written
                  waiting `tax_identity_missing`; Home asks the party (lib/queries/work.ts, setup row `invoice`).
     2. ISSUE     `issueInvoice(table, id)`, OUTSIDE any transaction: the customer is read fresh (a party that filled in
                  its details since is invoiced now), the adapter is asked under the row's key — `fee:<assessment>:<side>`
                  or `desk.fee_invoice:<deal>:<recovered>`, the same key the issuer sees on every retry.
     3. RECORD    the answer goes onto the row through the definer door `<schema>.fee_invoice_record` (0611; the
                  tables stay append-only by grant): `issued` with the number, the issuer's id, GİB's document and the
                  PDF as a core.document; `waiting` while the issuer is still filing (Paraşüt's e-document) or the
                  party's details are missing; `failed` with a code and a backoff. An issued row never moves again.
     4. NOTIFY    once the row says `issued`, the party is told (`fee.invoice_issued`, 20 §6): to its billing email from
                  Invoice details, else to its owner; the number, the gross and the due date (lib/invoicing/mail-vars.ts).
                  Best effort, after the record — a mail that cannot be queued is logged and the invoice stays issued;
                  the outbox key `fee.invoice_issued:<table>:<id>` makes a retry queue one message.

   WHO CALLS. lib/actions/transfers/core/fees.ts `issuePendingFeeInvoices` right after the settlement's commit;
   lib/actions/desk/deals.ts right after the desk invoice's commit; lib/jobs/invoice-issue.ts for everything left
   (`issueDueInvoices`). Every write runs as app_staff (a job context); nothing here reads a key. */
import { AdapterUnavailableError, InvoiceCustomerError } from '@/adapters/errors'
import { adapters } from '@/adapters'
import { addSecondsToIsoZ } from '@/adapters/shared/time'
import type { InvoiceLine, InvoiceIssued } from '@/adapters/types'
import { dec, type Decimal } from '@/domain/decimal'
import { toCents, type TaxRegime } from '@/domain/fees/tax'
import { clock } from '@/lib/clock'
import { withSession, type SessionContext } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'
import { invoiceCustomerOf, taxIdentityGap } from './customer'
import { invoiceIssuedVars } from './mail-vars'

export type InvoiceTable = 'market' | 'desk'

/** What `issueInvoice` did with one row. */
export type IssueOutcome =
  | { outcome: 'issued'; number: string }
  | { outcome: 'waiting'; on: 'tax_identity_missing' | 'issuer' }
  | { outcome: 'failed'; code: string }
  | { outcome: 'skipped' }

/** The job's backoff after a failed or still-filing attempt, by attempts so far (minutes). The job runs every 15. */
export const INVOICE_RETRY_MINUTES = [15, 30, 60, 180, 720] as const

/** The context every invoice write runs in: a job's, as staff (no person, no tenant). */
export function invoiceCtx(): SessionContext {
  return { tenantId: null, userId: null, orgType: 'te_staff', role: null }
}

type OpenRow = {
  id: string
  status: 'pending' | 'issued' | 'failed'
  party: string
  issuer: 'US' | 'TR'
  currency: string
  amount: string
  usd_ref: string | null
  net_amount: string | null
  gross_amount: string | null
  tax_amount: string | null
  tax_rate: string | null
  tax_regime: TaxRegime | null
  tax_exemption_code: string | null
  provider_ref: string | null
  attempts: number
  key: string
  label: string
}

/** The row as the issuer needs it, locked to nobody (read only). */
async function loadRow(tx: Tx, table: InvoiceTable, id: string): Promise<OpenRow | null> {
  return table === 'market'
    ? one<OpenRow>(
        tx,
        raw`select fi.id::text, fi.status, fi.party_tenant_id::text as party,
                   coalesce(fi.issuer, case when btrim(fi.currency) = 'TRY' then 'TR' else 'US' end) as issuer, btrim(fi.currency) as currency,
                   fi.amount::text as amount, fi.usd_ref::text as usd_ref, fi.net_amount::text as net_amount, fi.gross_amount::text as gross_amount,
                   fi.tax_amount::text as tax_amount, fi.tax_rate::text as tax_rate, fi.tax_regime, fi.tax_exemption_code,
                   fi.provider_ref, fi.attempts,
                   'fee:' || fi.fee_assessment_id::text || ':' || fi.side as key,
                   'T&E ' || fi.side || ' fee · slice ' || fa.slice_id::text as label
              from market.fee_invoice fi join market.fee_assessment fa on fa.id = fi.fee_assessment_id
             where fi.id = ${id}::uuid`,
      )
    : one<OpenRow>(
        tx,
        raw`select fi.id::text, fi.status, fi.tenant_id::text as party,
                   coalesce(fi.issuer, case when btrim(coalesce(fi.invoiced_currency, fi.currency)) = 'TRY' then 'TR' else 'US' end) as issuer,
                   btrim(coalesce(fi.invoiced_currency, fi.currency)) as currency,
                   coalesce(fi.invoiced_amount, fi.fee)::text as amount, fi.usd_ref::text as usd_ref, fi.net_amount::text as net_amount, fi.gross_amount::text as gross_amount,
                   fi.tax_amount::text as tax_amount, fi.tax_rate::text as tax_rate, fi.tax_regime, fi.tax_exemption_code,
                   fi.provider_ref, fi.attempts,
                   'desk.fee_invoice:' || fi.deal_id::text || ':' || fi.recovered::text as key,
                   'Desk success fee' as label
              from desk.fee_invoice fi
             where fi.id = ${id}::uuid`,
      )
}

/** The answer, recorded through the table's definer door (0611). Answers the row's status after. */
export async function recordInvoice(tx: Tx, table: InvoiceTable, id: string, outcome: 'issued' | 'waiting' | 'failed', detail: Record<string, string | boolean | null>): Promise<string> {
  const fn = table === 'market' ? raw`market.fee_invoice_record` : raw`desk.fee_invoice_record`
  const r = await one<{ status: string }>(tx, raw`select ${fn}(${id}::uuid, ${outcome}, ${JSON.stringify(detail)}::jsonb) as status`)
  return r?.status ?? 'pending'
}

function retryAt(attempts: number): string {
  const minutes = INVOICE_RETRY_MINUTES[Math.min(attempts, INVOICE_RETRY_MINUTES.length - 1)]
  return addSecondsToIsoZ(clock().iso(), minutes * 60)
}

/** A short code for an issuer's refusal (0611's `failure_code` shape). */
export function failureCodeOf(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code
  if (typeof code === 'string' && /^[a-z][a-z0-9_.]{0,63}$/.test(code)) return code
  return 'issuer_failed'
}

function linesOf(r: OpenRow): InvoiceLine[] {
  if (r.tax_regime === null || r.net_amount === null) return [{ label: r.label, amount: dec(r.amount).toDP(6) }]
  return [
    {
      label: r.label,
      amount: dec(r.net_amount),
      ...(r.tax_rate !== null ? { taxRate: dec(r.tax_rate) } : {}),
      ...(r.tax_amount !== null ? { taxAmount: dec(r.tax_amount) } : {}),
      exemptionCode: r.tax_exemption_code,
    },
  ]
}

/**
 * Issue one pending or failed invoice row. Outside any transaction. Idempotent: an issued row is skipped; the same key
 * is the same invoice at the issuer. An adapter that cannot answer at all (`AdapterUnavailableError`: not built, switch
 * refused) is recorded as a failure with its code AND rethrown, so the job run says it could not do its work.
 */
export async function issueInvoice(table: InvoiceTable, id: string, ctx: SessionContext = invoiceCtx()): Promise<IssueOutcome> {
  const read = await withSession(ctx, async (tx) => {
    const row = await loadRow(tx, table, id)
    if (!row || row.status === 'issued') return null
    return { row, customer: await invoiceCustomerOf(tx, row.party) }
  })
  if (!read) return { outcome: 'skipped' }
  const { row, customer } = read

  // The party's details first: a TR invoice GİB would refuse is not asked for.
  if (taxIdentityGap(row.issuer, customer) !== null) {
    await withSession(ctx, (tx) => recordInvoice(tx, table, id, 'waiting', { waiting_on: 'tax_identity_missing', next_attempt_at: null }))
    return { outcome: 'waiting', on: 'tax_identity_missing' }
  }

  const a = await adapters()
  let issued: InvoiceIssued | null = null
  let invoiceId = row.provider_ref
  try {
    if (!invoiceId) {
      issued = await a.invoicing.issue({
        idempotencyKey: row.key,
        customer: customer!,
        lines: linesOf(row),
        currency: row.currency as 'USD' | 'TRY',
        issuer: row.issuer,
        ...(row.usd_ref !== null ? { usdRef: dec(row.usd_ref) } : {}),
        ...(row.tax_regime ? { taxRegime: row.tax_regime } : {}),
      })
      invoiceId = issued.invoiceId
    }
    // The document: the number, GİB's reference and the PDF — asked once the issuer has the invoice.
    const doc = await a.invoicing.document(invoiceId)
    const einvoice = issued?.einvoice ?? doc.einvoice
    const number = doc.number ?? issued?.number ?? ''
    // Issued means: the issuer says so, it numbered the invoice, and a TR invoice with a regime has its GİB document.
    const ready = doc.state === 'issued' && number !== '' && (row.issuer !== 'TR' || row.tax_regime === null || einvoice !== null)
    if (doc.state === 'failed') {
      const code = doc.failureCode ?? 'issuer_failed'
      await withSession(ctx, (tx) => recordInvoice(tx, table, id, 'failed', { failure_code: code, provider_ref: invoiceId, next_attempt_at: retryAt(row.attempts) }))
      return { outcome: 'failed', code }
    }
    if (!ready) {
      await withSession(ctx, (tx) => recordInvoice(tx, table, id, 'waiting', { waiting_on: null, attempted: true, provider_ref: invoiceId, next_attempt_at: retryAt(row.attempts) }))
      return { outcome: 'waiting', on: 'issuer' }
    }
    const pdf = doc.pdf
    const charged = issued?.taxCharged ?? doc.taxCharged
    await withSession(ctx, async (tx) => {
      let pdfDocumentId: string | null = null
      if (pdf) {
        const blob = await a.blobs.put(`invoices/${table}`, pdf.bytes, pdf.mime)
        const d = await one<{ id: string }>(
          tx,
          raw`insert into core.document (tenant_id, kind, storage_key, sha256, mime, byte_size, uploaded_by, uploaded_at)
              values (${row.party}::uuid, 'fee_invoice_pdf', ${blob.storageKey}, ${blob.sha256}, ${pdf.mime}, ${blob.byteSize}, null, ops.now())
              returning id`,
        )
        pdfDocumentId = d?.id ?? null
      }
      await recordInvoice(tx, table, id, 'issued', {
        number,
        provider_ref: invoiceId,
        einvoice_kind: einvoice?.kind ?? null,
        ettn: einvoice?.ettn ?? null,
        pdf_document_id: pdfDocumentId,
        tax_amount: row.tax_regime === 'us_stripe_tax' ? (charged ?? dec(0)).toString() : null,
      })
    })
    await notifyIssued(ctx, table, id, row, customer!.email, number, grossOf(row, charged))
    return { outcome: 'issued', number }
  } catch (e) {
    if (e instanceof InvoiceCustomerError) {
      await withSession(ctx, (tx) => recordInvoice(tx, table, id, 'waiting', { waiting_on: 'tax_identity_missing', next_attempt_at: null }))
      return { outcome: 'waiting', on: 'tax_identity_missing' }
    }
    const code = failureCodeOf(e)
    log.warn('invoicing.issue_failed', { table, invoiceId: id, code, error: e })
    await withSession(ctx, (tx) => recordInvoice(tx, table, id, 'failed', { failure_code: code, provider_ref: invoiceId, next_attempt_at: retryAt(row.attempts) }))
    if (e instanceof AdapterUnavailableError) throw e
    return { outcome: 'failed', code }
  }
}

/** The gross the issued row says: what the door wrote (net + tax), or under Stripe Tax the net plus what Stripe
 *  charged, rounded as the door rounds it; a row that predates 0611 has only its amount. */
function grossOf(row: OpenRow, charged: Decimal | undefined): string {
  if (row.tax_regime === 'us_stripe_tax' && row.net_amount !== null) return toCents(row.net_amount).plus(toCents(charged ?? dec(0))).toString()
  return row.gross_amount ?? row.amount
}

/** Step 4: tell the party its invoice is issued — the billing email from Invoice details, else the organisation's
 *  owner, in the owner's language. Nobody to tell is not a failure, and neither is a queue that refuses: the row is
 *  already issued and the log says what was not sent. */
async function notifyIssued(ctx: SessionContext, table: InvoiceTable, id: string, row: OpenRow, billingEmail: string | null, number: string, gross: string): Promise<void> {
  try {
    const owner = await withSession(ctx, (tx) =>
      one<{ email: string | null; locale: string | null }>(
        tx,
        raw`select auth.email_for_mail(u.id) as email, u.locale from auth.member m join auth."user" u on u.id = m.user_id
             where m.organization_id = ${row.party}::uuid order by (m.role = 'owner') desc limit 1`,
      ),
    )
    const to = billingEmail ?? owner?.email ?? null
    if (!to) {
      log.info('invoicing.issued_unaddressed', { table, invoiceId: id })
      return
    }
    const a = await adapters()
    await a.mailer.send({
      to,
      template: 'fee.invoice_issued',
      locale: owner?.locale === 'tr' ? 'tr' : row.issuer === 'TR' ? 'tr' : 'en',
      vars: invoiceIssuedVars({ number, gross, currency: row.currency, issuer: row.issuer, issuedAtIso: clock().iso() }),
      idempotencyKey: `fee.invoice_issued:${table}:${id}`,
    })
  } catch (e) {
    log.warn('invoicing.issued_mail_failed', { table, invoiceId: id, error: e })
  }
}

/** The rows the job takes: not issued, and due (never tried, or past their backoff). Waiting on a party's tax details
 *  is re-checked every run — cheap, and the invoice goes out the run after the party saves its details. A market row
 *  on the provider side is never taken: the provider share is payable to the provider, not an invoice it pays. */
export async function dueInvoices(tx: Tx, limit: number): Promise<{ table: InvoiceTable; id: string }[]> {
  return rows<{ table: InvoiceTable; id: string }>(
    tx,
    raw`(select 'market' as "table", id::text as id, waiting_on is not null as waiting, coalesce(next_attempt_at, '-infinity'::timestamptz) as due
           from market.fee_invoice where status <> 'issued' and side <> 'provider' and (next_attempt_at is null or next_attempt_at <= ops.now()))
        union all
        (select 'desk' as "table", id::text as id, waiting_on is not null as waiting, coalesce(next_attempt_at, '-infinity'::timestamptz) as due
           from desk.fee_invoice where status <> 'issued' and (next_attempt_at is null or next_attempt_at <= ops.now()))
        -- what waits on a party's tax details last, so a crowd of them never starves an invoice the issuer can take
        order by waiting, due, id
        limit ${limit}`,
  )
}
