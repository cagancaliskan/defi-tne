#!/usr/bin/env tsx
/* `pnpm fx backfill --from YYYY-MM-DD [--to YYYY-MM-DD]` — file the FX observations and the rates of record for a range of
   days (Round 4 · Part 3 · Stage A, lane L6; ADR-0017 §3 decision 11; CONNECT LIST row 11). The first load of a new
   environment, and the repair of a gap longer than the daily job's five-day catch-up.

   It is the `fx_ingest` job's walk (lib/jobs/fx-ingest.ts `backfillFx`) over a longer range: the TCMB bulletin of every
   weekday in the range, the ECB's reference rates, the recording policy of FX_RECORD_* (docs/adr/0017-round4.md §3), the
   ECB cross-check, a Sev-3 for a day that cannot be cross-checked. A day that already has a rate is never overwritten.

   REAL ENDPOINTS ONLY. It refuses to run while ADAPTER_FX is the mock (a backfill against synthetic data would be a
   fabrication); with ADAPTER_FX=real it talks to www.tcmb.gov.tr and www.ecb.europa.eu through
   adapters/shared/http.ts, one request per weekday. `--to` defaults to today. The clock is the real date unless
   MOCK_CLOCK=1 (.env), as for `pnpm jobs`. Prints counts and dates; never a key (there is none). */
import 'dotenv/config'

const DATE = /^\d{4}-\d{2}-\d{2}$/

function flag(argv: readonly string[], name: string): string | undefined {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv[0] !== 'backfill') throw new Error('usage: pnpm fx backfill --from YYYY-MM-DD [--to YYYY-MM-DD]')
  const from = flag(argv, '--from')
  if (!from || !DATE.test(from)) throw new Error('usage: pnpm fx backfill --from YYYY-MM-DD [--to YYYY-MM-DD]  (--from is required)')

  const { assertClockCoherent, loadClockOverride, closeDb } = await import('../lib/db/client')
  const { clock } = await import('../lib/clock')
  const { backfillFx } = await import('../lib/jobs/fx-ingest')

  try {
    await assertClockCoherent()
    await loadClockOverride()
    const to = flag(argv, '--to') ?? clock().today()
    if (!DATE.test(to)) throw new Error('--to must be YYYY-MM-DD')
    const summary = await backfillFx({ from, to })
    console.log(`  fx backfill: ${from} → ${to}`)
    console.log(JSON.stringify(summary.detail, null, 2))
  } finally {
    await closeDb()
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err: unknown) => {
    console.error(`\n  fx backfill failed: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  })
