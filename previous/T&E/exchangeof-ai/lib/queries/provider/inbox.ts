/* View-model for `/provider` — the inbox: every consent request addressed to this
   provider's authorities (P5G-provider.md build item 1). The read is
   `market.v_provider_consent_request` (0016_provider_read_path.sql): a security-barrier
   view filtered to `consent_authority.provider_tenant_id = core.current_tenant()`, exposing
   only the columns this portal renders. The wave-2 query INNER JOINed `market.listing` and
   `core.tenant`, which no policy opens to a provider, so RLS dropped every row and every
   authority saw an empty inbox (P5-G#1). Unanswered requests sort first. Both parties
   render as their KYB-tier label — never a tenant name (19 §5's own framing: the provider is a party to the CONSENT, not to the
   seller's or buyer's identity). */
import { clock } from '@/lib/clock'
import { asProvider, raw, rows, toIso } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface InboxRow {
  consentRequestId: string
  sliceId: string
  listingId: string
  instrument: string
  sellerKybTier: string
  buyerKybTier: string
  units: string
  unit: string
  channel: string
  sentAt: string
  daysSinceSent: number
  transferBy: string | null
  state: 'sent' | 'consented' | 'refused' | 'expired'
  hasLetter: boolean
  hasSchedule: boolean
  /** When the running day count was read (the business clock), ISO-Z. */
  observedAt: string
}

export async function inbox(session: AppSession): Promise<InboxRow[]> {
  const found = await asProvider(session, (tx) =>
    rows<{
      id: string; slice_id: string; listing_id: string; instrument: string
      seller_kyb: string; buyer_kyb: string; units: string; unit: string
      channel: string; sent_at: unknown; days_since_sent: number; transfer_by: string | null
      state: string; has_letter: boolean; has_schedule: boolean
    }>(
      tx,
      raw`
        select v.consent_request_id as id, v.slice_id, v.listing_id, v.instrument::text as instrument,
               v.seller_kyb_tier::text as seller_kyb, v.buyer_kyb_tier::text as buyer_kyb,
               v.units::text as units, v.unit, v.channel, v.sent_at,
               floor(extract(epoch from (ops.now() - v.sent_at)) / 86400)::int as days_since_sent,
               to_char(v.transfer_by, 'YYYY-MM-DD') as transfer_by, v.state, v.has_letter, v.has_schedule
          from market.v_provider_consent_request v
         order by (v.state = 'sent') desc, v.sent_at desc
      `,
    ),
  )
  const observedAt = clock().iso()
  return found.map((r) => ({
    consentRequestId: r.id,
    sliceId: r.slice_id,
    listingId: r.listing_id,
    instrument: r.instrument,
    sellerKybTier: r.seller_kyb,
    buyerKybTier: r.buyer_kyb,
    units: r.units,
    unit: r.unit,
    channel: r.channel,
    sentAt: toIso(r.sent_at as never) ?? '',
    daysSinceSent: r.days_since_sent,
    transferBy: r.transfer_by,
    state: r.state as InboxRow['state'],
    hasLetter: r.has_letter,
    hasSchedule: r.has_schedule,
    observedAt,
  }))
}
