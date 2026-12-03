#!/usr/bin/env tsx
/* `pnpm clock set <iso>` · `pnpm clock advance <Nd|Nh|Nm>` · `pnpm clock reset`.

   ADR-17: the one row in `ops.clock_override` (dev-only, its own trigger refuses a write
   unless `app.env = 'dev'` — enforced by writing through `withSession`'s te_staff role
   rather than a superuser connection, so this script fails the same way a page would if
   ever pointed at a non-dev database). `advance` moves the row forward, THEN runs every
   due job in `JOB_ORDER` (`lib/jobs/runner.ts#runAllDue`) — ADR-0003's "pnpm clock advance
   runs every due job in that order" — and prints what ran. `reset` deletes the row, which
   is what makes `lib/db/client#loadClockOverride` fall back to `CLOCK_EPOCH`.

   THE DEMO CLOCK IS OPT-IN (round 3, Part 4a). `set` and `advance` move the pinned demo clock
   and refuse unless MOCK_CLOCK=1 (`demo_clock_off`, the refusal Admin › Test tools gives).
   `reset` always works: on the real date it is the remedy the boot check names when a seed
   under the demo clock left its row behind (lib/db/client.ts `assertClockCoherent`) — the
   row's trigger allows the delete because `asStaff` runs with app.env = dev here. */
import 'dotenv/config'

const DEMO_CLOCK_OFF =
  'demo_clock_off — the demo clock is off (MOCK_CLOCK is not 1), so the business clock is the real date and cannot be moved. ' +
  'Set MOCK_CLOCK=1 (and CLOCK_EPOCH) in .env for the demo clock.'

async function main() {
  const [cmd, arg] = process.argv.slice(2)
  const { asStaff, raw, rows } = await import('../lib/queries/auth/sql')
  const { loadClockOverride, closeDb } = await import('../lib/db/client')
  const { clock, demoClockOn, OffsetClock } = await import('../lib/clock')

  try {
    await loadClockOverride()

    if ((cmd === 'set' || cmd === 'advance') && !demoClockOn()) throw new Error(DEMO_CLOCK_OFF)

    if (cmd === 'set') {
      if (!arg) throw new Error('usage: pnpm clock set <ISO 8601 instant ending in Z>')
      await asStaff(null, (tx) => rows(tx, raw`
        INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${arg}::timestamptz, ops.now())
        ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at, set_at = ops.now()
      `))
      console.log(`  clock: set to ${arg}`)
      return
    }

    if (cmd === 'reset') {
      await asStaff(null, (tx) => rows(tx, raw`DELETE FROM ops.clock_override`))
      console.log(demoClockOn() ? '  clock: override cleared — falls back to CLOCK_EPOCH' : '  clock: override cleared — the business clock is the real date')
      return
    }

    if (cmd === 'advance') {
      if (!arg) throw new Error('usage: pnpm clock advance <Nd|Nh|Nm> (e.g. 5d, 6h, 30m — days if no unit)')
      const m = /^(\d+)(d|h|m)?$/.exec(arg)
      if (!m) throw new Error(`pnpm clock advance: could not parse ${JSON.stringify(arg)} — expected e.g. "5d"`)
      const n = Number(m[1])
      const unit = m[2] ?? 'd'
      const ms = unit === 'd' ? n * 86_400_000 : unit === 'h' ? n * 3_600_000 : n * 60_000

      await loadClockOverride()
      const before = clock().iso()
      const nextAt = new OffsetClock(clock(), ms).iso()

      await asStaff(null, (tx) => rows(tx, raw`
        INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${nextAt}::timestamptz, ops.now())
        ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at, set_at = ops.now()
      `))
      await loadClockOverride()
      console.log(`  clock: ${before} → ${clock().iso()} (+${arg})`)

      const { runAllDue } = await import('../lib/jobs/runner')
      const outcomes = await runAllDue()
      for (const o of outcomes) console.log(`  jobs: ${o.kind.padEnd(20)} ${o.status}`)
      console.log(`  jobs: ${outcomes.length} kind(s) ran`)
      return
    }

    throw new Error(`usage: pnpm clock <set <iso>|advance <Nd|Nh|Nm>|reset>, got ${JSON.stringify(cmd)}`)
  } finally {
    await closeDb()
  }
}

main()
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    console.error(`\n  clock failed: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  })
