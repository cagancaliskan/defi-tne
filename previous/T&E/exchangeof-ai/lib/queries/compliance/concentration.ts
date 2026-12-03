/* View-model for `/compliance/concentration` — 08 §2.1/threats A4–A5: buyer 20%/quarter/
   instrument, amber seller 20%, contributor 30%, pair 40%, new-seller 90-day caps; the
   TM5 "one buyer > 70% of a seller's 30-day volume" signal; the card cap $25k/month until
   90 clean days. Reads `compliance.concentration_snapshot`, written by the `concentration`
   job (lib/jobs/compliance.ts) — this page never recomputes the shares itself.

   The card-cap read no longer ends in `.catch(() => [])` (debt register #37, Round 4 · Part 2):
   a failed read is the page's error state, never "no customer has used its card cap". */
import { fact } from '@/content/facts'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIsoDate, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface ConcentrationRow {
  id: string
  asOf: string
  scope: string
  subjectRef: string
  share: string
  cap: string
  breached: boolean
  detail: unknown
}

export interface CardCapRow {
  tenantId: string
  tenantName: string
  monthToDateUsd: string
  capUsd: string
  cleanDays: number | null
}

export async function concentrationSnapshot(session: AppSession): Promise<{ asOf: string | null; rows: ConcentrationRow[] }> {
  return readAsCompliance(session, needOf('compliance/concentration.concentrationSnapshot'), async (tx) => {
    const latest = await rows<{ as_of: unknown }>(tx, raw`select max(as_of) as as_of from compliance.concentration_snapshot`)
    const asOf = latest[0]?.as_of ? toIsoDate(latest[0].as_of as never) : null
    if (!asOf) return { asOf: null, rows: [] }
    const out = await rows<{ id: string; as_of: unknown; scope: string; subject_ref: string; share: string; cap: string; breached: boolean; detail: unknown }>(
      tx,
      raw`select id, as_of, scope, subject_ref, share::text, cap::text, breached, detail from compliance.concentration_snapshot where as_of = ${asOf}::date order by breached desc, share desc`,
    )
    return {
      asOf,
      rows: out.map((r) => ({ id: r.id, asOf: toIsoDate(r.as_of as never) as string, scope: r.scope, subjectRef: r.subject_ref, share: r.share, cap: r.cap, breached: r.breached, detail: r.detail })),
    }
  })
}

export async function cardCapUsage(session: AppSession): Promise<CardCapRow[]> {
  const cap = fact('payments.card_buyer_monthly_cap_usd').value
  const out = await readAsCompliance(session, needOf('compliance/concentration.cardCapUsage'), (tx) =>
    rows<{ tenant_id: string; tenant_name: string; mtd_usd: string | null }>(
      tx,
      raw`
        select t.id as tenant_id, t.display_name as tenant_name,
               (select coalesce(sum(p.amount), 0)::text from market.payment_event p
                  join market.settlement s on s.id = p.settlement_id
                 where s.buyer_tenant_id = t.id and p.kind = 'collect'
                   and p.at >= date_trunc('month', ops.now())) as mtd_usd
          from core.tenant t
         where t.org_type = 'customer'
         order by t.display_name
      `,
    ),
  )
  return out.map((r) => ({ tenantId: r.tenant_id, tenantName: r.tenant_name, monthToDateUsd: r.mtd_usd ?? '0', capUsd: cap, cleanDays: null }))
}
