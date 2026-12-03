/* The named clocks the plan and corpus 20 §3 fix: `≤5 business days`, `same day`,
   `≤10 business days`, `28 days`, `≤2 business days`. */
import { addBusinessDays } from './business'
import { addCalendarDays, dateOfIsoZ, epochMsOfIsoZ, isoZOfEpochMs, MS_PER_DAY, MS_PER_HOUR } from './civil'
import type { Calendar, IsoDate, IsoZ } from './types'

/** `transfer_by = expires_on − cycleDays` (calendar days; 20 §3). */
export function transferBy(expiresOn: IsoDate, cycleDays: number): IsoDate {
  return addCalendarDays(expiresOn, -Math.round(cycleDays))
}

/** Invariant 2: `funds_collected_at + 28 calendar days` — NEVER business days. */
export function payoutDeadline(fundsCollectedAt: IsoZ): IsoZ {
  return isoZOfEpochMs(epochMsOfIsoZ(fundsCollectedAt) + 28 * MS_PER_DAY)
}

/** ADR-12 / 20 §4 Mode 2: quote validity counts from reveal, `+48h`. */
export function quoteValidity(revealAt: IsoZ): IsoZ {
  return isoZOfEpochMs(epochMsOfIsoZ(revealAt) + 48 * MS_PER_HOUR)
}

/** Invariant 3 / 20 §4: `consented_at + 10 business days` before `failed_execution`
 *  becomes reachable. Matches domain/lifecycle's `executionDeadline` (same formula,
 *  independently owned). */
export function executionWindow(consentedAt: IsoZ, calendar: Calendar = 'US'): IsoDate {
  return addBusinessDays(dateOfIsoZ(consentedAt), 10, calendar)
}

/** integrity.md §1.12 `g_printed` advisory SLA: `settled_at + 2 business days`. */
export function printWindow(settledAt: IsoZ, calendar: Calendar = 'US'): IsoDate {
  return addBusinessDays(dateOfIsoZ(settledAt), 2, calendar)
}
