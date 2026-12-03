/* The video check's door, mailed to the person's own address to open on a phone (Round 4 · Part 3 · Stage A, the SEAMS
   lane, item 3; lane L4's hand-over: "Send the link to my phone"; ADR-0017 §3 decision 6).

   The verify sheet's video step, once the J32 consent tick is on file, offers the door `/go/liveness?id=<checkId>` on
   this device and a second button, "Send the link to my phone". That button posts `sendLivenessLinkAction`
   (lib/actions/onboarding/kyb.ts), which queues `identity.liveness_link` (lib/mail/catalogue.ts) to the signed-in
   person's own address. The link is the app's own door, never the vendor's page: the door signs the person in first,
   checks the check is their organisation's and still waits for this step, and only then starts the vendor's session —
   so the link opens nothing for anyone else and the mail carries no secret (no sealed variable). One mail per person per
   check per day (`livenessLinkMailKey`): a second press the same day queues nothing new. Pure. */
import { goHref } from '@/lib/routes'

export const LIVENESS_LINK_MAIL = 'identity.liveness_link'

/** The outbox key of one person's mail for one check on one UTC day (`YYYY-MM-DD`). */
export function livenessLinkMailKey(checkId: string, userId: string, day: string): string {
  return `liveness_link:${checkId}:${userId}:${day}`
}

/** The link the mail carries: the app's own door for the check, under the app's origin, in the reader's language. */
export function livenessLinkMailUrl(origin: string, locale: 'en' | 'tr', checkId: string): string {
  return `${origin.replace(/\/+$/, '')}/${locale}${goHref('liveness', checkId)}`
}
