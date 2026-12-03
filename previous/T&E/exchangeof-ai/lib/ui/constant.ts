/* A column that says the same thing on every row says it once (Wave 1 quiet pass, BUILD-SPEC
   §2.2 item 16; the DROP-IF-CONSTANT inventory rows).

   A table whose "Owner" column reads "auto" on all twelve rows, or whose "Channel" column is
   "email" everywhere, spends a column telling the reader nothing a sentence above the table
   could say once. `constantValue` answers "is this column constant here?" so the page can
   drop the column and, when the value matters, print it once in words.

   Deliberately strict: two rows at least (one row is not a pattern), every row non-null (a
   missing value is a difference), and exact string equality. Pure. */

/** The one value `key` takes on every row, or `null` when there are fewer than two rows, a
 *  row has no value, or any two rows differ. */
export function constantValue<T>(rows: readonly T[], key: (r: T) => string | null): string | null {
  if (rows.length < 2) return null
  const first = key(rows[0]!)
  if (first === null) return null
  for (let i = 1; i < rows.length; i++) {
    if (key(rows[i]!) !== first) return null
  }
  return first
}
