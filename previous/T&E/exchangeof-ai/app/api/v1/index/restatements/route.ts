/* GET /api/v1/index/restatements — the restatement feed (05 §5; 04 §8.5: every revision with
   its reason published). Public: silently restating is the one thing a published series may
   not do. Each entry carries the methodology version of the point it restates. */
import { jsonNoStore } from '@/app/api/v1/no-store'

import { toApiRestatement } from '@/lib/index/api'
import { restatements } from '@/lib/queries/index/public'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const list = await restatements()
    return jsonNoStore({ methodology_version: list[0]?.methodologyVersion ?? null, restatements: list.map(toApiRestatement) })
  } catch (e) {
    log.error('index.api.restatements_failed', { error: e })
    return jsonNoStore({ error: 'unavailable', methodology_version: null }, { status: 503 })
  }
}
