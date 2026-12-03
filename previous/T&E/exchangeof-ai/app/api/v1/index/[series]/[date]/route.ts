/* GET /api/v1/index/{series}/{date} — one published day (05 §5).

   The current-day headline is free. Any other published day is history and needs a licence
   (402-style JSON listing the tiers). `{date}` is YYYY-MM-DD or `latest`.

   The licence is asked BEFORE any other day is read (CHARTS-SPEC §0.1 F-2b): an unlicensed
   caller gets 402 for every valid date other than the headline's, published or not, so 404 vs
   402 no longer tells it which days the index published. `answerPointOn` (lib/index/api.ts)
   is that decision — the session and the licence read happen inside it; this handler only
   hands it the request and sends its answer through `jsonNoStore` (SEC-058). */
import { jsonNoStore } from '@/app/api/v1/no-store'

import { answerPointOn } from '@/lib/index/api'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ series: string; date: string }> }) {
  const { series, date } = await params
  try {
    const answer = await answerPointOn(series, date)
    return jsonNoStore(answer.body, { status: answer.status })
  } catch (e) {
    log.error('index.api.point_failed', { series, date, error: e })
    return jsonNoStore({ error: 'unavailable', methodology_version: null }, { status: 503 })
  }
}
