/* domain/clock — pure DateMath (P3e). No I/O, no ambient clock, deterministic. The
   RUNTIME clock is `lib/clock.ts` (P0's `Clock`/`SystemClock`/`FixedClock`); this module
   is the calendar arithmetic it and every other package import — most notably
   domain/lifecycle/clocks.ts, which already codes against `addBusinessDays` and
   `businessDaysBetween`'s exact signatures below. docs/design/panel/integrity.md §3.15. */
export * from './types'
export {
  addCalendarDays,
  civilFromDays,
  dateOfIsoZ,
  daysFromCivil,
  diffCalendarDays,
  epochDayOf,
  epochMsOfIsoZ,
  formatIsoDate,
  isoDateOfEpochDay,
  isoZOfEpochMs,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  parseIsoDate,
  weekdayOf,
} from './civil'
export {
  HOLIDAY_TABLE_MAX,
  HOLIDAY_TABLE_MIN,
  isHoliday,
  trFixedHolidays,
  TR_RELIGIOUS_HOLIDAYS_EST,
  usFederalHolidays,
  type Holiday,
} from './holidays'
export { addBusinessDays, BUSINESS_HOUR_END, BUSINESS_HOUR_START, businessDaysBetween, businessHoursBetween, isBusinessDay } from './business'
export { executionWindow, payoutDeadline, printWindow, quoteValidity, transferBy } from './deadlines'
export { localWallClockToUtcMs, nextMondayEight, tenantLocal, type TenantLocal } from './timezone'

export const VERSION = 'clock-v0'
