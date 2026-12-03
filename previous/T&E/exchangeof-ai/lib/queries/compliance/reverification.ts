/* View-model for `/compliance/reverification` — 08 §2.5: annual KYB expiry (listings
   suspend at expiry), monthly full screen + adverse media, 24h attestation hard-fails
   (re-polled every 24h; a hard fail suspends listings within one cycle — Invariant 6), and
   event-driven re-KYB (a payout-destination change reopens KYB with listings held —
   compliance.kyb_check.event_trigger, written by the 0009 trigger).

   A READ THAT FAILS THROWS (debt register #37, Round 4 · Part 2). The two lists below used to end
   in `.catch(() => [])`, so a failed read drew as "nothing due" — and inside one transaction the
   next statement failed anyway. The page now shows its error state instead. The hard-fail list
   compared `result` with 'hard_fail', a value `market.attestation_poll`'s CHECK never admits
   ('ok' | 'fail', 0007): it now reads 'fail', the attestation's failing poll (found while
   closing #37). */
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface AnnualExpiryRow {
  kybCheckId: string
  tenantId: string
  tenantName: string
  expiresAt: string
  daysToExpiry: number
}

export interface EventTriggeredRow {
  kybCheckId: string
  tenantId: string
  tenantName: string
  eventTrigger: string
  createdAt: string
}

export interface AttestationHardFailRow {
  pollId: string
  listingId: string
  tenantId: string
  tenantName: string
  polledAt: string
  raw: unknown
}

export interface MonthlyScreenRow {
  screenId: string
  tenantId: string
  tenantName: string
  screenedAt: string
  result: 'clear' | 'near_miss' | 'hit'
  adverseMedia: string | null
}

export interface ReverificationView {
  asOf: string
  annualExpiry: AnnualExpiryRow[]
  eventTriggered: EventTriggeredRow[]
  attestationHardFails: AttestationHardFailRow[]
  monthlyFullScreen: MonthlyScreenRow[]
}

export async function reverificationQueues(session: AppSession): Promise<ReverificationView> {
  const now = clock().iso()
  return readAsCompliance(session, needOf('compliance/reverification.reverificationQueues'), async (tx) => {
    const annual = await rows<{ id: string; tenant_id: string; tenant_name: string; expires_at: unknown; days_to_expiry: number }>(
      tx,
      raw`
        select k.id, k.tenant_id, t.display_name as tenant_name, k.expires_at,
               ceil(extract(epoch from (k.expires_at - ops.now())) / 86400)::int as days_to_expiry
          from compliance.kyb_check k
          join core.tenant t on t.id = k.tenant_id
         where k.status = 'cleared' and k.expires_at is not null and k.expires_at <= ops.now() + interval '60 days'
         order by k.expires_at asc
      `,
    )

    const eventTriggered = await rows<{ id: string; tenant_id: string; tenant_name: string; event_trigger: string; created_at: unknown }>(
      tx,
      raw`
        select k.id, k.tenant_id, t.display_name as tenant_name, k.event_trigger, k.created_at
          from compliance.kyb_check k
          join core.tenant t on t.id = k.tenant_id
         where k.status = 'pending' and k.event_trigger is not null
         order by k.created_at asc
      `,
    )

    const hardFails = await rows<{ id: string; listing_id: string; tenant_id: string; tenant_name: string; polled_at: unknown; raw: unknown }>(
      tx,
      raw`
        select p.id, p.listing_id, l.tenant_id, t.display_name as tenant_name, p.polled_at, p.raw
          from market.attestation_poll p
          join market.listing l on l.id = p.listing_id
          join core.tenant t on t.id = l.tenant_id
         where p.result = 'fail' and p.polled_at > ops.now() - interval '24 hours'
         order by p.polled_at desc
      `,
    )

    const monthly = await rows<{ id: string; tenant_id: string; tenant_name: string; screened_at: unknown; result: 'clear' | 'near_miss' | 'hit'; adverse_media_result: string | null }>(
      tx,
      raw`
        select s.id, s.tenant_id, t.display_name as tenant_name, s.screened_at, s.result, k.adverse_media_result
          from compliance.sanctions_screen s
          join core.tenant t on t.id = s.tenant_id
          left join lateral (select adverse_media_result from compliance.kyb_check where tenant_id = s.tenant_id order by created_at desc limit 1) k on true
         where s.subject_type = 'org' and s.screened_at > ops.now() - interval '35 days' and s.delta_run = false
         order by s.screened_at desc
         limit 50
      `,
    )

    return {
      asOf: now,
      annualExpiry: annual.map((r) => ({ kybCheckId: r.id, tenantId: r.tenant_id, tenantName: r.tenant_name, expiresAt: toIso(r.expires_at as never) as string, daysToExpiry: r.days_to_expiry })),
      eventTriggered: eventTriggered.map((r) => ({ kybCheckId: r.id, tenantId: r.tenant_id, tenantName: r.tenant_name, eventTrigger: r.event_trigger, createdAt: toIso(r.created_at as never) as string })),
      attestationHardFails: hardFails.map((r) => ({ pollId: r.id, listingId: r.listing_id, tenantId: r.tenant_id, tenantName: r.tenant_name, polledAt: toIso(r.polled_at as never) as string, raw: r.raw })),
      monthlyFullScreen: monthly.map((r) => ({ screenId: r.id, tenantId: r.tenant_id, tenantName: r.tenant_name, screenedAt: toIso(r.screened_at as never) as string, result: r.result, adverseMedia: r.adverse_media_result })),
    }
  })
}
