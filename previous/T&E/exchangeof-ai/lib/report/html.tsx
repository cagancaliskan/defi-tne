/* The report's web surface outside Next: the same <ReportDocument> the `/r/[id]` page
   renders, as static markup. The golden test diffs this string. */
import { renderToStaticMarkup } from 'react-dom/server'

import { ReportDocument } from '@/components/report/document'
import { reportT } from './i18n'
import type { ReportViewModel } from './model'
import { present } from './present'

export function reportHtml(vm: ReportViewModel, opts: { methodHref?: string; downloads?: { pdf: string; csv: string; json: string } } = {}): string {
  const t = reportT(vm.lang)
  return renderToStaticMarkup(<ReportDocument p={present(vm, t)} t={t} methodHref={opts.methodHref ?? `/${vm.lang}/method`} downloads={opts.downloads} />)
}
