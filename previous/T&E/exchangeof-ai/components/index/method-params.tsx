/* The methodology in force, as fact rows (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17). Moved,
   unchanged in what it says, from /index/methodology (retired into Index › Rules at W6-R): the D-tok
   weights, the four sufficiency thresholds, the outlier band, the revision window, the consultation
   period and the assessment window — each value an observation through <FigureCell>, tagged with how
   hard the number is (HARD from the corpus, MED from a decision, EST a calibration).

   The consultation period is read off the TYPED column (`MethodologyRow.consultationDays`), not out of
   the untyped blob, so the value has one home. A parameter the blob does not carry is the em dash.

   WORDS, NOT KEYS (Round 4 · Part 2 · FIX, S38, 12 Oct 2026). The D-tok rows were labelled with the
   blob's own keys — `dtok.r_out.G1`, `dtok.base_weight.input_uncached`, `dtok.rho` — so a reader met
   `r_out` on screen. Each is a word now, the one the method page uses ("Output ratio · G1", "Input,
   not cached", "Reasoning cap"; `index.methodology.*`), and the key rides on the row as `data-code`
   for a test or a script. `methodParamSpecs` is the one list of editable parameters, shared with the
   Propose sheet's fields (components/index/method-params-fields.tsx). */
import type { ReactNode } from 'react'

import type { KeyValueItem } from '@/components/app/key-value-list'
import { FigureCell } from '@/components/figure/figure-cell'
import type { FigureLabels } from '@/components/figure/labels'
import { paramObservation } from '@/lib/index/observations'
import type { MethodologyRow } from '@/lib/queries/index/read'

type Params = {
  dtok?: { base_weight?: Record<string, number>; r_out?: Record<string, number>; rho?: number }
  thresholds?: Record<string, number>
  outlier_band?: number
  revision_hours?: number
  consultation_days?: number
  assessment_window_days?: number
}

/** The billing classes the D-tok base weights are keyed by (db/migrations/0014), each with its word
 *  `index.methodology.weight.<class>`. A class this list does not know reads "Another billing class". */
export const BILLING_CLASSES = [
  'input_uncached', 'input_cache_write_5m', 'input_cache_write_1h', 'input_cache_read', 'output_visible', 'output_reasoning',
  'embedding_input', 'image_input', 'audio_second', 'tool_call_metered', 'container_hour',
] as const

const weightKey = (k: string): string => ((BILLING_CLASSES as readonly string[]).includes(k) ? `methodology.weight.${k}` : 'methodology.weight.other')

/** The fold a parameter is edited in, on the Propose sheet. */
export type ParamGroup = 'thresholds' | 'windows' | 'outputRatios' | 'weights' | 'factors'
export const PARAM_GROUPS: readonly ParamGroup[] = ['thresholds', 'windows', 'outputRatios', 'weights', 'factors']

/** The unit a field is typed in when its word does not already say it: a share is a percentage, a
 *  period is in days (`index.methodology.unit.*`). */
export type ParamUnit = 'percent' | 'days'

/** One number of the parameter blob a proposal may change: where it lives (`path`), its key as the
 *  blob spells it (`code`, never drawn as text), its word (`labelKey` in `index`, and a `suffix` such
 *  as a grade), whether it is a share shown as a percentage, and its value in force. */
export type MethodParamSpec = { path: readonly string[]; code: string; group: ParamGroup; labelKey: string; suffix?: string; percent: boolean; unit?: ParamUnit; value: number }

/** Every number in `params` a proposal may change, in the order the folds draw them. Strings (the
 *  provenance note, the version note) and keys this list does not name are carried over unchanged. */
export function methodParamSpecs(params: unknown): MethodParamSpec[] {
  const p = (params ?? {}) as Params & { dtok?: { batch_multiplier?: number; long_context_multiplier?: number } }
  const out: MethodParamSpec[] = []
  const add = (path: string[], group: ParamGroup, labelKey: string, value: unknown, opts: { percent?: boolean; suffix?: string; unit?: ParamUnit } = {}) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return
    out.push({ path, code: path.join('.'), group, labelKey, suffix: opts.suffix, percent: opts.percent ?? false, unit: opts.percent ? 'percent' : opts.unit, value })
  }
  add(['thresholds', 'n_tx'], 'thresholds', 'methodology.nTx', p.thresholds?.n_tx)
  add(['thresholds', 'n_pairs'], 'thresholds', 'methodology.nPairs', p.thresholds?.n_pairs)
  add(['thresholds', 'max_pair_share'], 'thresholds', 'methodology.maxPair', p.thresholds?.max_pair_share, { percent: true })
  add(['thresholds', 'max_contributor_share'], 'thresholds', 'methodology.maxContributor', p.thresholds?.max_contributor_share, { percent: true })
  add(['outlier_band'], 'windows', 'methodology.outlierBand', p.outlier_band, { percent: true })
  add(['revision_hours'], 'windows', 'methodology.revisionHours', p.revision_hours)
  add(['consultation_days'], 'windows', 'methodology.consultationDays', p.consultation_days, { unit: 'days' })
  add(['assessment_window_days'], 'windows', 'methodology.windowDays', p.assessment_window_days, { unit: 'days' })
  for (const [k, v] of Object.entries(p.dtok?.r_out ?? {})) add(['dtok', 'r_out', k], 'outputRatios', 'methodology.rOut', v, { suffix: k })
  for (const [k, v] of Object.entries(p.dtok?.base_weight ?? {})) add(['dtok', 'base_weight', k], 'weights', weightKey(k), v)
  add(['dtok', 'rho'], 'factors', 'methodology.rho', p.dtok?.rho)
  add(['dtok', 'batch_multiplier'], 'factors', 'methodology.batchMultiplier', p.dtok?.batch_multiplier)
  add(['dtok', 'long_context_multiplier'], 'factors', 'methodology.longContextMultiplier', p.dtok?.long_context_multiplier)
  return out
}

/** A spec's word: "Output ratio · G1", "Input, not cached". */
export function paramLabel(spec: Pick<MethodParamSpec, 'labelKey' | 'suffix'>, label: (key: string) => string): string {
  return spec.suffix ? `${label(spec.labelKey)} · ${spec.suffix}` : label(spec.labelKey)
}

/** A spec's word with its unit, for the field a person types a number into: "Outlier band · %",
 *  "Assessment window · days". A bare number in a field is how 0.35 becomes 0.0035 (S38). */
export function paramFieldLabel(spec: Pick<MethodParamSpec, 'labelKey' | 'suffix' | 'unit'>, label: (key: string) => string): string {
  const word = paramLabel(spec, label)
  return spec.unit ? `${word} · ${label(`methodology.unit.${spec.unit}`)}` : word
}

export function methodParamItems(m: MethodologyRow, label: (key: string) => string, figureLabels: Partial<FigureLabels>): KeyValueItem[] {
  const p = m.params as Params
  const at = m.effectiveFrom
  const cell = (value: unknown, unit: '×' | 'count' | '%' | 'days', decimals: number, tag: 'HARD' | 'MED' | 'EST', where: string): ReactNode =>
    value === undefined || value === null ? '—' : <FigureCell o={paramObservation(String(value), unit, decimals, at, tag)} column={{ unit, decimals }} where={`index/rules:${where}`} labels={figureLabels} />
  // The D-tok keys are the methodology's own identifiers: the row carries one as `data-code`, the
  // reader reads its word (S38).
  const code = (k: string) => ({ 'data-code': k }) as Record<`data-${string}`, string>
  return [
    { label: label('methodology.nTx'), value: cell(p.thresholds?.n_tx, 'count', 0, 'HARD', 'nTx') },
    { label: label('methodology.nPairs'), value: cell(p.thresholds?.n_pairs, 'count', 0, 'HARD', 'nPairs') },
    { label: label('methodology.maxPair'), value: cell(p.thresholds?.max_pair_share, '%', 0, 'HARD', 'pair') },
    { label: label('methodology.maxContributor'), value: cell(p.thresholds?.max_contributor_share, '%', 0, 'HARD', 'contributor') },
    { label: label('methodology.outlierBand'), value: cell(p.outlier_band, '%', 0, 'EST', 'band') },
    { label: label('methodology.revisionHours'), value: cell(p.revision_hours, 'count', 0, 'MED', 'revision') },
    { label: label('methodology.consultationDays'), value: cell(m.consultationDays, 'days', 0, 'MED', 'consultation') },
    { label: label('methodology.windowDays'), value: cell(p.assessment_window_days ?? 30, 'days', 0, 'EST', 'window') },
    ...Object.entries(p.dtok?.base_weight ?? {}).map(([k, v]) => ({ label: label(weightKey(k)), value: cell(v, '×', 2, 'EST', `w.${k}`), attrs: code(`dtok.base_weight.${k}`) })),
    ...Object.entries(p.dtok?.r_out ?? {}).map(([k, v]) => ({ label: paramLabel({ labelKey: 'methodology.rOut', suffix: k }, label), value: cell(v, '×', 1, 'EST', `r.${k}`), attrs: code(`dtok.r_out.${k}`) })),
    { label: label('methodology.rho'), value: cell(p.dtok?.rho, '×', 1, 'EST', 'rho'), attrs: code('dtok.rho') },
  ]
}

/** The proposed version, out of the document the proposal IS. Defensive on both sides: a blob that
 *  has gone missing and a body that is not the JSON the propose action writes both mean "no version
 *  to show", never a thrown page. */
export function proposedVersion(body: string | null): string | null {
  try {
    const parsed: unknown = body === null ? null : JSON.parse(body)
    return parsed && typeof parsed === 'object' && typeof (parsed as { version?: unknown }).version === 'string' ? (parsed as { version: string }).version : null
  } catch {
    return null
  }
}

/** A proposal's outcome as the Rules page words it: waiting, approved or declined. */
export function proposalState(decision: 'accepted' | 'rejected' | null): { code: 'waiting' | 'approved' | 'declined'; tone: 'progress' | 'done' | 'refused' } {
  return decision === 'accepted' ? { code: 'approved', tone: 'done' } : decision === 'rejected' ? { code: 'declined', tone: 'refused' } : { code: 'waiting', tone: 'progress' }
}
