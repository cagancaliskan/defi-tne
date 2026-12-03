/* <ThresholdPanel> — the five publication checks (04 §8.3; 20 §9; Invariant 20) over the
   current window: n_tx ≥ 5 · n_pairs ≥ 3 · max_pair_share ≤ 0.40 · max_contributor_share
   ≤ 0.30 · not flagged. Below threshold the point is publishable as an assessment only, and
   the panel says so.

   This is the single most consequential surface in the product: it is the thing that decides
   whether a price may be published as an index point or must carry the word "assessment".
   components/app/threshold-card.tsx rendered that decision as coloured text at 11px — no
   glyph, no chip, no indicator, and a <table> with no <thead>, so its four columns (check,
   observed, threshold, result) were unlabelled and a reader had to infer which number was
   the observation and which the limit. That file is P0-scaffold's and is still the dev
   gallery's; this is the index area's own, and the two differences are deliberate:

     · the verdict is a WORD and a colour, so a failing check is legible in greyscale and to
       a reader who does not distinguish red from green — colour is never the only carrier.
       The colour is the word's INK, never an edge (founder, 23 Sep 2026: no coloured edge on
       any container, the state red included). Sentence case in the body face since the Wave
       1 quiet pass (24 Sep 2026): it was an uppercase tracked mono chip with a ✓ / ✕ glyph,
       and a status glyph is on the never list (DESIGN-DIRECTION §2.8);
     · the columns are named, in both locales.

   Every number here is already fmt-v0 output (count()/pct()); it is rendered in tabular
   figures (sans, DESIGN-DIRECTION §0.1), which is what the number contract asks of a
   formatted, non-observation numeric block — so the page no longer needs the
   `data-allow-digits` escape hatch it used to wrap the card in. Server component. */
import { Panel } from '@/components/app/panel'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { fact } from '@/content/facts'
import { Decimal } from '@/domain/decimal'
import { count, pct } from '@/lib/fmt/fmt-v0'

export type ThresholdInput = {
  nTx: number
  nPairs: number
  /** decimal strings 0–1 */
  maxPairShare: string
  maxContributorShare: string
  flagged: boolean
}

export type ThresholdLabels = {
  title: string
  nTx: string
  nPairs: string
  maxPairShare: string
  maxContributorShare: string
  flagged: string
  pass: string
  fail: string
  assessment: string
  /** The four column names. Without them the table is four unlabelled columns. */
  check: string
  observed: string
  threshold: string
  result: string
}

/* The verdict, two ways at once: a word and a colour — the colour in the ink, never an edge. */
function Verdict({ pass, labels, className = '' }: { pass: boolean; labels: { pass: string; fail: string }; className?: string }) {
  return <span className={`text-caption font-medium ${pass ? 'text-foreground' : 'text-destructive'} ${className}`.trim()}>{pass ? labels.pass : labels.fail}</span>
}

export function ThresholdPanel({ input, labels, className = '' }: { input: ThresholdInput; labels: ThresholdLabels; className?: string }) {
  const tTx = Number(fact('index.threshold.n_tx').value) // lint-fmt-allow: an integer threshold, not money
  const tPairs = Number(fact('index.threshold.n_pairs').value) // lint-fmt-allow: an integer threshold, not money
  const tPair = new Decimal(fact('index.threshold.max_pair_share').value)
  const tContrib = new Decimal(fact('index.threshold.max_contributor_share').value)
  /* `id` is the parameter's own name in the signed methodology record, so the row's hook is
     the same bytes in both locales (CLAUDE.md rule 10); only `label` is translated. */
  const rows: { id: string; label: string; observed: string; threshold: string; pass: boolean }[] = [
    { id: 'n_tx', label: labels.nTx, observed: count(input.nTx), threshold: `≥ ${count(tTx)}`, pass: input.nTx >= tTx },
    { id: 'n_pairs', label: labels.nPairs, observed: count(input.nPairs), threshold: `≥ ${count(tPairs)}`, pass: input.nPairs >= tPairs },
    { id: 'max_pair_share', label: labels.maxPairShare, observed: pct(new Decimal(input.maxPairShare).times(100), 0), threshold: `≤ ${pct(tPair.times(100), 0)}`, pass: new Decimal(input.maxPairShare).lte(tPair) },
    { id: 'max_contributor_share', label: labels.maxContributorShare, observed: pct(new Decimal(input.maxContributorShare).times(100), 0), threshold: `≤ ${pct(tContrib.times(100), 0)}`, pass: new Decimal(input.maxContributorShare).lte(tContrib) },
    { id: 'flagged', label: labels.flagged, observed: input.flagged ? 'true' : 'false', threshold: 'false', pass: !input.flagged },
  ]
  const all = rows.every((r) => r.pass)

  return (
    <Panel title={labels.title} actions={<Verdict pass={all} labels={labels} />} flush className={className}>
      <Table className="text-body">
        <colgroup>
          <col style={{ width: '46%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '18%' }} />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="text-muted-foreground">
              {labels.check}
            </TableHead>
            <TableHead scope="col" className="text-right text-muted-foreground">
              {labels.observed}
            </TableHead>
            <TableHead scope="col" className="text-right text-muted-foreground">
              {labels.threshold}
            </TableHead>
            <TableHead scope="col" className="text-right text-muted-foreground">
              {labels.result}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id} data-check={r.id} data-pass={r.pass}>
              {/* No rule down the left edge (founder, 24 Sep 2026: no marker line anywhere);
                  the row's hairline below divides it from the next. The row's state is the
                  verdict's glyph, word and ink in the result column. */}
              <th scope="row" className="h-10 py-0 pr-3.5 pl-3.5 text-left align-middle text-footnote font-normal">
                {r.label}
              </th>
              <TableCell className="text-right tabular-nums text-foreground">{r.observed}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{r.threshold}</TableCell>
              <TableCell className="text-right">
                <Verdict pass={r.pass} labels={labels} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!all && <p className="m-0 border-t border-border px-3.5 py-2 text-footnote text-muted-foreground">{labels.assessment}</p>}
    </Panel>
  )
}
