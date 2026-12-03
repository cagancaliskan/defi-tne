/* <ThresholdCard> — the five publication checks (04 §8.3; 20 §9; Invariant 20) as
   pass/fail rows with the observed counts beside the thresholds from content/facts.ts:
     n_tx ≥ 5 · n_pairs ≥ 3 · max_pair_share ≤ 0.40 · max_contributor_share ≤ 0.30 ·
     not flagged. Below threshold the point is publishable as an assessment only, and the
   card says so. Server component; every number through fmt-v0.

   Round 4 · Part 1 (lane Y): unboxed, on the stock <Table> — the `.pnl` box and the `.dt` table
   class are retired (§1.3; the rows carry their own rules). */
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import { Decimal } from '@/domain/decimal'
import { count, pct } from '@/lib/fmt/fmt-v0'
import { fact } from '@/content/facts'

export type ThresholdInput = {
  nTx: number
  nPairs: number
  /** decimal strings 0–1 */
  maxPairShare: string
  maxContributorShare: string
  flagged: boolean
}

export function ThresholdCard({
  input,
  labels,
}: {
  input: ThresholdInput
  labels: { title: string; nTx: string; nPairs: string; maxPairShare: string; maxContributorShare: string; flagged: string; pass: string; fail: string; assessment: string }
}) {
  const tTx = Number(fact('index.threshold.n_tx').value) // lint-fmt-allow: an integer threshold, not money
  const tPairs = Number(fact('index.threshold.n_pairs').value) // lint-fmt-allow: an integer threshold, not money
  const tPair = new Decimal(fact('index.threshold.max_pair_share').value)
  const tContrib = new Decimal(fact('index.threshold.max_contributor_share').value)
  const rows: { label: string; observed: string; threshold: string; pass: boolean }[] = [
    { label: labels.nTx, observed: count(input.nTx), threshold: `≥ ${count(tTx)}`, pass: input.nTx >= tTx },
    { label: labels.nPairs, observed: count(input.nPairs), threshold: `≥ ${count(tPairs)}`, pass: input.nPairs >= tPairs },
    { label: labels.maxPairShare, observed: pct(new Decimal(input.maxPairShare).times(100), 0), threshold: `≤ ${pct(tPair.times(100), 0)}`, pass: new Decimal(input.maxPairShare).lte(tPair) },
    { label: labels.maxContributorShare, observed: pct(new Decimal(input.maxContributorShare).times(100), 0), threshold: `≤ ${pct(tContrib.times(100), 0)}`, pass: new Decimal(input.maxContributorShare).lte(tContrib) },
    { label: labels.flagged, observed: input.flagged ? 'true' : 'false', threshold: 'false', pass: !input.flagged },
  ]
  const all = rows.every((r) => r.pass)
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2>{labels.title}</h2>
        <span className={`text-footnote font-medium ${all ? 'text-foreground' : 'text-muted-foreground'}`}>{all ? labels.pass : labels.fail}</span>
      </div>
      <Table className="mt-2 text-body">
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.label}>
              <TableCell className="pl-0">{r.label}</TableCell>
              <TableCell className="text-right tabular-nums">{r.observed}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{r.threshold}</TableCell>
              <TableCell className={`pr-0 text-right text-footnote tabular-nums ${r.pass ? 'text-foreground' : 'text-destructive'}`}>{r.pass ? labels.pass : labels.fail}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!all && <p className="mt-2 mb-0 text-footnote text-muted-foreground">{labels.assessment}</p>}
    </div>
  )
}
