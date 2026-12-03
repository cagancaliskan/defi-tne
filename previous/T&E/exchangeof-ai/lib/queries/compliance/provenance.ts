/* View-model for `/compliance/provenance` — 08 §2.3: any "yes" on the eight declaration
   questions routes to manual review; a credit-broker "yes" auto-rejects the listing on the
   spot (0009's trigger) and is shown here for the record; retention 8 years
   (`retain_until`). */
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, toIsoDate, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface ProvenanceRow {
  id: string
  tenantId: string
  tenantName: string
  listingId: string
  signedAt: string
  promotionalAny: boolean
  grantedAny: boolean
  thirdPartyAcquired: boolean
  fromCreditBroker: boolean
  retainUntil: string
  decision: 'cleared' | 'rejected' | null
  reviewedAt: string | null
}

export interface ProvenanceView {
  asOf: string
  manualReview: ProvenanceRow[]
  creditBrokerRejects: ProvenanceRow[]
}

function toRow(r: {
  id: string; tenant_id: string; tenant_name: string; listing_id: string; signed_at: unknown
  promotional_any: boolean; granted_any: boolean; third_party_acquired: boolean; from_credit_broker: boolean
  retain_until: unknown; decision: 'cleared' | 'rejected' | null; reviewed_at: unknown
}): ProvenanceRow {
  return {
    id: r.id, tenantId: r.tenant_id, tenantName: r.tenant_name, listingId: r.listing_id,
    signedAt: toIso(r.signed_at as never) as string, promotionalAny: r.promotional_any, grantedAny: r.granted_any,
    thirdPartyAcquired: r.third_party_acquired, fromCreditBroker: r.from_credit_broker,
    retainUntil: toIsoDate(r.retain_until as never) as string, decision: r.decision, reviewedAt: toIso(r.reviewed_at as never),
  }
}

export async function provenanceView(session: AppSession): Promise<ProvenanceView> {
  const now = clock().iso()
  return readAsCompliance(session, needOf('compliance/provenance.provenanceView'), async (tx) => {
    const base = raw`
      select d.id, d.tenant_id, t.display_name as tenant_name, d.listing_id, d.signed_at,
             d.promotional_any, d.granted_any, d.third_party_acquired, d.from_credit_broker,
             d.retain_until, d.decision, d.reviewed_at
        from compliance.provenance_declaration d
        join core.tenant t on t.id = d.tenant_id
    `
    const manual = await rows<Parameters<typeof toRow>[0]>(tx, raw`${base} where d.manual_review and d.decision is null order by d.signed_at asc`)
    const creditBroker = await rows<Parameters<typeof toRow>[0]>(tx, raw`${base} where d.from_credit_broker order by d.signed_at desc limit 30`)
    return { asOf: now, manualReview: manual.map(toRow), creditBrokerRejects: creditBroker.map(toRow) }
  })
}
