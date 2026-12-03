/* WHAT THE COMMITMENT PAGE READS BESIDE THE ROW (W3-L2, 26 Sep 2026; w3-register.md §4.2–§4.3;
   BUILD-SPEC-W3-7 V2 — a new page query belongs to the lane that writes it).

   Three facts the record page needs and `CommitmentRow` does not carry yet:
     · `termsPending` — the terms still "Not entered yet" (0206 `register.commitment.terms_pending`,
       plan F5). Stored, never inferred: a defaulted `false` cannot say whether anyone chose it
       (A3 W3-D1). When `CommitmentRow` carries the list (A3 §5.5, the Commitments lane's query),
       the page reads it from there and this read goes;
     · `names` — who changed the terms, by id, for the History fold's "{name} changed {n} terms on
       {date}." (`register.member_name`, the function the verified-by column already uses);
     · `marketReferenceId` — the latest reference a verification filed (ADR-14), shown once, in a
       Details fold, and only while the record is verified.

   One transaction in the organisation's own session: RLS answers another organisation's id as no
   row at all (Invariant 14). Read only; nothing here writes. */
import type { TenantContext } from '@/lib/auth/session'
import { asRegisterTenant, one, raw, rows } from './sql'

export type RecordFacts = {
  termsPending: string[]
  names: ReadonlyMap<string, string>
  marketReferenceId: string | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function recordFacts(ctx: TenantContext, commitmentId: string): Promise<RecordFacts | null> {
  if (!UUID.test(commitmentId)) return null
  return asRegisterTenant(ctx, async (tx) => {
    const row = await one<{ terms_pending: string[] | null; reference: string | null }>(
      tx,
      raw`select c.terms_pending,
                 (select cr.market_reference_id::text from register.commitment_reference cr
                   where cr.commitment_id = c.id
                   order by cr.commitment_version desc, cr.created_at desc
                   limit 1) as reference
            from register.commitment c
           where c.id = ${commitmentId}::uuid`,
    )
    if (!row) return null
    const people = await rows<{ user_id: string; name: string | null }>(
      tx,
      raw`select distinct r.changed_by::text as user_id, register.member_name(r.changed_by) as name
            from register.commitment_revision r
           where r.commitment_id = ${commitmentId}::uuid and r.changed_by is not null`,
    )
    return {
      termsPending: Array.isArray(row.terms_pending) ? row.terms_pending.map(String) : [],
      names: new Map(people.filter((p) => p.name).map((p) => [p.user_id, p.name as string])),
      marketReferenceId: row.reference ?? null,
    }
  })
}
