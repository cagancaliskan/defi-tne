/* The mock clock (ADR-17).

   Precedence, and it matters: `ops.clock_override` (what `pnpm clock advance` writes and
   what `ops.now()` reads in SQL) → `CLOCK_EPOCH` → the system clock. Installing it means
   `clock()` in TypeScript and `ops.now()` in a trigger agree, so a seeded demo that jumps
   five days moves the pages, the jobs and the CHECK constraints together.

   P1 owns the override table and the `loadClockOverride()` snapshot on the migrator
   connection; this is the adapter-side installer that the factory calls once at startup,
   so no caller has to remember to. `clock()` stays synchronous by contract — the snapshot
   is refreshed at each entry point, not on every read. */
import { FixedClock, clock, setClockProvider } from '@/lib/clock'
import { loadClockOverride } from '@/lib/db/client'
import type { Clock } from '@/adapters/types'

/**
 * Install the clock the process will use and return it.
 *
 * `MOCK_CLOCK=1` → read `ops.clock_override`; when the table is empty fall back to
 * `CLOCK_EPOCH`. `MOCK_CLOCK` unset → leave the provider alone (the system clock, or
 * whatever a test has installed).
 */
export async function installMockClock(): Promise<Clock> {
  if (process.env.MOCK_CLOCK !== '1') return clock()
  try {
    await loadClockOverride()
  } catch {
    // No database yet (a unit test, a build step). CLOCK_EPOCH is the documented fallback.
    if (process.env.CLOCK_EPOCH) setClockProvider(() => new FixedClock(process.env.CLOCK_EPOCH as string))
  }
  return clock()
}

/** The bundle's `clock` member: always the live provider, never a captured instant. */
export const mockClock: Clock = {
  now: () => clock().now(),
  today: () => clock().today(),
  iso: () => clock().iso(),
}
