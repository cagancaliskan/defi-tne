/* The report's JSON — the other machine surface: every figure in fmt-v0's machine form
   (full precision, unit as a field, data_quality, completeness), grouped by block, plus the
   non-figure facts a program needs (dates, codes, gaps as codes, the literal basis mix) and
   the run's identity (id, input_hash, versions, report_lang, and the department a report for
   one is for). No display strings. */
import { machine } from '@/lib/fmt/fmt-v0'
import { figuresOf, type ReportViewModel } from './model'

export const REPORT_JSON_SCHEMA = 'exchangeofai.report.v0'

export function reportJson(vm: ReportViewModel) {
  return {
    schema: REPORT_JSON_SCHEMA,
    report_id: vm.id,
    kind: vm.kind,
    report_lang: vm.lang,
    generated_at: vm.generatedAt,
    expires_at: vm.expiresAt,
    as_of: vm.asOf,
    // A report for one department names it (debt #84); a whole-company report carries no key,
    // so its JSON is byte for byte what it was.
    ...(vm.department ? { department: { id: vm.department.id, name: vm.department.name } } : {}),
    input_hash: vm.inputHash,
    versions: vm.versions,
    legacy_run_shape: vm.legacy,
    dollar_figures_suppressed: vm.suppression ? { reason: vm.suppression.reason, recon_delta_pct: vm.suppression.deltaPct } : null,
    headline: { lock_date: vm.block0.lockDate, lock_passed: vm.block0.lockPassed, commitments_counted: vm.block0.counted, commitments_refused: vm.block0.refused },
    measured: { window_from: vm.block1.windowFrom, window_to: vm.block1.windowTo, recon_month: vm.block1.reconMonth, recon_verdict: vm.block1.reconVerdict, sources: vm.block1.sources, missing: vm.block1.missing },
    commitments: vm.block2.rows.map((c) => ({ id: c.id, label: c.label, provider: c.provider, kind: c.kind, ends_on: c.endsOn, rollover: c.rollover, data_quality: c.dataQuality, clauses: c.clauses })),
    forecasts: vm.block4.rows.map((x) => ({ commitment_id: x.commitmentId, quality: x.quality, days_observed: x.daysObserved, exhaustion_date: x.exhaustionDate, lock_date: x.lockDate, rollover: x.rollover, ambiguity: x.ambiguity, model_version: x.modelVersion })),
    accounting: vm.block7.rows.map((l) => ({ commitment_id: l.commitmentId, verdict: l.verdict, framework: l.framework, precedent: l.precedent, reviewed: l.reviewed, reviewed_at: l.reviewedAt })),
    spread_basis: vm.block9.spread.map((s) => ({ commitment_id: s.commitmentId, reference_basis_mix: s.mixLiteral, dollar_withheld_from_headline: s.headlineWithheld, dollar_suppressed: s.suppressed })),
    gaps: vm.block8.gaps,
    figures: figuresOf(vm).map((f) => ({ block: f.block, slot: f.slot, subject: f.subject || null, method: f.o.method, methodology_version: f.o.methodologyVersion ?? null, source_kind: f.o.sourceKind, ...machine(f.o) })),
  }
}

export function reportJsonString(vm: ReportViewModel): string {
  return JSON.stringify(reportJson(vm), null, 2) + '\n'
}
