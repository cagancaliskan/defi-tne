/* Lifecycle clock arithmetic (ADR-01, ADR-12, Invariant 2). Business-day math (TR/US
   holiday calendars) is P3e's `domain/clock` (`DateMath`): this module codes against the
   P3d/P3e agreed interface —

     addBusinessDays(date: IsoDate, n: number, calendar: 'TR' | 'US'): IsoDate
     businessDaysBetween(a: IsoDate, b: IsoDate, calendar: 'TR' | 'US'): number

   — per the brief ("if it is not there yet, code against that signature"). Everything
   that is calendar-day or hour arithmetic (transfer_by, the 28-day payout window, the
   48h quote/revision windows) needs no calendar and is computed locally in `./time`. */
import { addBusinessDays, businessDaysBetween } from '@/domain/clock'
import { addDaysToDate, addDaysToZ, dateOfZ, diffDays, diffHours, type IsoDate, type IsoZ } from './time'

export type Calendar = 'TR' | 'US'

/** `transfer_by = expires_on − consent_cycle_days_p50` (calendar days). */
export function transferBy(expiresOn: IsoDate, consentCycleDays: number): IsoDate {
  return addDaysToDate(expiresOn, -Math.round(consentCycleDays))
}

/** `consented_at + 10 business days` (Invariant 3 / 20 §4 failed_execution trigger). */
export function executionDeadline(consentedAt: IsoZ, calendar: Calendar = 'US'): IsoDate {
  return addBusinessDays(dateOfZ(consentedAt), 10, calendar)
}

/** `funds_collected_at + 28 calendar days` (Invariant 2 — never business days). */
export function payoutDeadline(fundsCollectedAt: IsoZ): IsoZ {
  return addDaysToZ(fundsCollectedAt, 28)
}

/** How long a consented slice waits for the buyer's money after a failed collection before
 *  its units go back to the listing (ADR-04; SECURITY-R1 SEC-028). The DEFAULT the security
 *  round builds; the penalty charged to the buyer, if any, is the founder's call and is not
 *  built. */
export const FUNDING_WINDOW_BUSINESS_DAYS = 2

/** `consented_at + 2 business days`: the last day the buyer's retry can still fund a slice
 *  left at `consent_requested` with `funding_pending` (ADR-04). Past it, the slice expires
 *  with `exit_reason = 'funding_lapsed'` and its reserved units are released (SEC-028). */
export function fundingDeadline(consentedAt: IsoZ, calendar: Calendar = 'US'): IsoDate {
  return addBusinessDays(dateOfZ(consentedAt), FUNDING_WINDOW_BUSINESS_DAYS, calendar)
}

/** True once `today` is past the funding deadline (the deadline day itself still funds). */
export function fundingLapsed(consentedAt: IsoZ, today: IsoDate, calendar: Calendar = 'US'): boolean {
  return fundingDeadline(consentedAt, calendar) < today
}

/** `settled_at + 2 business days` (advisory print SLA, integrity §1.12 g_printed). */
export function printDeadline(settledAt: IsoZ, calendar: Calendar = 'US'): IsoDate {
  return addBusinessDays(dateOfZ(settledAt), 2, calendar)
}

/** Elapsed calendar days between a consent request and its resolution — the provider
 *  record's "median days_to_consent" metric (19 §9 provider profile). */
export function daysToConsent(sentAt: IsoZ, consentedAt: IsoZ): number {
  return diffDays(dateOfZ(sentAt), dateOfZ(consentedAt))
}

/** Elapsed wall-clock hours from listing intake to the slice's print — the "hours to
 *  close" desk metric (20 §11). */
export function hoursToClose(intakeAt: IsoZ, printedAt: IsoZ): number {
  return diffHours(intakeAt, printedAt)
}

/** Business days elapsed since `consentedAt`, TR/US calendar — for the failed_execution
 *  guard's diagnostic detail and for `/desk/executions` countdown displays. */
export function businessDaysSinceConsent(consentedAt: IsoZ, today: IsoDate, calendar: Calendar = 'US'): number {
  return businessDaysBetween(dateOfZ(consentedAt), today, calendar)
}

/* ── the buyer's confirmation (founder decision 4, D4; founder answer Q-F5, 25 Sep 2026) ────
   A buyer that chose the option confirms a Mode 1 match's price and units within two business
   days, or the transfer ends at no cost. After the first notice (at the match) it is reminded
   three times: when one business day is left, four hours before the deadline and one hour
   before it (mail; the Home row and the bell keep it on top meanwhile). */

/** How long a buyer has to confirm a Mode 1 price and units. Must equal the database's floor,
 *  `market.confirmation_window_business_days()` (tests/db/buyer-confirmation.test.ts). */
export const CONFIRMATION_WINDOW_BUSINESS_DAYS = 2

/** The buyer's business-day calendar: Turkey's holidays for a TR resident, else the US set. */
export function calendarForResidency(residency: string | null | undefined): Calendar {
  return (residency ?? '').trim().toUpperCase() === 'TR' ? 'TR' : 'US'
}

/** The last day to confirm: the match's UTC date plus two business days in the buyer's calendar.
 *  UTC is the database floor's own date (`ops.add_business_days(ops.now(), 2)` at UTC), so a
 *  holiday only ever lengthens the window. The database stamps `due_at` = the end of this day in
 *  the buyer's own timezone. */
export function confirmationDueOn(matchedAt: IsoZ, calendar: Calendar): IsoDate {
  return addBusinessDays(dateOfZ(matchedAt), CONFIRMATION_WINDOW_BUSINESS_DAYS, calendar)
}

/** True from the deadline instant on (the instant itself has passed the window). */
export function confirmationLapsed(dueAt: IsoZ, now: IsoZ): boolean {
  return Date.parse(now) >= Date.parse(dueAt)
}

/** The three reminders after the first notice (Q-F5): one business day left — the last day is a
 *  business day, so its start is 24 hours before the end — then four hours and one hour before. */
export const CONFIRMATION_REMINDERS = [
  { stage: 'day', hoursBefore: 24 },
  { stage: 'hours4', hoursBefore: 4 },
  { stage: 'hour1', hoursBefore: 1 },
] as const
export type ConfirmationReminderStage = (typeof CONFIRMATION_REMINDERS)[number]['stage']

/** The reminder due at `now`, or null: the LATEST stage whose moment has come while the window is
 *  still open. A run that missed a stage sends only the most recent one, never a burst of three;
 *  each stage is sent once (the caller keys the mail on the stage). */
export function confirmationReminderDue(dueAt: IsoZ, now: IsoZ): ConfirmationReminderStage | null {
  const end = Date.parse(dueAt)
  const at = Date.parse(now)
  if (!(at < end)) return null
  let due: ConfirmationReminderStage | null = null
  for (const r of CONFIRMATION_REMINDERS) if (at >= end - r.hoursBefore * 3_600_000) due = r.stage
  return due
}
