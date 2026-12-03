/* The alerts job's pure half (lib/jobs/alerts.ts does the I/O): who receives a decision on
   which channel, the severity a row carries, the DB suppression vocabulary, and the mail
   variables formatted by fmt-v0. Importable without a database, so the job fixture test
   runs in the unit suite. 05 §2.8; Invariant 21. */
import type { AlertDecision } from '@/domain/alerts'
import { dec, type Decimal } from '@/domain/decimal'
import type { AlertType } from '@/domain/enums'
import { dateOnly, money, pct, stamp } from '@/lib/fmt/fmt-v0'

/** Seats that receive customer alert email (05 §2.8 names the finance CC; the base audience
 *  is our choice: the people who administer the register — `[EST]`, see the report). */
export const ALERT_EMAIL_ROLES = ['owner', 'admin', 'finops'] as const
export const CC_ROLE_SEATS: Record<string, readonly string[]> = { finance: ['finance'] }

/** The DB suppression vocabulary (0005 CHECK) for domain/alerts' reasons. */
export const SUPPRESSION_CODE: Record<'open_deal' | 'forecast_quality_low', 'open_desk_engagement' | 'forecast_low_quality'> = {
  open_deal: 'open_desk_engagement',
  forecast_quality_low: 'forecast_low_quality',
}

export type Member = { userId: string; email: string; locale: 'en' | 'tr'; role: string }

export type DeliveryPlan = { channel: 'email' | 'slack' | 'in_app' | 'internal_page'; recipient: string; locale: 'en' | 'tr'; userId: string | null }

/** Pure: who gets a decision on which channel. A suppressed decision gets nothing. */
export function planDeliveries(d: AlertDecision, members: readonly Member[], tenantSlug: string): DeliveryPlan[] {
  if (d.suppressed) return []
  const out: DeliveryPlan[] = []
  const seen = new Set<string>()
  const ccSeats = d.ccRoles.flatMap((r) => CC_ROLE_SEATS[r] ?? [r])
  for (const ch of d.channels) {
    if (ch === 'email') {
      for (const m of members) {
        if (!(ALERT_EMAIL_ROLES as readonly string[]).includes(m.role) && !ccSeats.includes(m.role)) continue
        const key = `email:${m.email}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push({ channel: 'email', recipient: m.email, locale: m.locale, userId: m.userId })
      }
    } else if (ch === 'slack') {
      out.push({ channel: 'slack', recipient: `slack:${tenantSlug}-alerts`, locale: members[0]?.locale ?? 'en', userId: null })
    } else if (ch === 'in_app') {
      out.push({ channel: 'in_app', recipient: 'in_app', locale: 'en', userId: null })
    } else {
      out.push({ channel: 'internal_page', recipient: 'ops.internal_alert', locale: 'en', userId: null })
    }
  }
  return out
}

/** Pure: the severity a row carries. `highest` priority is critical regardless of the rule. */
export function severityOf(d: AlertDecision, ruleSeverity: string | undefined): string {
  return d.priority === 'highest' ? 'critical' : (ruleSeverity ?? 'info')
}

export type CommitmentLabel = { id: string; label: string; currency: string; usdPerUnit: Decimal | null; endsOn: string; expectedUsd: string | null; remainingUsd: string | null; lockDate: string | null }

/** Pure: the template variables for one decision, formatted by fmt-v0. */
export function mailVars(d: AlertDecision, c: CommitmentLabel | undefined, extra: { provider?: string; lastSuccessAt?: string | null; model?: string; servedProvider?: string; oldRate?: string | null; newRate?: string | null; effectiveFrom?: string | null }): Record<string, string> {
  const detail = d.detail as Record<string, unknown>
  const usd = (v: unknown) => (v === null || v === undefined ? '—' : money(String(v), 'USD', 0))
  const label = c?.label ?? '—'
  const lock = c?.lockDate ? dateOnly(c.lockDate) : typeof detail.lockDate === 'string' ? dateOnly(detail.lockDate) : '—'
  switch (d.alertType as AlertType) {
    case 'strand_risk_opened':
      return { commitment: label, value: usd(detail.expectedStrandedUsd), observedAt: stamp(d.firedAt) }
    case 'strand_risk_critical':
      return { commitment: label, value: usd(c?.expectedUsd), lockDate: lock }
    case 'strand_lock_imminent':
      return { commitment: label, lockDate: lock, value: usd(c?.expectedUsd) }
    case 'commitment_expiring':
      return { commitment: label, endsOn: c ? dateOnly(c.endsOn) : '—', bucket: d.bucket, value: usd(c?.remainingUsd) }
    case 'run_rate_break':
      return { workload: label, value: detail.runRateUsd7d ? `${money(String(detail.runRateUsd7d), 'USD', 0)}/day` : '—', observedAt: stamp(d.firedAt) }
    case 'price_change_detected':
      return { model: extra.model ?? '—', oldValue: extra.oldRate ? `${money(extra.oldRate, 'USD', 2)}/M` : '—', newValue: extra.newRate ? `${money(extra.newRate, 'USD', 2)}/M` : '—', effectiveFrom: extra.effectiveFrom ? dateOnly(extra.effectiveFrom) : '—' }
    case 'ingest_stale':
      return { provider: extra.provider ?? '—', lastSuccessAt: extra.lastSuccessAt ? stamp(extra.lastSuccessAt) : '—' }
    case 'substitution_signal':
      return { model: extra.model ?? '—', servedProvider: extra.servedProvider ?? '—', value: detail.tokenizerDeltaPct ? pct(dec(String(detail.tokenizerDeltaPct)).times(100).toString(), 1) : '—' }
  }
}

