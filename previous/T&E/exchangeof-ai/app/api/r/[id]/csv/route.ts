/* `/api/r/[id]/csv?t=` — every figure, full precision, unit in its own column. */
import { reportCsv } from '@/lib/report/csv'
import { fileStem, respondWith } from '@/lib/report/respond'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request, ctx: RouteContext<'/api/r/[id]/csv'>) {
  const { id } = await ctx.params
  return respondWith(req, id, 'csv', async (vm) => ({ bytes: reportCsv(vm), type: 'text/csv; charset=utf-8', filename: `${fileStem(vm)}.csv` }))
}
