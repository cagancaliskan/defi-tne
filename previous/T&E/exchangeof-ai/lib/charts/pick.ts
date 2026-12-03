/* lib/charts/pick.ts — the only way a stored row becomes a chart point (charts spec §2.5, §7.2).

   A point that reaches a client component is published in the flight payload, and a spread row
   (`{ ...row }`) would publish whatever the SELECT happened to return — a percentile, a seller id,
   an attribution blob. So a reader never spreads: it maps each row through `pickExact(row, KEYS)`,
   which copies exactly the allowlisted keys and refuses a row that lacks one. The `*PointOf`
   helpers add the value checks the payload types promise, and `fixingPointOf` applies THE ONE
   PREDICATE (spec §2.5, A5): a row with no value or no transactions is not an observation and
   returns null, never a zero.

   Pure and client-safe; lane A's readers (lib/queries/charts/**) are its callers. */
import { isIsoDate, isIsoZ } from '@/domain/clock/types'
import { COUNT_POINT_KEYS, FIXING_POINT_KEYS, STAFF_POINT_KEYS, STEP_POINT_KEYS, type CountPoint, type FixingPoint, type StaffPoint, type StepPoint } from './types'

/** Exactly `keys`, copied from `row`; throws when one is missing (a reader that forgot a column
 *  is a bug, not a null). Extra keys on the row are dropped, never copied. The values are
 *  `unknown` on purpose: the `*PointOf` builders below check them into the payload types. */
export function pickExact<K extends string>(row: object, keys: readonly K[]): Record<K, unknown> {
  const src = row as Record<string, unknown>
  const out = {} as Record<K, unknown>
  for (const k of keys) {
    if (!Object.prototype.hasOwnProperty.call(src, k) || src[k] === undefined) throw new TypeError(`lib/charts/pick: row has no ${JSON.stringify(k)}`)
    out[k] = src[k]
  }
  return out
}

const DECIMAL = /^-?\d+(?:\.\d+)?$/

const bad = (what: string, v: unknown): never => {
  // JSON cannot spell a BigInt (it throws), and a BigInt count is exactly what this must name.
  throw new TypeError(`lib/charts/pick: ${what} is malformed: ${typeof v === 'bigint' ? `${v}n` : JSON.stringify(v)}`)
}
const count = (v: unknown, what: string): number => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : bad(what, v))
const dateOf = (v: unknown, what: string): string => (isIsoDate(v) ? v : bad(what, v))
const instant = (v: unknown, what: string): string => (isIsoZ(v) ? v : bad(what, v))
const decimalOf = (v: unknown, what: string): string => (typeof v === 'string' && DECIMAL.test(v) ? v : bad(what, v))

/** The published-point predicate, stated once: a value and at least one transaction. The same
 *  test as lib/charts/shape.ts `isPublished` and the readers' `WHERE value IS NOT NULL AND n_tx > 0`. */
export function isObservation(row: { v: unknown; n: unknown }): boolean {
  return row.v !== null && row.v !== undefined && typeof row.n === 'number' && row.n > 0
}

/** A row whose columns are already aliased to `FixingPoint`'s keys → the point, or null when the
 *  row is not a published observation (A5). Throws on a malformed value — `n` FIRST: a count that
 *  arrives as a BigInt (a `count(*)` aliased as `n`) or a string would fail `isObservation`'s
 *  number test and drop every row in silence, which reads as "nothing published". A NULL count is
 *  no transaction, and not a point. */
export function fixingPointOf(row: object): FixingPoint | null {
  const p = pickExact(row, FIXING_POINT_KEYS)
  if (p.n !== null) count(p.n, 'n')
  if (!isObservation(p)) return null
  return {
    t: dateOf(p.t, 't'),
    v: decimalOf(p.v, 'v'),
    n: count(p.n, 'n'),
    cp: count(p.cp, 'cp'),
    pairs: count(p.pairs, 'pairs'),
    flagged: typeof p.flagged === 'boolean' ? p.flagged : bad('flagged', p.flagged),
    publishedAt: instant(p.publishedAt, 'publishedAt'),
    revisedAt: p.revisedAt === null ? null : instant(p.revisedAt, 'revisedAt'),
    mv: typeof p.mv === 'string' && p.mv.length > 0 ? p.mv : bad('mv', p.mv),
  }
}

/** Index and regulator only: a computed point, published or draft, with the window's p10/p90. */
export function staffPointOf(row: object): StaffPoint | null {
  const p = pickExact(row, STAFF_POINT_KEYS)
  if (p.v === null) return null
  return {
    t: dateOf(p.t, 't'),
    v: decimalOf(p.v, 'v'),
    n: count(p.n, 'n'),
    cp: count(p.cp, 'cp'),
    pairs: count(p.pairs, 'pairs'),
    flagged: typeof p.flagged === 'boolean' ? p.flagged : bad('flagged', p.flagged),
    publishedAt: p.publishedAt === null ? null : instant(p.publishedAt, 'publishedAt'),
    revisedAt: p.revisedAt === null ? null : instant(p.revisedAt, 'revisedAt'),
    mv: typeof p.mv === 'string' && p.mv.length > 0 ? p.mv : bad('mv', p.mv),
    createdAt: instant(p.createdAt, 'createdAt'),
    lo: p.lo === null ? null : decimalOf(p.lo, 'lo'),
    hi: p.hi === null ? null : decimalOf(p.hi, 'hi'),
  }
}

export function countPointOf(row: object): CountPoint {
  const p = pickExact(row, COUNT_POINT_KEYS)
  return { t: dateOf(p.t, 't'), c: count(p.c, 'c'), open: typeof p.open === 'boolean' ? p.open : bad('open', p.open) }
}

const STEP_KINDS = ['posted', 'derived', 'estimate'] as const
const STEP_BASES = ['list', 'derived'] as const

export function stepPointOf(row: object): StepPoint {
  const p = pickExact(row, STEP_POINT_KEYS)
  return {
    from: dateOf(p.from, 'from'),
    to: p.to === null ? null : dateOf(p.to, 'to'),
    v: decimalOf(p.v, 'v'),
    kind: (STEP_KINDS as readonly unknown[]).includes(p.kind) ? (p.kind as StepPoint['kind']) : bad('kind', p.kind),
    basis: (STEP_BASES as readonly unknown[]).includes(p.basis) ? (p.basis as StepPoint['basis']) : bad('basis', p.basis),
    at: instant(p.at, 'at'),
  }
}
