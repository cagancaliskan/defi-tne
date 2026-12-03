/* submitQuoteAction (lib/actions/market-seller/quotes.ts) must never be the thing that sets
   `market.quote.valid_until` — that is market.quote_validity() (migration 0007), the
   BEFORE INSERT/UPDATE trigger ADR-12 names as authoritative: valid_until is always
   rfq.deadline_at + 48h "from reveal", regardless of what any caller writes. wave2-reviews
   P5-C#2 found the action passing `rfq.deadlineAt` straight into the `valid_until` column,
   which reads as the app setting validity to the deadline itself rather than the trigger
   computing deadline + 48h — harmless only because the trigger overwrites it unconditionally
   before the row lands. The fix removes the column from the action's INSERT entirely so
   there is exactly one writer of this field.

   No database here (tests/actions is pure TypeScript per vitest.config.ts); the trigger's
   own arithmetic is pinned without a database in domain/rfq's quoteValidUntil (see
   tests/unit/domain/rfq/rfq.test.ts, "quoteValidUntil is exactly deadline_at + 48h
   (ADR-12)") and against real Postgres in tests/db/*. This test pins the action-layer
   half of the fix: the insert statement text has no `valid_until` column and never
   interpolates `rfq.deadlineAt` (or any renamed alias of it) into a value. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = readFileSync(join(process.cwd(), 'lib/actions/market-seller/quotes.ts'), 'utf8')

function insertStatement(src: string): string {
  const start = src.indexOf('insert into market.quote')
  expect(start, 'expected an `insert into market.quote` statement in quotes.ts').toBeGreaterThan(-1)
  const end = src.indexOf('`,', start)
  return src.slice(start, end === -1 ? undefined : end)
}

describe('submitQuoteAction never writes valid_until (P5-C#2, ADR-12)', () => {
  const insert = insertStatement(SRC)

  it('the insert column list omits valid_until — the trigger is the only writer', () => {
    const columnList = insert.slice(insert.indexOf('('), insert.indexOf(')'))
    expect(columnList).not.toMatch(/valid_until/)
  })

  it('the rfq deadline is never interpolated into the insert VALUES', () => {
    const values = insert.slice(insert.indexOf('values'))
    expect(values).not.toMatch(/deadlineAt/)
  })

  it('the on conflict update path does not touch valid_until either', () => {
    const onConflict = insert.slice(insert.indexOf('on conflict'))
    expect(onConflict).not.toMatch(/valid_until/)
  })

  it('the source names the trigger as the authority, so a future edit does not silently re-add this', () => {
    expect(SRC).toMatch(/quote_validity/)
    expect(SRC).toMatch(/ADR-12/)
  })
})
