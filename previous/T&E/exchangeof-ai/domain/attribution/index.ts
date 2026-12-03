/* domain/attribution — usage → commitment / on-demand, by provider account, model lock,
   date window and project_ref/workload rules. 05 §2.1 (Persona A: "I can attribute AI
   spend to team, project and workload, so that when I tell a team they are the strand
   risk, they cannot argue with the number"); 05 §2.10 criterion 4 ("≥95% of the tenant's
   AI spend is attributed to a commitment or explicitly to on-demand; the residual is
   displayed, not hidden"); 05 §2.4 ① (parent/leaf: "count only leaves in the total,
   showing the umbrella separately").

   The corpus gives the user story and the acceptance threshold, not an algorithm — the
   matching order below (provider account + model lock + date window as hard filters, then
   an explicit rule, then an unambiguous single candidate, then provider drawdown ordering,
   then pro-rata) is the P3a choice; see the report's "corpus-silent choices". Pure
   TypeScript, no I/O, Decimal only. */
import { Decimal, dec, type DecimalLike, ONE, ZERO } from '@/domain/decimal'

export const VERSION = 'attribution-v0' as const

export interface UsageLine {
  id: string
  providerAccountId: string
  occurredOn: string // IsoDate
  model: string | null
  projectRef: string | null
  workload: string | null
  cost: DecimalLike
}

export interface CommitmentWindow {
  commitmentId: string
  providerAccountId: string
  /** `null` = not model-locked; any model on this provider account qualifies. */
  modelLock: readonly string[] | null
  startsOn: string // IsoDate, inclusive
  endsOn: string // IsoDate, inclusive
  /** This leaf's umbrella, if it sits inside a bigger commitment (05 §2.4 ①). */
  parentCommitmentId?: string | null
  /** Provider drawdown order — lower draws first (e.g. prepaid credit before an overage
   *  tier). Candidates without a priority, or tied on it, fall to pro-rata. */
  drawdownPriority?: number
}

/** An explicit team/project/workload → commitment mapping (`attribution_rule`). Matched
 *  only among a line's already-filtered candidates — a rule can route a line, never
 *  override provider account, model lock or date window. */
export interface AttributionRule {
  commitmentId: string
  projectRef?: string
  workload?: string
}

export interface AttributedLine {
  line: UsageLine
  /** 'measured' — a rule or an unambiguous candidate assigned this line whole.
   *  'derived' — pro-rata split across tied candidates (PRD `data_quality`). */
  quality: 'measured' | 'derived'
  /** Share of `line.cost` assigned at this commitment — 1 unless pro-rated. */
  share: Decimal
}

export interface AttributionResult {
  attributed: Map<string, AttributedLine[]>
  onDemand: UsageLine[]
  /** Genuinely ambiguous: an active, model-locked commitment covers this account and
   *  date, but the line's own model cannot be resolved against the lock — not the same
   *  as "no commitment applies" (which is `onDemand`). The residual criterion 4 asks to
   *  be shown, not hidden. */
  unattributed: UsageLine[]
  /** `(attributed + onDemand) / total` — criterion 4's ≥95% target. */
  coverage: Decimal
}

function withinWindow(occurredOn: string, c: CommitmentWindow): boolean {
  return occurredOn >= c.startsOn && occurredOn <= c.endsOn
}

function modelLockMatches(line: UsageLine, c: CommitmentWindow): boolean {
  if (c.modelLock === null) return true
  return line.model !== null && c.modelLock.includes(line.model)
}

function candidatesFor(line: UsageLine, commitments: readonly CommitmentWindow[]): CommitmentWindow[] {
  return commitments.filter((c) => c.providerAccountId === line.providerAccountId && withinWindow(line.occurredOn, c) && modelLockMatches(line, c))
}

function accountDateCandidates(line: UsageLine, commitments: readonly CommitmentWindow[]): CommitmentWindow[] {
  return commitments.filter((c) => c.providerAccountId === line.providerAccountId && withinWindow(line.occurredOn, c))
}

function ruleMatch(line: UsageLine, rules: readonly AttributionRule[], candidates: readonly CommitmentWindow[]): CommitmentWindow | null {
  for (const r of rules) {
    const matchesLine = (r.projectRef !== undefined && r.projectRef === line.projectRef) || (r.workload !== undefined && r.workload === line.workload)
    if (!matchesLine) continue
    const hit = candidates.find((c) => c.commitmentId === r.commitmentId)
    if (hit) return hit
  }
  return null
}

export function attribute(usageLines: readonly UsageLine[], commitments: readonly CommitmentWindow[], rules: readonly AttributionRule[]): AttributionResult {
  const attributed = new Map<string, AttributedLine[]>()
  const onDemand: UsageLine[] = []
  const unattributed: UsageLine[] = []

  const push = (commitmentId: string, entry: AttributedLine) => {
    const arr = attributed.get(commitmentId)
    if (arr) arr.push(entry)
    else attributed.set(commitmentId, [entry])
  }

  for (const line of usageLines) {
    const candidates = candidatesFor(line, commitments)

    if (candidates.length === 0) {
      // Was there an active, model-locked commitment on this account/date that this
      // line's own (unresolved) model just doesn't confirm against? That is a genuine
      // gap, not on-demand spend.
      const wouldHaveMatchedOnDate = accountDateCandidates(line, commitments)
      if (wouldHaveMatchedOnDate.length > 0) unattributed.push(line)
      else onDemand.push(line)
      continue
    }

    const ruleHit = ruleMatch(line, rules, candidates)
    if (ruleHit) {
      push(ruleHit.commitmentId, { line, quality: 'measured', share: ONE })
      continue
    }

    if (candidates.length === 1) {
      push(candidates[0].commitmentId, { line, quality: 'measured', share: ONE })
      continue
    }

    // Multiple candidates: provider drawdown ordering first (the lowest priority draws).
    const withPriority = candidates.filter((c) => c.drawdownPriority !== undefined)
    if (withPriority.length > 0) {
      const chosen = withPriority.reduce((a, b) => (a.drawdownPriority! <= b.drawdownPriority! ? a : b))
      push(chosen.commitmentId, { line, quality: 'measured', share: ONE })
      continue
    }

    // A true tie: pro-rata across every tied candidate, each split marked 'derived'.
    const share = ONE.div(candidates.length)
    for (const c of candidates) push(c.commitmentId, { line, quality: 'derived', share })
  }

  const sum = (rows: readonly DecimalLike[]): Decimal => rows.reduce((acc: Decimal, v) => acc.plus(dec(v)), ZERO)
  const totalCost = sum(usageLines.map((l) => l.cost))
  const attributedCost = sum([...attributed.values()].flat().map((e) => dec(e.line.cost).times(e.share)))
  const onDemandCost = sum(onDemand.map((l) => l.cost))
  const coverage = totalCost.isZero() ? ONE : attributedCost.plus(onDemandCost).div(totalCost)

  return { attributed, onDemand, unattributed, coverage }
}

/** Sum of every leaf commitment's attributed cost under one umbrella — 05 §2.4 ①: "count
 *  only leaves in the total, showing the umbrella separately." No line is double-counted
 *  because `attributed` only ever keys leaves (never a parent id directly). */
export function umbrellaTotal(parentCommitmentId: string, attributed: ReadonlyMap<string, AttributedLine[]>, commitments: readonly CommitmentWindow[]): Decimal {
  const leafIds = commitments.filter((c) => c.parentCommitmentId === parentCommitmentId).map((c) => c.commitmentId)
  let total = ZERO
  for (const id of leafIds) {
    const lines = attributed.get(id) ?? []
    for (const e of lines) total = total.plus(dec(e.line.cost).times(e.share))
  }
  return total
}

/** Total attributed cost at one leaf commitment — the counterpart to `umbrellaTotal`. */
export function leafTotal(commitmentId: string, attributed: ReadonlyMap<string, AttributedLine[]>): Decimal {
  const lines = attributed.get(commitmentId) ?? []
  return lines.reduce((acc, e) => acc.plus(dec(e.line.cost).times(e.share)), ZERO)
}
