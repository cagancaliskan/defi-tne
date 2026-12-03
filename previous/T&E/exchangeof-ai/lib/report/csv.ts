/* The report's CSV — a machine surface (05 §2.11.2): one row per figure, the stored
   precision unrounded, the unit in its own column, data_quality and completeness beside it,
   and a suppressed figure carrying its reason with an empty value (never a zero). The
   header names the run, its input_hash and the method versions, as comment-free leading
   rows a spreadsheet keeps. */
import { CSV_COLUMNS, csvEscape, toCsvRow } from '@/lib/fmt/fmt-v0'
import { figuresOf, type ReportViewModel } from './model'

export const REPORT_CSV_COLUMNS = ['report_id', 'input_hash', 'block', 'slot', 'subject', 'method', 'methodology_version', 'source_kind', ...CSV_COLUMNS] as const

export function reportCsv(vm: ReportViewModel): string {
  const lines = [REPORT_CSV_COLUMNS.join(',')]
  for (const f of figuresOf(vm)) {
    lines.push(
      [
        csvEscape(vm.id),
        csvEscape(vm.inputHash),
        String(f.block),
        csvEscape(f.slot),
        csvEscape(f.subject),
        csvEscape(f.o.method),
        csvEscape(f.o.methodologyVersion ?? null),
        csvEscape(f.o.sourceKind),
        ...toCsvRow(f.o),
      ].join(','),
    )
  }
  return lines.join('\n') + '\n'
}
