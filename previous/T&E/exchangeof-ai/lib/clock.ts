/* The only clock. Invariant 9: `new Date()` and `Date.now()` are banned by ESLint everywhere
   except this file and lib/fmt/**, and lint:fmt backs it up. A timestamp read from the
   ambient clock inside a page or a domain function is a fabricated observation — every
   figure carries the `observedAt` it was measured at, and every business "now" comes from
   here, so that `pnpm clock advance` (P1's DB override, ADR-17) moves the whole system at
   once and a seeded demo is reproducible.

   Usage:
     import { clock } from '@/lib/clock'
     const now = clock().iso()        // '2026-09-14T09:00:00.000Z'
     const today = clock().today()    // '2026-09-14'

   P1 plugs the database override in with `setClockProvider(() => dbBackedClock)`.
   Tests use `FixedClock`. */
import { isHardened } from '@/lib/env/app-env'

export interface Clock {
  /** The instant, as a Date. Prefer `iso()`; take a Date only to hand to a driver. */
  now(): Date
  /** `YYYY-MM-DD` in UTC. */
  today(): string
  /** ISO 8601 with milliseconds, always `Z`. The form every `observedAt` uses. */
  iso(): string
}

/** Real wall clock. The ONE place `new Date()` is legitimate. */
export class SystemClock implements Clock {
  now(): Date {
    return new Date()
  }
  today(): string {
    return this.iso().slice(0, 10)
  }
  iso(): string {
    return this.now().toISOString()
  }
}

/** A clock pinned to one instant. Seeds, tests and the golden fixture use it. */
export class FixedClock implements Clock {
  private readonly at: Date
  constructor(iso: string) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?Z$/.test(iso)) {
      throw new Error(`FixedClock: expected ISO 8601 ending in Z, got ${JSON.stringify(iso)}`)
    }
    this.at = new Date(iso)
  }
  now(): Date {
    return new Date(this.at.getTime())
  }
  today(): string {
    return this.iso().slice(0, 10)
  }
  iso(): string {
    return this.at.toISOString()
  }
}

/** A clock offset from another by whole milliseconds — `clock advance` in memory. */
export class OffsetClock implements Clock {
  constructor(
    private readonly base: Clock,
    private readonly offsetMs: number,
  ) {}
  now(): Date {
    return new Date(this.base.now().getTime() + this.offsetMs)
  }
  today(): string {
    return this.iso().slice(0, 10)
  }
  iso(): string {
    return this.now().toISOString()
  }
}

let provider: () => Clock = defaultProvider

/* THE DEMO CLOCK NEVER RUNS IN PRODUCTION (SECURITY-R1 SEC-048). MOCK_CLOCK=1 with CLOCK_EPOCH
   pins every business "now" — and `loadClockOverride()` (lib/db/client.ts) installs the pinned
   ops.clock_override row — so a production process started with the demo's .env would stop
   every expiry, hold, deadline and payout clock at the epoch. In production `clock()` is the
   wall clock whatever was installed; instrumentation.ts also refuses to start with MOCK_CLOCK=1.
   "Production" is a hardened tier, staging included (lib/env/app-env.ts; the e2e run is NODE_ENV=production with
   APP_ENV=dev, and keeps its pinned clock). app-env.ts has no imports, so client code may load it through here. */
function isProductionProcess(): boolean {
  return isHardened()
}

/* THE REAL DATE IS THE DEFAULT (round 3, plan "make it real" Part 4a). The demo clock is opt-in:
   only `MOCK_CLOCK=1` pins the business clock (to `ops.clock_override`, else `CLOCK_EPOCH`). With
   it unset or 0, `clock()` is the system clock in development too, and lib/db/withSession.ts
   hands that instant to SQL as `app.now`, so `ops.now()` agrees — provided no override row is
   left behind, which `assertClockCoherent()` (lib/db/client.ts) refuses at boot. The tests and
   the e2e run pin `MOCK_CLOCK=1` themselves (vitest configs, playwright.config.ts). */

/** True when the pinned demo clock is on (`MOCK_CLOCK=1`). Never in production: there the
 *  clock is the wall clock whatever is set, and the boot check refuses the switch. */
export function demoClockOn(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env.MOCK_CLOCK === '1' && !isHardened(env)
}

function defaultProvider(): Clock {
  // CLOCK_EPOCH pins the process clock for seeds and demos when MOCK_CLOCK=1 and no DB
  // override has been installed yet. P1's provider replaces this at startup. Otherwise: the
  // real date.
  const epoch = process.env.CLOCK_EPOCH
  if (demoClockOn() && epoch) return new FixedClock(epoch)
  return system
}

const system = new SystemClock()

/** Install the clock the whole process will use. P1 wires the DB override here. */
export function setClockProvider(next: () => Clock): void {
  provider = next
}

/** Restore the default provider (tests). */
export function resetClockProvider(): void {
  provider = defaultProvider
}

/** The current clock. Call it at the moment you need the time, never cache the result. */
export function clock(): Clock {
  if (provider !== defaultProvider && process.env.MOCK_CLOCK === '1' && isProductionProcess()) return system
  return provider()
}

/** Milliseconds in a day, for date arithmetic that must not build Dates. */
export const DAY_MS = 86_400_000

/* CALENDAR DATES FOR A DATE PICKER (B1-C0, 26 Sep 2026; A3 §6.1). A calendar control works in
   the browser's LOCAL days: the day it shows as "1 March" is local midnight of 1 March, whatever
   the zone. The product's dates are `YYYY-MM-DD` strings, which are no zone at all. These two are
   the only bridge between them, and they live here because building a Date is this file's alone
   (rule 4) — `components/app/date-field.tsx` takes and gives ISO strings and never builds one.
   Neither reads the clock: a calendar date is a value, not an observation. */

/** `YYYY-MM-DD` (or the date part of an ISO instant) → that calendar day at LOCAL midnight, for a
 *  calendar control. Undefined for anything that is not a real calendar date (`2026-02-30`). */
export function calendarDateOf(iso: string | null | undefined): Date | undefined {
  const m = typeof iso === 'string' ? /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(iso) : null
  if (!m) return undefined
  const [y, mo, d] = [Number.parseInt(m[1], 10), Number.parseInt(m[2], 10), Number.parseInt(m[3], 10)]
  const date = new Date(y, mo - 1, d)
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : undefined
}

/** A calendar control's day (a local Date) → `YYYY-MM-DD`, read in LOCAL time, so the day picked
 *  is the day saved whatever the zone. */
export function isoDateOf(date: Date): string {
  const pad = (n: number, w: number) => String(n).padStart(w, '0')
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`
}
