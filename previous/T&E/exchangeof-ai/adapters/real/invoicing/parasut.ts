/* The TR issuer: Paraşüt (Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12; CONNECT LIST row 22).

   T&E's TR entity invoices every TR-resident party in TRY (Invariant 7) through Paraşüt's API v4 (JSON:API), which
   files the GİB document: an e-Fatura when the buyer is a registered e-invoice taxpayer, otherwise an e-Arşiv. The
   meaning is spoken at the UBL-TR level (a contact with VKN/TCKN and tax office, a sales invoice with KDV lines, an
   e-document with its ETTN), so another integrator (Nilvera, Uyumsoft) can replace Paraşüt behind the same interface.

   THE CALLS (F9 default integrator; first drafts until stage G records them against the Paraşüt test company, F23):
     1. POST /oauth/token                       grant_type=password with PARASUT_CLIENT_ID/_SECRET/_USERNAME/_PASSWORD
     2. GET  /v4/<co>/contacts?filter[tax_number]=<VKN|TCKN>   the party's contact, or
        POST /v4/<co>/contacts                  name, contact_type company|person, tax_number, tax_office, email, address
     3. GET  /v4/<co>/sales_invoices?filter[contact_id]=<id>   an invoice already made for this key (order_no = the key:
                                                Paraşüt takes no Idempotency-Key, so the key rides on the invoice), or
        POST /v4/<co>/sales_invoices            item_type invoice, currency TRL, one detail per line with vat_rate (20)
                                                or 0 with GİB's exemption code (302)
     4. GET  /v4/<co>/e_invoice_inboxes?filter[vkn]=<tax number>  registered with GİB? → its alias
        POST /v4/<co>/e_invoices                (registered) scenario commercial, to = the alias      — or
        POST /v4/<co>/e_archives                (not registered)                                       → a trackable job
     5. document(): GET /v4/<co>/sales_invoices/<id>?include=active_e_document → the e-document, its uuid (the ETTN)
        and the invoice number; the PDF (GET …/e_archives|e_invoices/<id>/pdf) answers a URL on Paraşüt's file storage,
        which the allowlist does not carry yet — stage G adds that host with its proof, until then no PDF.
   issue() answers `pending` with the sales invoice id as the provider ref: the GİB filing is asynchronous, and the
   invoice_issue job asks document() until the ETTN is there.

   STAGE A. Requests are built and unit-tested (tests/unit/invoicing/parasut.test.ts) and replayed from hand-written
   fixtures (tests/contract/parasut/, source SYNTHETIC). The send is `notBuiltSend` → AdapterNotBuiltError until stage G,
   which swaps ONE line (`STAGE_G_SEND` → `parasutFetch`). First drafts to confirm then: the token grant and its fields,
   `currency: 'TRL'`, the detail's exemption fields (`vat_exemption_reason_code`), the e-invoice scenario, the
   `order_no` dedupe, the e-document's `uuid` attribute as the ETTN, and the PDF host. */
import { AdapterNotBuiltError, InvoiceCustomerError } from '@/adapters/errors'
import { vendorFetch, vendorHttpError } from '@/adapters/shared/http'
import type { EInvoiceRef, InvoiceCustomer, InvoiceDocument, InvoiceIssued, InvoiceLine } from '@/adapters/types'
import { dec } from '@/domain/decimal'
import { vatPercent } from '@/domain/fees/tax'

type Env = Readonly<Record<string, string | undefined>>

export const PARASUT_DEFAULT_BASE_URL = 'https://api.parasut.com'

export type ParasutRequest = { method: 'GET' | 'POST'; path: string; json: unknown | null; form?: Record<string, string>; token?: string }
export type ParasutAnswer = { status: number; json: unknown; requestId: string | null }
export type ParasutSend = (req: ParasutRequest) => Promise<ParasutAnswer>

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : typeof v === 'number' ? String(v) : null)

export function parasutBaseUrl(env: Env = process.env): string {
  return (env.PARASUT_BASE_URL ?? '').trim().replace(/\/+$/, '') || PARASUT_DEFAULT_BASE_URL
}

/** PARASUT_COMPANY_ID: digits only (it is a path segment the allowlist anchors on `\d+`). */
export function parasutCompanyId(env: Env = process.env): string {
  const id = (env.PARASUT_COMPANY_ID ?? '').trim()
  if (!/^\d+$/.test(id)) throw new AdapterNotBuiltError('ADAPTER_INVOICING', 'real (PARASUT_COMPANY_ID is not set)')
  return id
}

// ── the requests (pure) ────────────────────────────────────────────────────────────────────────────────────────────

export function parasutTokenRequest(env: Env): ParasutRequest {
  const need = (n: string) => {
    const v = (env[n] ?? '').trim()
    if (!v) throw new AdapterNotBuiltError('ADAPTER_INVOICING', `real (${n} is not set)`)
    return v
  }
  return {
    method: 'POST',
    path: '/oauth/token',
    json: null,
    form: {
      grant_type: 'password',
      client_id: need('PARASUT_CLIENT_ID'),
      client_secret: need('PARASUT_CLIENT_SECRET'),
      username: need('PARASUT_USERNAME'),
      password: need('PARASUT_PASSWORD'),
      redirect_uri: 'urn:ietf:wg:oauth:2.0:oob',
    },
  }
}

export function parasutContactSearchRequest(co: string, taxId: string): ParasutRequest {
  return { method: 'GET', path: `/v4/${co}/contacts?filter[tax_number]=${encodeURIComponent(taxId)}`, json: null }
}

export function parasutContactCreateRequest(co: string, c: InvoiceCustomer): ParasutRequest {
  if (!c.taxId) throw new InvoiceCustomerError('tax_id')
  if (c.taxIdKind === 'vkn' && !c.taxOffice) throw new InvoiceCustomerError('tax_office')
  return {
    method: 'POST',
    path: `/v4/${co}/contacts`,
    json: {
      data: {
        type: 'contacts',
        attributes: {
          name: c.name,
          contact_type: c.kind === 'person' || c.taxIdKind === 'tckn' ? 'person' : 'company',
          tax_number: c.taxId,
          ...(c.taxOffice ? { tax_office: c.taxOffice } : {}),
          ...(c.email ? { email: c.email } : {}),
          ...(c.address?.line1 ? { address: [c.address.line1, c.address.line2].filter(Boolean).join(', ') } : {}),
          ...(c.address?.city ? { city: c.address.city } : {}),
          country: c.country,
          account_type: 'customer',
        },
      },
    },
  }
}

export function parasutInvoiceLookupRequest(co: string, contactId: string): ParasutRequest {
  return { method: 'GET', path: `/v4/${co}/sales_invoices?filter[contact_id]=${encodeURIComponent(contactId)}&sort=-id&page[size]=25`, json: null }
}

/** One sales invoice: the lines with KDV (or 0 % with GİB's exemption code), in TRL (Paraşüt's code for TRY), keyed by
 *  `order_no` = our idempotency key. `issueDate` is the business day (YYYY-MM-DD) the caller's clock says. */
export function parasutSalesInvoiceRequest(r: { co: string; contactId: string; key: string; description: string; issueDate: string; lines: InvoiceLine[] }): ParasutRequest {
  return {
    method: 'POST',
    path: `/v4/${r.co}/sales_invoices`,
    json: {
      data: {
        type: 'sales_invoices',
        attributes: {
          item_type: 'invoice',
          description: r.description,
          issue_date: r.issueDate,
          due_date: r.issueDate,
          currency: 'TRL',
          order_no: r.key,
        },
        relationships: {
          contact: { data: { id: r.contactId, type: 'contacts' } },
          details: {
            data: r.lines.map((l) => ({
              type: 'sales_invoice_details',
              attributes: {
                quantity: 1,
                unit_price: dec(l.amount).toDecimalPlaces(2).toString(),
                vat_rate: vatPercent(l.taxRate ?? null),
                description: l.label,
                ...(l.exemptionCode ? { vat_exemption_reason_code: l.exemptionCode } : {}),
              },
            })),
          },
        },
      },
    },
  }
}

export function parasutInboxRequest(co: string, taxId: string): ParasutRequest {
  return { method: 'GET', path: `/v4/${co}/e_invoice_inboxes?filter[vkn]=${encodeURIComponent(taxId)}`, json: null }
}

export function parasutEInvoiceRequest(co: string, salesInvoiceId: string, alias: string): ParasutRequest {
  return {
    method: 'POST',
    path: `/v4/${co}/e_invoices`,
    json: {
      data: {
        type: 'e_invoices',
        attributes: { scenario: 'commercial', to: alias },
        relationships: { invoice: { data: { id: salesInvoiceId, type: 'sales_invoices' } } },
      },
    },
  }
}

export function parasutEArchiveRequest(co: string, salesInvoiceId: string): ParasutRequest {
  return {
    method: 'POST',
    path: `/v4/${co}/e_archives`,
    json: {
      data: {
        type: 'e_archives',
        attributes: {},
        relationships: { sales_invoice: { data: { id: salesInvoiceId, type: 'sales_invoices' } } },
      },
    },
  }
}

export function parasutInvoiceGetRequest(co: string, salesInvoiceId: string): ParasutRequest {
  return { method: 'GET', path: `/v4/${co}/sales_invoices/${salesInvoiceId}?include=active_e_document`, json: null }
}

// ── the answers (pure) ─────────────────────────────────────────────────────────────────────────────────────────────

/** The e-Fatura alias GİB's registry gives this tax number, or null (→ e-Arşiv). */
export function parasutAliasOf(inboxes: unknown): string | null {
  const data = obj(inboxes).data
  if (!Array.isArray(data) || data.length === 0) return null
  return str(obj(obj(data[0]).attributes).e_invoice_address)
}

/** The sales invoice and its active e-document → the document state, number and ETTN. */
export function parasutDocumentOf(answer: unknown): InvoiceDocument {
  const o = obj(answer)
  const attrs = obj(obj(o.data).attributes)
  const included = Array.isArray(o.included) ? (o.included as unknown[]).map(obj) : []
  const doc = included.find((x) => x.type === 'e_invoices' || x.type === 'e_archives') ?? null
  if (!doc) return { state: 'pending', number: str(attrs.invoice_no), einvoice: null, pdf: null }
  const d = obj(doc.attributes)
  const status = str(d.status)
  if (status === 'error' || status === 'rejected' || status === 'cancelled') {
    return { state: 'failed', number: str(attrs.invoice_no), einvoice: null, pdf: null, failureCode: `parasut.edocument_${status}` }
  }
  const ettn = str(d.uuid)
  const einvoice: EInvoiceRef | null = ettn ? { kind: doc.type === 'e_invoices' ? 'e_fatura' : 'e_arsiv', ettn } : null
  return { state: einvoice ? 'issued' : 'pending', number: str(d.invoice_number) ?? str(attrs.invoice_no), einvoice, pdf: null }
}

// ── the send ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** The real send: the one network path; JSON:API with a bearer token, or the token grant form-encoded. */
export function parasutFetch(env: Env = process.env): ParasutSend {
  return async (req) => {
    const res = await vendorFetch({
      vendor: 'parasut',
      method: req.method,
      url: `${parasutBaseUrl(env)}${req.path}`,
      headers: {
        accept: 'application/json',
        ...(req.token ? { authorization: `Bearer ${req.token}` } : {}),
        ...(req.form ? { 'content-type': 'application/x-www-form-urlencoded' } : req.json !== null ? { 'content-type': 'application/vnd.api+json' } : {}),
      },
      ...(req.form ? { body: new URLSearchParams(req.form).toString() } : req.json !== null ? { body: JSON.stringify(req.json) } : {}),
    })
    let json: unknown = null
    try {
      json = res.bytes.length > 0 ? res.json() : null
    } catch {
      json = null
    }
    return { status: res.status, json, requestId: res.requestId }
  }
}

/** Stage A: refuse before the network. Stage G replaces `STAGE_G_SEND` with `parasutFetch`. */
export const notBuiltSend: ParasutSend = async () => {
  throw new AdapterNotBuiltError('ADAPTER_INVOICING', 'real (Paraşüt is connected in stage G, F23)')
}
const STAGE_G_SEND: (env: Env) => ParasutSend = () => notBuiltSend

// ── the issuer ─────────────────────────────────────────────────────────────────────────────────────────────────────

export type ParasutIssuerDeps = { env?: Env; send?: ParasutSend; today?: () => string }

export function createParasutIssuer(deps: ParasutIssuerDeps) {
  const env = deps.env ?? process.env
  const send = deps.send ?? STAGE_G_SEND(env)
  const today = deps.today ?? (() => {
    throw new Error('createParasutIssuer: the issue date comes from the caller\'s clock')
  })

  async function call(req: ParasutRequest, ok: readonly number[] = [200, 201, 202]): Promise<Obj> {
    const res = await send(req)
    if (!ok.includes(res.status)) throw vendorHttpError('parasut', res)
    return obj(res.json)
  }

  async function session(): Promise<{ co: string; token: string }> {
    const co = parasutCompanyId(env)
    const token = str((await call(parasutTokenRequest(env), [200])).access_token)
    if (!token) throw vendorHttpError('parasut', { status: 502, requestId: null })
    return { co, token }
  }

  return {
    async issue(req: { idempotencyKey: string; customer: InvoiceCustomer; lines: InvoiceLine[]; description: string }): Promise<InvoiceIssued> {
      const c = req.customer
      if (!c.taxId || (c.taxIdKind !== 'vkn' && c.taxIdKind !== 'tckn')) throw new InvoiceCustomerError('tax_id')
      const { co, token } = await session()
      const auth = <T extends ParasutRequest>(r: T): T => ({ ...r, token })

      // 2. The contact, by tax number.
      const contacts = obj(await call(auth(parasutContactSearchRequest(co, c.taxId)))).data
      const contactId =
        str(Array.isArray(contacts) && contacts.length > 0 ? obj(contacts[0]).id : null) ?? str(obj((await call(auth(parasutContactCreateRequest(co, c)))).data).id)
      if (!contactId) throw vendorHttpError('parasut', { status: 502, requestId: null })

      // 3. The sales invoice for this key — found (order_no), or made.
      const recent = (await call(auth(parasutInvoiceLookupRequest(co, contactId)))).data
      const existing = Array.isArray(recent) ? recent.map(obj).find((x) => obj(x.attributes).order_no === req.idempotencyKey) : undefined
      const invoiceId =
        str(existing?.id) ??
        str(obj((await call(auth(parasutSalesInvoiceRequest({ co, contactId, key: req.idempotencyKey, description: req.description, issueDate: today(), lines: req.lines })))).data).id)
      if (!invoiceId) throw vendorHttpError('parasut', { status: 502, requestId: null })

      // 4. The GİB document — unless the invoice already carries one (a retry).
      const current = parasutDocumentOf(await call(auth(parasutInvoiceGetRequest(co, invoiceId))))
      if (current.state === 'pending' && !current.einvoice) {
        const alias = parasutAliasOf(await call(auth(parasutInboxRequest(co, c.taxId))))
        await call(auth(alias ? parasutEInvoiceRequest(co, invoiceId, alias) : parasutEArchiveRequest(co, invoiceId)))
      }
      return { invoiceId: `parasut:${invoiceId}`, number: current.number ?? '', state: current.state === 'issued' ? 'issued' : 'pending', providerRef: invoiceId, einvoice: current.einvoice }
    },

    async document(providerRef: string): Promise<InvoiceDocument> {
      const { co, token } = await session()
      return parasutDocumentOf(await call({ ...parasutInvoiceGetRequest(co, providerRef), token }))
    },
  }
}
