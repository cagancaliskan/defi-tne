/* Settings › Company › Invoice details (Round 4 · Part 3 · Stage A, lane L9; migration 0114; ADR-0017 §3 decision 12).

   One action, `saveTaxIdentityAction`, `settings.org.write` (owner, admin — who keeps the company's record keeps what
   its invoices say). It saves the four facts an invoice needs about the organisation — the tax number and its kind,
   the tax office, the e-Fatura alias, the billing email — as ONE row (core.tenant_tax_identity, upserted). Nothing
   here moves money, a permission or a seat, so there is no step-up; the save is one audit row on the company's chain
   (`settings.tax_identity.save`) that says WHICH facts are on file, never their values.

   The number is held to its own arithmetic before it is stored (domain/identity/tr-id.ts: a VKN's check digit, a
   TCKN's two): a typing mistake is refused at the field, never sent to GİB through Paraşüt. A VKN needs its tax office.

   After a save, every invoice of this organisation that waited for these facts goes out on the next invoice_issue run
   (lib/jobs/invoice-issue.ts re-checks waiting rows every run); Home's "Invoice details" row goes with them.

   WHO WRITES, TWICE. The app holds the verb; the row is written as app_staff with the acting person's id
   (`asStaff(session.userId)`), and 0114's CHECKs hold the shapes again. */
'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import { isValidTckn, isValidVkn } from '@/domain/identity/tr-id'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import { asStaff, raw } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'

/** A field the form renders but the person left empty is ABSENT, not the empty string. */
const blank = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional())

const SaveTaxIdentityInput = z
  .object({
    taxIdKind: z.enum(['vkn', 'tckn', 'ein', 'other']),
    // Spaces and dots people type between digit groups are not part of the number.
    taxId: z.preprocess((v) => (typeof v === 'string' ? v.replace(/[\s.]/g, '') : v), z.string().min(2).max(40)),
    taxOffice: blank(z.string().trim().min(2).max(80)),
    einvoiceAlias: blank(z.string().trim().max(200).regex(/^urn:mail:[^@\s]+@[^@\s]+$/)),
    billingEmail: blank(z.string().trim().max(254).regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/)),
    idempotencyKey: z.string().min(8),
  })
  .superRefine((v, ctx) => {
    const shape =
      (v.taxIdKind === 'vkn' && isValidVkn(v.taxId)) ||
      (v.taxIdKind === 'tckn' && isValidTckn(v.taxId)) ||
      (v.taxIdKind === 'ein' && /^[0-9]{2}-?[0-9]{7}$/.test(v.taxId)) ||
      (v.taxIdKind === 'other' && /^[A-Za-z0-9./-]{2,40}$/.test(v.taxId))
    if (!shape) ctx.addIssue({ code: 'custom', path: ['taxId'], message: 'tax_id_invalid' })
    if (v.taxIdKind === 'vkn' && !v.taxOffice) ctx.addIssue({ code: 'custom', path: ['taxOffice'], message: 'tax_office_required' })
    if (v.einvoiceAlias && v.taxIdKind !== 'vkn' && v.taxIdKind !== 'tckn') ctx.addIssue({ code: 'custom', path: ['einvoiceAlias'], message: 'alias_tr_only' })
  })

export async function saveTaxIdentityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'settings.tax_identity.save', permission: 'settings.org.write', schema: SaveTaxIdentityInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      await asStaff(session.userId, (tx) =>
        tx.execute(raw`
          insert into core.tenant_tax_identity (tenant_id, tax_id_kind, tax_id, tax_office, einvoice_alias, billing_email, updated_at, updated_by)
          values (${tenantId}::uuid, ${input.taxIdKind}, ${input.taxId}, ${input.taxOffice ?? null}, ${input.einvoiceAlias ?? null},
                  ${input.billingEmail ?? null}, ops.now(), ${session.userId}::uuid)
          on conflict (tenant_id) do update
             set tax_id_kind = excluded.tax_id_kind, tax_id = excluded.tax_id, tax_office = excluded.tax_office,
                 einvoice_alias = excluded.einvoice_alias, billing_email = excluded.billing_email,
                 updated_at = excluded.updated_at, updated_by = excluded.updated_by`),
      )
      // What is on file, never the values (the number is a tax identity; a person's TCKN is personal data).
      await audit('settings.tax_identity.save', `tenant:${tenantId}`, {
        kind: input.taxIdKind,
        office: Boolean(input.taxOffice),
        alias: Boolean(input.einvoiceAlias),
        email: Boolean(input.billingEmail),
      })
      revalidatePath(routes.settings.root)
      return ok('saved')
    },
  )
}
