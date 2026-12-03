/* The record's History fold (W3-L2, 26 Sep 2026; w3-register.md §4.2 History, §6.2, R5): revisions
   grouped by person and day (`groupRevisions`), each group drawn by <RevisionDiff flat> — one
   sentence, one grey line per term, no header bar, no counts, no red and no nested fold. The
   default <RevisionDiff> is unchanged (its own tests: ./quiet-pass.test.ts). */
import { createElement as h, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { RevisionDiff, groupRevisions, type RevisionLike } from '@/components/register/revision-diff'

const html = (node: ReactNode) => renderToStaticMarkup(h(Fragment, null, node))

const SAM = '0b6f3c1e-4a2d-4f7e-9c11-2d3e4f5a6b7c'
const HELEN = '1c7a4d2f-5b3e-4a8f-8d22-3e4f5a6b7c8d'
const TERMS = new Set(['committed_rate', 'rollover', 'region', 'ends_on'])
const keep = (f: string) => TERMS.has(f)

const rev = (version: number, at: string, changedBy: string | null, changed: [string, string, string][]): RevisionLike => ({
  version,
  at,
  changedBy,
  changed: changed.map(([field, before, after]) => ({ field, before, after })),
})

describe('groupRevisions: by person and day, newest first', () => {
  const revisions = [
    rev(5, '2026-09-03T10:00:00.000Z', HELEN, [['data_quality', '"unverified"', '"verified"'], ['verified_by', 'null', `"${HELEN}"`]]),
    rev(4, '2026-09-02T16:00:00.000Z', SAM, [['committed_rate', '"0.0200"', '"0.0240"'], ['terms_pending', '["committed_rate"]', '[]']]),
    rev(3, '2026-09-02T15:00:00.000Z', SAM, [['committed_rate', 'null', '"0.0200"'], ['rollover', '"unknown"', '"forfeit"']]),
    rev(2, '2026-09-02T09:00:00.000Z', SAM, [['region', 'null', '"us-east"']]),
    rev(1, '2026-09-01T09:00:00.000Z', SAM, [['ends_on', '"2027-01-10"', '"2027-01-10"']]),
  ]
  const groups = groupRevisions(revisions, keep)

  it('one group per person and day; bookkeeping is not a change of terms, so that group is not drawn', () => {
    expect(groups.map((g) => [g.changedBy, g.day])).toEqual([[SAM, '2026-09-02']])
  })

  it('a field changed twice in a day reads once: its first before and its last after', () => {
    const rate = groups[0]!.changed.find((c) => c.field === 'committed_rate')
    expect(rate).toEqual({ field: 'committed_rate', before: 'null', after: '"0.0240"' })
    expect(groups[0]!.changed.map((c) => c.field).sort()).toEqual(['committed_rate', 'region', 'rollover'])
  })

  it('a field that came back to where it started is dropped, and an empty group with it', () => {
    expect(groupRevisions([revisions[4]!], keep)).toEqual([])
  })

  it('newest group first, by the latest revision in each', () => {
    const two = groupRevisions(
      [rev(7, '2026-09-05T09:00:00.000Z', HELEN, [['region', '"us-east"', '"eu-west"']]), rev(6, '2026-09-04T09:00:00.000Z', SAM, [['rollover', '"forfeit"', '"rollover"']])],
      keep,
    )
    expect(two.map((g) => g.changedBy)).toEqual([HELEN, SAM])
  })
})

describe('RevisionDiff flat: one sentence, grey lines, no nested fold', () => {
  const labels = {
    none: 'none',
    fields: { committed_rate: 'Committed rate', rollover: 'Unused value at expiry', ends_on: 'Ends', clause_refs: 'Clauses' },
    yes: 'Yes',
    no: 'No',
    details: 'Details',
    currency: 'USD' as const,
    words: (field: string, code: string) => (field === 'rollover' ? ({ forfeit: 'Forfeited at expiry', unknown: 'Not stated' } as Record<string, string>)[code] : undefined),
  }
  const out = html(
    h(RevisionDiff, {
      flat: true,
      title: 'Sam Lee changed three terms on 2 Sep 2026.',
      changed: [
        { field: 'committed_rate', before: 'null', after: '"0.0240"' },
        { field: 'rollover', before: '"unknown"', after: '"forfeit"' },
        { field: 'ends_on', before: '"2027-01-10"', after: '"2027-02-28"' },
        { field: 'clause_refs', before: '{}', after: '{"amount":{"page":1}}' },
      ],
      labels,
    }),
  )

  it('the sentence, then each term as "Label: before → after" in words', () => {
    expect(out).toContain('>Sam Lee changed three terms on 2 Sep 2026.<')
    expect(out).toMatch(/data-field="rollover"[^]*Unused value at expiry[^]*Not stated[^]*→[^]*Forfeited at expiry/)
    expect(out).toContain('$0.02')
    expect(out).toContain('28 Feb 2027')
  })

  it('a machine-shaped value is not a line, and nothing folds, nothing is red, nothing sits on --muted', () => {
    expect(out).not.toContain('data-field="clause_refs"')
    expect(out).not.toMatch(/<details|text-destructive|bg-muted|font-mono/)
  })

  it('the default mode is unchanged: the header bar and the counts', () => {
    const plain = html(h(RevisionDiff, { title: 'Version 2', changed: [{ field: 'ends_on', before: '"2027-01-10"', after: '"2027-02-28"' }], labels }))
    expect(plain).toContain('bg-muted')
    expect(plain).toContain('+1 −1')
  })
})
