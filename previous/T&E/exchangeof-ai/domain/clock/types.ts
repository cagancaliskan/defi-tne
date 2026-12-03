/* Shared types for domain/clock — P3e ("domain: alerts, audit, clock, copygate").
   Pure, no I/O; see docs/design/panel/integrity.md §3.15 and the P3e brief.

   `IsoDate`/`IsoZ` mirror the shape domain/lifecycle and domain/strand each parse
   independently. This module carries its own copy rather than importing a sibling
   package's internals, so P3e has no build-order dependency on P3b/P3d (and vice versa —
   domain/lifecycle's `clocks.ts` already imports `addBusinessDays`/`businessDaysBetween`
   FROM here, so the dependency direction runs the other way). */

export type IsoDate = string // 'YYYY-MM-DD'
export type IsoZ = string // 'YYYY-MM-DDTHH:mm:ss(.sss)?Z'

/** The two business-day calendars the plan names (lifecycle 20 §3/§4, Invariant 3). */
export type Calendar = 'TR' | 'US'

/** The six timezones alerts/digest scheduling and tenant-local SLA math need
 *  (P3e brief §"clock / DateMath"). */
/** Every zone the fixed offset table in ./timezone.ts carries, in one place. */
export const TIMEZONES = [
  'Europe/Istanbul', 'UTC', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Europe/Amsterdam',
] as const
export type Timezone = (typeof TIMEZONES)[number]

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ISO_Z_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?Z$/

export function isIsoDate(s: unknown): s is IsoDate {
  return typeof s === 'string' && ISO_DATE_RE.test(s)
}

export function isIsoZ(s: unknown): s is IsoZ {
  return typeof s === 'string' && ISO_Z_RE.test(s)
}

export function assertIsoDate(s: string): asserts s is IsoDate {
  if (!isIsoDate(s)) throw new TypeError(`domain/clock: expected YYYY-MM-DD, got ${JSON.stringify(s)}`)
}

export function assertIsoZ(s: string): asserts s is IsoZ {
  if (!isIsoZ(s)) throw new TypeError(`domain/clock: expected ISO 8601 ending in Z, got ${JSON.stringify(s)}`)
}
