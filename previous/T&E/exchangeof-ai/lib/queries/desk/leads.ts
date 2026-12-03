/* View-model for `/desk/leads/{sellers,buyers}` (P5B-desk.md build item 3).

   Seller leads = desk.lead rows with side='seller' (commitments with an expected stranding
   and a named expiry ≥120 days, plus inbound) joined to the commitment for its label/instrument.
   Buyer leads = desk.lead rows with side='buyer' (orgs with on-demand spend on an instrument
   the desk already brokers via market.instrument_rule).

   The ≥$150k auto-creation job (`lib/jobs/desk.ts` realise_at_expiry sibling) writes
   source='auto_150k' rows here; this file only reads. */
import { raw, readAsDesk, rows, toIso } from './sql'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'

export interface LeadRow {
  id: string
  tenantId: string
  tenantName: string
  side: 'seller' | 'buyer'
  commitmentId: string | null
  commitmentLabel: string | null
  instrument: string | null
  projectedStrandingUsd: string | null
  currency: string
  source: string
  status: string
  ownerUserId: string | null
  ownerName: string | null
  note: string | null
  createdAt: string
}

/** `need` is the calling read's row in lib/queries/staff-reads.ts. */
async function leadsBySide(session: AppSession, side: 'seller' | 'buyer', need: readonly Permission[]): Promise<LeadRow[]> {
  return readAsDesk(session, need, (tx) =>
    rows<{
      id: string; tenant_id: string; tenant_name: string; commitment_id: string | null; commitment_label: string | null
      instrument: string | null; projected_stranding_usd: string | null; currency: string; source: string; status: string
      owner_user_id: string | null; owner_name: string | null; note: string | null; created_at: unknown
    }>(
      tx,
      raw`
        select l.id, l.tenant_id, t.display_name as tenant_name, l.commitment_id,
               c.label as commitment_label, coalesce(l.instrument::text, null) as instrument,
               l.projected_stranding_usd::text, l.currency, l.source, l.status,
               l.owner_user_id, u.name as owner_name, l.note, l.created_at
          from desk.lead l
          join core.tenant t on t.id = l.tenant_id
          left join register.commitment c on c.id = l.commitment_id
          left join auth."user" u on u.id = l.owner_user_id
         where l.side = ${side}
         order by l.created_at desc
      `,
    ).then((r) =>
      r.map((x) => ({
        id: x.id, tenantId: x.tenant_id, tenantName: x.tenant_name, side,
        commitmentId: x.commitment_id, commitmentLabel: x.commitment_label, instrument: x.instrument,
        projectedStrandingUsd: x.projected_stranding_usd, currency: x.currency, source: x.source, status: x.status,
        ownerUserId: x.owner_user_id, ownerName: x.owner_name, note: x.note, createdAt: toIso(x.created_at as never) ?? '',
      })),
    ),
  )
}

export function sellerLeads(session: AppSession): Promise<LeadRow[]> {
  return leadsBySide(session, 'seller', needOf('desk/leads.sellerLeads'))
}
export function buyerLeads(session: AppSession): Promise<LeadRow[]> {
  return leadsBySide(session, 'buyer', needOf('desk/leads.buyerLeads'))
}

export async function leadById(session: AppSession, id: string): Promise<LeadRow | null> {
  const need = needOf('desk/leads.leadById')
  const all = await readAsDesk(session, need, (tx) =>
    rows<{ side: 'seller' | 'buyer' }>(tx, raw`select side from desk.lead where id = ${id}::uuid`),
  )
  if (!all[0]) return null
  const list = await leadsBySide(session, all[0].side, need)
  return list.find((l) => l.id === id) ?? null
}
