/* `/api/r/[id]/pdf?t=` — the report as a PDF, from the same presentation as the page. */
import { reportT } from '@/lib/report/i18n'
import { renderReportPdf } from '@/lib/report/pdf'
import { present } from '@/lib/report/present'
import { fileStem, respondWith } from '@/lib/report/respond'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request, ctx: RouteContext<'/api/r/[id]/pdf'>) {
  const { id } = await ctx.params
  return respondWith(req, id, 'pdf', async (vm) => {
    const t = reportT(vm.lang)
    return { bytes: await renderReportPdf(present(vm, t), t), type: 'application/pdf', filename: `${fileStem(vm)}.pdf` }
  })
}
