/* Sumsub's webhook events, as the app reads them (Round 4 · Part 3 · Stage A, lane L4; ADR-0017 §3 decisions 3 and 6).
   PURE.

   An event says WHICH applicant changed, never what it is now: the handler re-fetches the applicant (lib/identity/
   record.ts `refreshVendorRef`). So the mapping is small — which event types make the app look again, and where the
   applicant id is. The id is read from the payload when the inbox still holds it, else from the event id the verifier
   composed (`<type>:<applicantId>:<createdAtMs>`, lib/webhooks/verify/sumsub.ts) — a Sumsub payload is NULLED once
   processed (1300's CHECK), so a replay has only the id. First draft of the type list, to confirm in stage E. */

/** The applicant moved: submitted, pre-checked, on hold, reviewed, a workflow finished, reset by Sumsub, or its
 *  ongoing monitoring found something (Sumsub re-reviews a monitored AML applicant and sends applicantReviewed). */
export const SUMSUB_REFRESH_TYPES = [
  'applicantPending',
  'applicantPrechecked',
  'applicantOnHold',
  'applicantReviewed',
  'applicantWorkflowCompleted',
  'applicantReset',
] as const

export type SumsubRefreshType = (typeof SUMSUB_REFRESH_TYPES)[number]

export function isRefreshType(type: string): type is SumsubRefreshType {
  return (SUMSUB_REFRESH_TYPES as readonly string[]).includes(type)
}

/** The applicant an event is about: the payload's `applicantId`, else the event id's second part. Null when neither
 *  names one (the verifier's `<type>:sha256:<hex>` fallback). */
export function applicantIdOf(eventId: string, payload: Record<string, unknown> | null): string | null {
  const fromPayload = payload && typeof payload.applicantId === 'string' ? payload.applicantId : null
  const candidate = fromPayload ?? (() => {
    const parts = eventId.split(':')
    return parts.length >= 3 && parts[1] !== 'sha256' ? parts[1]! : null
  })()
  return candidate && /^[A-Za-z0-9]{1,64}$/.test(candidate) ? candidate : null
}
