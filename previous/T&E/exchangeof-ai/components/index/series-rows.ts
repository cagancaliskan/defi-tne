/* What a series says about itself in one chip, and where its last value is (Wave 6, W6-L4, 26 Sep
   2026; w6-staff-merges.md §6.14–6.15). Shared by Index › Series (the Status column) and the series
   page's head, so the list and the record never name one series two ways.

   THE CHIP IS ONE OF FIVE (A6 §6.14): Index · Assessment (few trades) · Suspended · Ended · Draft.
     · suspended and de-listed win: a series that does not publish says so, whatever it published;
     · then a computed day nobody has published yet — the draft waiting for its decision;
     · then what the last published day was: an index point, or an assessment below threshold;
     · a series that has published nothing and has nothing computed has no chip at all — "computed
       but not published" would be false, and an em dash is the truth (CLAUDE.md rule 2). */
import type { ChipTone } from '@/components/figure/state-chip'
import type { PointRow, SeriesRow } from '@/lib/queries/index/read'

export type SeriesStatusCode = 'index' | 'assessment' | 'suspended' | 'delisted' | 'draft'

/** The `index.*` message key of each chip's words. Index and Assessment are the public names
 *  (`/series` reads the same two), the rest the area's own state glosses. */
export const SERIES_STATUS_GLOSS: Record<SeriesStatusCode, string> = {
  index: 'public.indexGloss',
  assessment: 'public.assessmentGloss',
  suspended: 'states.suspended',
  delisted: 'states.delisted',
  draft: 'states.draft',
}

const TONE: Record<SeriesStatusCode, ChipTone> = { index: 'neutral', assessment: 'neutral', suspended: 'refused', delisted: 'neutral', draft: 'progress' }

/** The latest published revision of the latest published day (points arrive as_of desc, revision desc). */
export function latestPublished(points: readonly PointRow[]): PointRow | null {
  return points.find((p) => p.publishedAt !== null) ?? null
}

/** The computed day nobody has published yet, if there is one. */
export function draftOf(points: readonly PointRow[]): PointRow | null {
  return points.find((p) => p.publishedAt === null) ?? null
}

export function seriesStatus(s: Pick<SeriesRow, 'suspendedAt' | 'delistedAt'>, points: readonly PointRow[]): { code: SeriesStatusCode; tone: ChipTone } | null {
  const code: SeriesStatusCode | null = s.delistedAt
    ? 'delisted'
    : s.suspendedAt
      ? 'suspended'
      : draftOf(points)
        ? 'draft'
        : (() => {
            const last = latestPublished(points)
            return last ? (last.flagged ? 'assessment' : 'index') : null
          })()
  return code === null ? null : { code, tone: TONE[code] }
}
