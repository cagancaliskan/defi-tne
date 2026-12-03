/* Instant and calendar arithmetic without a Date (Invariant 9: `new Date()` is banned outside lib/clock.ts, and
   `new Date(ms)` is the same AST node). Moved here from adapters/mock/rules.ts unchanged (Round 4 · Part 3, lane L1),
   because the shared token bucket needs them and shared code never imports a mock; rules.ts re-exports them.
   Howard Hinnant's days_from_civil / civil_from_days — exact for every date in range, no timezone, no DST, no float. */
import type { IsoZ } from '@/adapters/types'

/** `2026-09-14T09:00:00Z` and `2026-09-14T09:00:00.000Z` are the same instant; lexical
 *  comparison needs them to be the same string. */
export function normaliseZ(iso: IsoZ): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d{1,3})\d*)?Z$/.exec(iso)
  if (!m) throw new TypeError(`adapters/mock: expected ISO 8601 ending in Z, got ${JSON.stringify(iso)}`)
  return `${m[1]}T${m[2]}.${(m[3] ?? '').padEnd(3, '0')}Z`
}

export function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y
  const era = Math.floor(yy / 400)
  const yoe = yy - era * 400
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

export function civilFromDays(z: number): { y: number; m: number; d: number } {
  const zz = z + 719468
  const era = Math.floor(zz / 146097)
  const doe = zz - era * 146097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365)
  const y = yoe + era * 400
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1
  const m = mp + (mp < 10 ? 3 : -9)
  return { y: m <= 2 ? y + 1 : y, m, d }
}

/** `2026-09-14T09:00:00.000Z` + 14 days, keeping the time of day. */
export function addDaysToIsoZ(iso: IsoZ, days: number): IsoZ {
  const normalised = normaliseZ(iso)
  const [date, time] = normalised.split('T')
  const [y, m, d] = date.split('-').map((s) => parseInt(s, 10))
  const c = civilFromDays(daysFromCivil(y, m, d) + days)
  return `${String(c.y).padStart(4, '0')}-${String(c.m).padStart(2, '0')}-${String(c.d).padStart(2, '0')}T${time}`
}

/** `YYYY-MM-DD` + N days. */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map((s) => parseInt(s, 10))
  const c = civilFromDays(daysFromCivil(y, m, d) + days)
  return `${String(c.y).padStart(4, '0')}-${String(c.m).padStart(2, '0')}-${String(c.d).padStart(2, '0')}`
}

/** Seconds added to an ISO-Z instant (a hosted link's expiry), on the same calendar arithmetic. */
export function addSecondsToIsoZ(iso: IsoZ, seconds: number): IsoZ {
  const n = normaliseZ(iso)
  const [date, time] = n.split('T')
  const [hh, mm, rest] = time.split(':')
  const [ss, ms] = rest.replace('Z', '').split('.')
  const total = parseInt(hh, 10) * 3600 + parseInt(mm, 10) * 60 + parseInt(ss, 10) + Math.trunc(seconds)
  const dayShift = Math.floor(total / 86400)
  const within = ((total % 86400) + 86400) % 86400
  const day = addDaysToIsoDate(date, dayShift)
  const pad = (v: number) => String(v).padStart(2, '0')
  return `${day}T${pad(Math.floor(within / 3600))}:${pad(Math.floor((within % 3600) / 60))}:${pad(within % 60)}.${ms}Z`
}
