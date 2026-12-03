/* Who an invoice is addressed to (Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12).

   `invoiceCustomerOf(tx, tenantId)` replaces the two ways the app used to name an invoice's customer: the market fee
   passed the tenant's display name (and its UUID when the name was missing), the desk fee passed the tenant's UUID —
   which a real issuer would have printed on the invoice. Now every invoice is addressed by:

     · the organisation's legal name (core.tenant.display_name — the name its verification checked), its residency,
       its registered address and its kind (a personal account is a person);
     · its tax facts from Settings › Company › Invoice details (core.tenant_tax_identity, 0114): the tax number and its
       kind, the tax office, the e-Fatura alias, the billing email.

   `taxIdentityGap(customer)` says what a TR invoice still lacks (pure): a TR party with no VKN/TCKN, or a company with a
   VKN and no tax office, is not invoiced — its invoice row waits `tax_identity_missing` and Home asks the party
   (lib/queries/work.ts, setup row `invoice`). A non-TR party is never held for tax details: Stripe addresses it by name
   and address.

   STAFF-SHAPED: `tx` is an app_staff transaction (the job's, the settlement's, the desk's); 0114 grants no tenant
   privilege. The tax number never reaches a log line. */
import type { InvoiceCustomer } from '@/adapters/types'
import { one, raw, type Tx } from '@/lib/queries/transfers/sql'

type Row = {
  display_name: string | null
  tax_residency: string | null
  account_kind: string | null
  registered_address: unknown
  tax_id_kind: InvoiceCustomer['taxIdKind']
  tax_id: string | null
  tax_office: string | null
  einvoice_alias: string | null
  billing_email: string | null
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null)

/** The invoice's customer for this tenant, or null when the tenant does not exist. */
export async function invoiceCustomerOf(tx: Tx, tenantId: string): Promise<InvoiceCustomer | null> {
  const r = await one<Row>(
    tx,
    raw`select t.display_name, btrim(t.tax_residency) as tax_residency, t.account_kind::text as account_kind, t.registered_address,
               x.tax_id_kind, x.tax_id, x.tax_office, x.einvoice_alias, x.billing_email
          from core.tenant t
          left join core.tenant_tax_identity x on x.tenant_id = t.id
         where t.id = ${tenantId}::uuid`,
  )
  if (!r) return null
  const a = r.registered_address && typeof r.registered_address === 'object' ? (r.registered_address as Record<string, unknown>) : {}
  const country = text(r.tax_residency) ?? 'US'
  return {
    tenantId,
    name: text(r.display_name) ?? '',
    kind: r.account_kind === 'personal' ? 'person' : 'company',
    country,
    taxIdKind: r.tax_id_kind ?? null,
    taxId: text(r.tax_id),
    taxOffice: text(r.tax_office),
    einvoiceAlias: text(r.einvoice_alias),
    email: text(r.billing_email),
    address: text(a.line1)
      ? { line1: text(a.line1), line2: text(a.line2), city: text(a.city), postalCode: text(a.postalCode), country: text(a.country) }
      : null,
  }
}

export type TaxIdentityGap = 'tax_id' | 'tax_office' | 'name' | null

/** What the issuer would refuse this customer for, before it is asked. Pure.
 *  TR: a VKN (10 digits) with its tax office, or a TCKN (11 digits); anyone: a legal name. */
export function taxIdentityGap(issuer: 'US' | 'TR', c: InvoiceCustomer | null): TaxIdentityGap {
  if (!c || !c.name) return 'name'
  if (issuer !== 'TR') return null
  if (!c.taxId || (c.taxIdKind !== 'vkn' && c.taxIdKind !== 'tckn')) return 'tax_id'
  if (c.taxIdKind === 'vkn' && !c.taxOffice) return 'tax_office'
  return null
}
