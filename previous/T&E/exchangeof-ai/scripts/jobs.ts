#!/usr/bin/env tsx
/* `pnpm jobs run <kind>` — run one job kind directly, right now (`runKind`).
   `pnpm jobs run due` — claim and run every queued `ops.job` row (`runDue`), the SKIP
   LOCKED queue path (`lib/jobs/runner.ts`'s header explains the two paths' difference).
   `pnpm jobs run all` — every registered kind, in `JOB_ORDER` (`runAllDue`): what the crons
   in vercel.json would have done by now. On the real date nothing else runs them in
   development (round 3, Part 4a) — attestations go stale after 24 h and payouts never run
   without it; Admin › Test tools › "Run every job now" is the same call.

   The clock is the real date unless MOCK_CLOCK=1 (.env), and a real-date run refuses to start
   while a demo-clock override row is still in the database (`assertClockCoherent`). */
import 'dotenv/config'

async function main() {
  const [cmd, kind] = process.argv.slice(2)
  if (cmd !== 'run' || !kind) throw new Error('usage: pnpm jobs run <kind|due|all>')

  const { assertClockCoherent, loadClockOverride, closeDb } = await import('../lib/db/client')
  const { runAllDue, runDue, runKind } = await import('../lib/jobs/runner')

  try {
    await assertClockCoherent()
    await loadClockOverride()

    if (kind === 'due') {
      const outcomes = await runDue()
      if (outcomes.length === 0) console.log('  jobs: nothing queued and due')
      for (const o of outcomes) console.log(`  jobs: ${o.kind.padEnd(20)} ${o.status}`)
      return
    }

    if (kind === 'all') {
      const outcomes = await runAllDue()
      for (const o of outcomes) console.log(`  jobs: ${o.kind.padEnd(20)} ${o.status}`)
      const failed = outcomes.filter((o) => o.status === 'failed')
      console.log(`  jobs: ${outcomes.length} kind(s) ran, ${failed.length} failed`)
      if (failed.length) process.exitCode = 1
      return
    }

    const o = await runKind(kind)
    console.log(`  jobs: ${o.kind} → ${o.status}`)
    console.log(JSON.stringify(o.detail, null, 2))
    if (o.status === 'failed') process.exitCode = 1
  } finally {
    await closeDb()
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err: unknown) => {
    console.error(`\n  jobs failed: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  })
