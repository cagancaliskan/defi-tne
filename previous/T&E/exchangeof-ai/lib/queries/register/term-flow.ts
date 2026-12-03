/* THE TERM FLOW'S READS (W3-L3, 26 Sep 2026; w3-register.md §4.4–§4.5; BUILD-SPEC-W3-7 V2: a new
   page query belongs to the lane that creates it).

   Two reads, both in the organisation's own tenant session, so RLS answers another
   organisation's id as nothing (Invariant 14):

     · `termFlowOf(ctx, id)` — one commitment, and the terms it still has "Not entered yet"
       (0206 `terms_pending`), read in ONE transaction: the version the screen saves against
       (`commitment_changed` otherwise) is the version whose values the screen shows. When W3-L1
       adds `termsPending` to `CommitmentRow` (w3-register.md §5.5) this collapses to
       `commitmentById`.
     · `storedOrderForm(ctx, documentId)` — an Order Form this organisation stored through the
       upload handler (lib/actions/register/order-form-handler.ts), named by the `?document=`
       the handler's no-JavaScript answer adds to the form's address. Its fingerprint is what the
       dropzone shows; the save re-checks the id itself (`saveBasicsIn`: `not_found`).

   Reads only; nothing here writes, and nothing here is a verb a staff seat reaches. */
import type { TenantContext } from '@/lib/auth/session'
import { commitmentByIdIn, type CommitmentRow } from './commitments'
import { asRegisterTenant, one, raw } from './sql'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type TermFlowRow = {
  row: CommitmentRow
  /** The terms not entered yet, as stored (0206), in the order the database holds them. */
  pending: string[]
}

export async function termFlowOf(ctx: TenantContext, id: string): Promise<TermFlowRow | null> {
  if (!UUID.test(id)) return null
  return asRegisterTenant(ctx, async (tx) => {
    const row = await commitmentByIdIn(tx, id)
    if (!row) return null
    const p = await one<{ terms_pending: string[] | null }>(tx, raw`select terms_pending from register.commitment where id = ${id}::uuid`)
    return { row, pending: [...(p?.terms_pending ?? [])] }
  })
}

export type StoredOrderForm = { documentId: string; sha256: string }

export async function storedOrderForm(ctx: TenantContext, documentId: string): Promise<StoredOrderForm | null> {
  if (!UUID.test(documentId)) return null
  const r = await asRegisterTenant(ctx, (tx) =>
    one<{ id: string; sha256: string }>(
      tx,
      raw`select d.id::text as id, d.sha256
            from core.document d
           where d.id = ${documentId}::uuid
             and d.kind = 'order_form'
             and d.tenant_id = core.current_tenant()`,
    ),
  )
  return r ? { documentId: r.id, sha256: String(r.sha256).trim().toLowerCase() } : null
}
