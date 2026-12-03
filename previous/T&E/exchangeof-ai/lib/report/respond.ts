/* The three machine/print routes share one handler: open the link through the same gate as
   the page, then answer with the surface's bytes and the report headers. */
import { REPORT_HEADERS, statusOf } from './token'
import { clientIp, openReport, type Surface } from './link'
import type { ReportViewModel } from './model'
import { reportT } from './i18n'

export async function respondWith(
  req: Request,
  id: string,
  surface: Exclude<Surface, 'html'>,
  body: (vm: ReportViewModel) => Promise<{ bytes: Uint8Array | string; type: string; filename: string }>,
): Promise<Response> {
  const url = new URL(req.url)
  const { verdict, vm } = await openReport({ id, token: url.searchParams.get('t'), ip: clientIp(req.headers), ua: req.headers.get('user-agent'), surface })
  if (verdict !== 'ok' || !vm) {
    const t = reportT('en')
    const text = verdict === 'rate_limited' ? t('page.rateLimited') : t('page.notFound')
    return new Response(text, { status: statusOf(verdict), headers: { ...REPORT_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' } })
  }
  const out = await body(vm)
  return new Response(typeof out.bytes === 'string' ? out.bytes : Buffer.from(out.bytes), {
    status: 200,
    headers: { ...REPORT_HEADERS, 'Content-Type': out.type, 'Content-Disposition': `attachment; filename="${out.filename}"` },
  })
}

export function fileStem(vm: ReportViewModel): string {
  return `exchangeofai-report-${vm.asOf}-${vm.id.slice(0, 8)}`
}
