/* The hash of the preview a reader saw (Round 4 · Part 2, debt register #65).

   "Publish today's value…" is one act: the series page shows today's calculation — computed live,
   nothing written — and the action computes it again, records it and publishes it in one index
   transaction (lib/actions/index/series.ts `publishTodayAction`). Between the two, a print can
   arrive, a pack can be held, the day can turn or the methodology can change. So the page sends
   the hash of what it showed, the action hashes what it is about to publish, and a difference is
   the refusal `preview_changed`: the reader looks again, then publishes. Nobody publishes a value
   they did not see.

   What the hash covers is everything that decides the published row and its input trail: the day,
   the methodology version, the value and its band, the counts and the shares the thresholds read,
   the flag and its reasons, and every candidate's decision (included or why not, and its weight),
   in reference order. Not the attribution: it is the previous published day's arithmetic, not
   today's, and the reader is not shown it here.

   Pure: no database, no clock. The same function runs in the page and in the action, over the
   same `computeWindow` result, so equal inputs give equal hashes by construction. */
import { createHash } from 'node:crypto'

import type { ComputedWindow } from '@/lib/queries/index/write'
import { decStr } from './assessment'

/** Bumped when the hashed shape changes, so an old page's hash can never match a new one. */
const SHAPE = 'preview-v1'

/** The canonical text of a computed window: fixed key order, decimals as plain strings. */
export function previewText(w: Pick<ComputedWindow, 'asOf' | 'params' | 'assessment'>): string {
  const d = w.assessment.draft
  const empty = d.nTx === 0
  const decisions = [...w.assessment.decisions]
    .sort((a, b) => (a.referenceId < b.referenceId ? -1 : a.referenceId > b.referenceId ? 1 : 0))
    .map((c) => [c.referenceId, c.included, c.exclusionReason, c.weight])
  return JSON.stringify([
    SHAPE,
    w.asOf,
    w.params.version,
    empty ? null : decStr(d.value),
    empty ? null : decStr(d.p10),
    empty ? null : decStr(d.p90),
    d.nTx,
    d.nPairs,
    decStr(d.maxPairShare),
    decStr(d.maxContributorShare),
    d.flagged,
    [...d.flagReason],
    w.assessment.counterparties,
    decisions,
  ])
}

/** SHA-256 (hex) of `previewText`: what the page sends and the action checks. */
export function previewHash(w: Pick<ComputedWindow, 'asOf' | 'params' | 'assessment'>): string {
  return createHash('sha256').update(previewText(w), 'utf8').digest('hex')
}
