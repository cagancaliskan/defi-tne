/* `/api/r/[id]/json?t=` — the machine form: figures with unit, data_quality, completeness. */
import { reportJsonString } from '@/lib/report/json'
import { fileStem, respondWith } from '@/lib/report/respond'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request, ctx: RouteContext<'/api/r/[id]/json'>) {
  const { id } = await ctx.params
  return respondWith(req, id, 'json', async (vm) => ({ bytes: reportJsonString(vm), type: 'application/json; charset=utf-8', filename: `${fileStem(vm)}.json` }))
}
