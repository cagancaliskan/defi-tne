/* GET /api/health — the platform's one public reading (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13;
   CONNECT LIST rows 1, 2 and 36). The status page on `status.<domain>` polls it and scripts/smoke.ts checks it after
   every deploy.

   Public by design, and it reads nobody: the tier, whether the database answered, the latest applied migration's
   filename and count, and each adapter's mode word — names only, never a URL, key, host or value (lib/db/health.ts).
   One reading is kept ten seconds per process, so a burst asks the database once. 200 while the database answers
   (`ok`, or `degraded` when an adapter switch is refused in this tier), 503 when it does not; never cached downstream. */
import { readHealth } from '@/lib/db/health'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(): Promise<Response> {
  const health = await readHealth()
  return Response.json(health, {
    status: health.status === 'down' ? 503 : 200,
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  })
}
