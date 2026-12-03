/* The REAL FX adapter (Round 4 · Part 3 · Stage A, lane L6; ADR-0017 §3 decision 11; CONNECT LIST row 11, live-ready in
   stage A). `ADAPTER_FX=real` chooses it (adapters/index.ts REAL_FACTORIES.FX.real).

   Two halves, because there are two different questions:

     · `createFx()` answers `FxSource.rate(base, quote, on)` — the question every caller asks. It reads `register.fx_rate`,
       the RATE OF RECORD (the job `fx_ingest` files one per day from the central bank's bulletin after the ECB
       cross-check; the desk's own dated entries sit in the same table), and answers the nearest PRIOR date exactly as the
       mock does, naming the date it used. Three things differ from the mock and are the point of "real":
         1. a SEED rate never answers (`policy = 'seed:synthetic'`, migration 0210): the seed's random walk is a stand-in
            for development, and a venue running on the real adapter must refuse to price on it;
         2. the fall-back is bounded (`MAX_STALE_DAYS`): a weekend or a holiday is carried over, ten days without a bulletin
            is not — a stale rate is "no rate" (`NoFxRateError`), not a quiet wrong one;
         3. the read goes through the application's own staff session (`withStaff`), not the mock's direct connection.
     · `createFxFeed()` is what the job reads the world through: the two public XML documents, fetched only via the one
       network path (adapters/shared/http.ts, vendors `tcmb` and `ecb` in its allowlist). The job never imports `fetch`.

   Neither half holds a key: both feeds are public. */
import { sql } from 'drizzle-orm'

import type { FxSource } from '@/adapters/types'
import { NoFxRateError } from '@/adapters/errors'
import { dec } from '@/domain/decimal'
import type { IsoDate } from '@/domain/lifecycle/time'
import { withStaff } from '@/lib/db/withSession'
import { fetchEcb, type EcbWindow, type FetchedEcb } from './ecb'
import { fetchTcmbOn, fetchTcmbToday, type FetchedTcmb } from './tcmb'

export { FxFeedError } from './errors'
export { HIST_CAP_BYTES, fetchEcb, parseEcb, parseEcbStream, type EcbDay, type EcbWindow, type FetchedEcb } from './ecb'
export { fetchTcmbOn, fetchTcmbToday, parseTcmbDaily, tcmbArchivePath, type FetchedTcmb, type TcmbBulletin, type TcmbCurrency } from './tcmb'

/** How many calendar days back from the asked date a rate may be and still answer. The longest holiday closure in
 *  Türkiye is nine days, and the rate of record is filed for the bulletin's day, so a gap longer than ten is a missed
 *  ingest (repair it with `pnpm fx backfill`), not a holiday. */
export const MAX_STALE_DAYS = 10

/** What the job reads the world through; tests hand it recorded documents instead. */
export interface FxFeed {
  /** The latest bulletin. */
  tcmbToday(): Promise<FetchedTcmb>
  /** The bulletin of one day, or null when the bank published none (a weekend or a holiday). */
  tcmbOn(date: IsoDate): Promise<FetchedTcmb | null>
  /** One of the ECB files; `since` drops the days before it (the full history is streamed and filtered as it arrives). */
  ecb(window: EcbWindow, since?: IsoDate): Promise<FetchedEcb>
}

export function createFxFeed(): FxFeed {
  return { tcmbToday: fetchTcmbToday, tcmbOn: fetchTcmbOn, ecb: fetchEcb }
}

export function createFx(): FxSource {
  return {
    async rate(base, quote, on) {
      const rows = (await withStaff({ userId: null, role: null }, (tx) =>
        tx.execute(sql`
          SELECT rate::text AS rate, source, rate_date::text AS rate_date
            FROM register.fx_rate
           WHERE base = ${base} AND quote = ${quote}
             AND rate_date <= ${on}::date AND rate_date >= ${on}::date - ${MAX_STALE_DAYS}::int
             AND policy IS DISTINCT FROM 'seed:synthetic'
           ORDER BY rate_date DESC
           LIMIT 1
        `),
      )) as unknown as { rate: string; source: string; rate_date: string }[]
      const row = rows[0]
      if (!row) throw new NoFxRateError(base, quote, on)
      return { rate: dec(row.rate), source: row.source, rateDate: row.rate_date }
    },
  }
}
