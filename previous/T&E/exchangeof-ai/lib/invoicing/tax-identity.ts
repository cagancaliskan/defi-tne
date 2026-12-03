/* The organisation's invoice details, read and asked for (Round 4 · Part 3 · Stage A, lane L9; migration 0114;
   ADR-0017 §3 decision 12).

     taxIdentityOf(tenantId)        Settings › Company › Invoice details: what is on file, for the fold and its form
     invoicesWaitingOn(tenantId)    Home's setup row `invoice`: how many of this party's invoices wait for its tax
                                    details (0611 `waiting_on = 'tax_identity_missing'`, on either invoice table)

   STAFF-SHAPED, THE TENANT FILTER FIRST: 0114 gives the tenant role nothing, and the invoice tables' party policy does
   not cover the desk's; both reads run as app_staff with the reader's own tenant id in the WHERE, like core.tenant's
   own record (the `authorityHoldersOf` pattern). A caller passes the session's organisation, never a parameter. */
import { asStaff, raw, readOrNull, rows } from '@/lib/queries/auth/sql'

export type TaxIdKind = 'vkn' | 'tckn' | 'ein' | 'other'
export const TAX_ID_KINDS: readonly TaxIdKind[] = ['vkn', 'tckn', 'ein', 'other']

export type TaxIdentity = {
  taxIdKind: TaxIdKind
  taxId: string
  taxOffice: string | null
  einvoiceAlias: string | null
  billingEmail: string | null
}

export async function taxIdentityOf(tenantId: string): Promise<TaxIdentity | null> {
  const found = await readOrNull('core.tenant_tax_identity (own)', () =>
    asStaff(null, (tx) =>
      rows<{ tax_id_kind: TaxIdKind; tax_id: string; tax_office: string | null; einvoice_alias: string | null; billing_email: string | null }>(
        tx,
        raw`select tax_id_kind, tax_id, tax_office, einvoice_alias, billing_email
              from core.tenant_tax_identity where tenant_id = ${tenantId}::uuid`,
      ),
    ),
  )
  const r = found?.[0]
  return r ? { taxIdKind: r.tax_id_kind, taxId: r.tax_id, taxOffice: r.tax_office, einvoiceAlias: r.einvoice_alias, billingEmail: r.billing_email } : null
}

/** How many of this party's invoices wait for its tax details. A read that fails says 0: no step is invented. A
 *  provider-side row is not this party's invoice (the share is paid TO it) and is never counted. */
export async function invoicesWaitingOn(tenantId: string): Promise<number> {
  const found = await readOrNull('fee invoices waiting on tax details', () =>
    asStaff(null, (tx) =>
      rows<{ n: number }>(
        tx,
        raw`select ((select count(*) from market.fee_invoice where party_tenant_id = ${tenantId}::uuid and side <> 'provider' and waiting_on = 'tax_identity_missing')
                  + (select count(*) from desk.fee_invoice where tenant_id = ${tenantId}::uuid and waiting_on = 'tax_identity_missing'))::int as n`,
      ),
    ),
  )
  return found?.[0]?.n ?? 0
}
