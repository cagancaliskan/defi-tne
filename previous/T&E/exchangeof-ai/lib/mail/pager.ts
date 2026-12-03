/* THE PAGER — always the `ops.internal_alert` row; for Sev-1 and Sev-2 also PagerDuty, with an email to OPS_ALERT_TO when
   PagerDuty cannot be reached (Round 4 · Part 3 · Stage A, lane L2; plan "PART 3", "Mail/chat/pager": "pager = PagerDuty
   Events v2 for Sev-1/2 (email fallback `OPS_ALERT_TO`), always the `ops.internal_alert` row"; ADR-0017 §3 decision 4;
   CONNECT LIST row 10).

   `recordInternalAlert` is the row both pagers write (the mock and adapters/real/pager.ts), on the adapters' login
   connection outside the caller's transaction, with the id the mock always derived (uuid v5 of code, ref and summary),
   so a job that pages twice for the same thing writes one row. Staff read it on the register-ops page.

   `pagerDutyEvent` builds the Events v2 `trigger` body — pure, tested; `dedup_key` is the alert row's id, so PagerDuty
   folds a repeat into the open incident. The network call is adapters/real/pager.ts's (a stub until stage D).

   The email fallback is an operator mail, not a catalogue one: plain text for T&E's own on-call, no template, no secret
   (lib/mail/outbox.ts `queueOperatorMail`), so a page never waits on a translation. */
import { adapterSql } from '@/adapters/shared/db'
import type { InternalPager } from '@/adapters/types'
import { clock } from '@/lib/clock'
import { stableId } from '@/lib/ids'

export type PageAlert = Parameters<InternalPager['page']>[0]

const SEVERITY = { sev1: 1, sev2: 2, sev3: 3 } as const

/** The `ops.internal_alert` row's id for an alert (the namespace the mock pager always used). */
export function internalAlertIdFor(alert: Pick<PageAlert, 'code' | 'ref' | 'summary'>): string {
  return stableId('mock_internal_alert', `${alert.code}:${alert.ref ?? ''}:${alert.summary}`)
}

/** Write (or find) the alert's row. Idempotent. */
export async function recordInternalAlert(alert: PageAlert): Promise<{ alertId: string }> {
  const alertId = internalAlertIdFor(alert)
  const rows = await adapterSql()<{ id: string }[]>`
    INSERT INTO ops.internal_alert (id, severity, title, body, subject_ref, paged_at)
    VALUES (${alertId}, ${SEVERITY[alert.severity]}, ${alert.code}, ${alert.summary}, ${alert.ref ?? null}, ${clock().iso()}::timestamptz)
    ON CONFLICT (id) DO UPDATE SET title = ops.internal_alert.title
    RETURNING id
  `
  return { alertId: rows[0]!.id }
}

/** Sev-1 and Sev-2 wake someone; Sev-3 is a row and a morning's reading. */
export function pagesSomeone(severity: PageAlert['severity']): boolean {
  return severity === 'sev1' || severity === 'sev2'
}

/** The PagerDuty Events API v2 `trigger` body (https://developer.pagerduty.com/docs/events-api-v2/trigger-events/).
 *  `routing_key` is the integration key, read only where the call is made. */
export function pagerDutyEvent(alert: PageAlert, alertId: string, routingKey: string): Record<string, unknown> {
  return {
    routing_key: routingKey,
    event_action: 'trigger',
    dedup_key: alertId,
    payload: {
      summary: `${alert.code}: ${alert.summary}`.slice(0, 1024),
      source: 'exchangeof-ai',
      severity: alert.severity === 'sev1' ? 'critical' : alert.severity === 'sev2' ? 'error' : 'warning',
      component: alert.code.split('.')[0] ?? alert.code,
      custom_details: { code: alert.code, ref: alert.ref ?? null, internal_alert_id: alertId },
    },
  }
}

/** The operator mail sent to OPS_ALERT_TO when PagerDuty cannot take a Sev-1 or Sev-2. Plain text, no secret. */
export function fallbackMail(alert: PageAlert, alertId: string, why: string): { subject: string; body: string } {
  const sev = alert.severity.replace('sev', 'Sev-')
  return {
    subject: `${sev} ${alert.code}`,
    body: [
      `${sev} page: ${alert.code}`,
      alert.summary,
      alert.ref ? `Reference: ${alert.ref}` : null,
      `Internal alert: ${alertId}`,
      `PagerDuty did not take this page (${why}); this mail is the fallback.`,
    ].filter((l): l is string => l !== null).join('\n'),
  }
}
