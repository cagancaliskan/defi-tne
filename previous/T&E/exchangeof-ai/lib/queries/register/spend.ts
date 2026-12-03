/* Spend — /register/spend (W3-L4, 26 Sep 2026; w3-register.md §4.6, §5.5). A page query (V2).

   ONE TABLE WITH "GROUP BY". The three stacked slice tables of /register/consumption and the three
   price tables of /register/price were one question asked six ways: where did the money go, and
   what did a million tokens cost there. Here it is asked once, by one dimension at a time — team,
   project, workload, provider or model — over the same ninety days both old pages read.

   THE DIMENSION NEVER REACHES SQL TEXT. `?by=` is a string from the URL. `spendDimension` maps
   it onto the five names or falls back to team, and `COLUMN` maps a name onto a fixed SQL
   fragment written here; a key (`?key=`) is only ever a bound parameter. An unknown `by` is the
   default view, never a 404 and never an empty body (lib/nav/tabs.ts's rule for `?view=`).

   NOTHING IS RESTATED. The aggregate columns and their ratios are the price page's
   (`PRICE_AGG`, `priceRow`), and the sentence's three shares are the attribution arithmetic
   (`attributionTotalsIn`), both in views.ts. What this module adds is the grouping, the share
   of the total in Decimal, and the residual's place in the list.

   A NULL KEY IS A ROW, NAMED. Spend on no team, project or workload is "(unattributed)", and on
   no model "(unclassified)" — the sentinels views.ts already wrote — and the page reads them as
   "Not attributed" / "Not classified". That row is the attribution residual, and it is SHOWN,
   NEVER HIDDEN (05 §2.10): `visibleRows` keeps it on screen whatever the cap cuts. A customer
   key that is literally the sentinel string would share its sheet with the null group; the
   sheet filters `is null` for the sentinel, so the null group is the one it opens.

   Every amount leaves as a decimal string; nothing here is a JavaScript number (rule 3). */
import { ZERO, dec } from '@/domain/decimal'
import type { TenantContext } from '@/lib/auth/session'
import { latestSpreadsIn, type SpreadRow } from './computations'
import { listCommitmentsIn } from './commitments'
import { ALL_DEPARTMENTS, teamDeptCondition, type DeptFilter } from './department-filter'
import { asRegisterTenant, one, raw, rows, toIso, type Num } from './sql'
import { PRICE_AGG, attributionTotalsIn, priceRow, type PriceRow } from './views'

type Fragment = ReturnType<typeof raw>

export const SPEND_DIMENSIONS = ['team', 'project', 'workload', 'provider', 'model'] as const
export type SpendDimension = (typeof SPEND_DIMENSIONS)[number]
export const DEFAULT_DIMENSION: SpendDimension = 'team'

/** What a group splits into on its sheet: the models it ran on, or — for a model — the teams. */
export const NEXT_DIMENSION: Readonly<Record<SpendDimension, SpendDimension>> = {
  team: 'model',
  project: 'model',
  workload: 'model',
  provider: 'model',
  model: 'team',
}

/** The window both views read: the sentence says "in the last ninety days", never a control. */
export const SPEND_WINDOW_DAYS = 90

/** Rows drawn before "{n} more" (T2: at most ten rows; eight and the "more" row is nine). */
export const SPEND_ROWS = 8

export const UNATTRIBUTED = '(unattributed)'
export const UNCLASSIFIED = '(unclassified)'

/** `?by=` as one of the five, or team. */
export function spendDimension(by: unknown): SpendDimension {
  return typeof by === 'string' && (SPEND_DIMENSIONS as readonly string[]).includes(by) ? (by as SpendDimension) : DEFAULT_DIMENSION
}

/** The key a null reads as in this dimension. */
export function missingKeyOf(d: SpendDimension): string {
  return d === 'model' ? UNCLASSIFIED : UNATTRIBUTED
}

/* The whitelist. The ONLY SQL text a dimension becomes. */
const COLUMN: Readonly<Record<SpendDimension, Fragment>> = {
  team: raw`team_ref`,
  project: raw`project_ref`,
  workload: raw`workload_ref`,
  provider: raw`provider::text`,
  model: raw`model`,
}

/** The column fragment for `?by=` — a fixed fragment, whatever the string was. */
export function dimensionColumn(by: unknown): Fragment {
  return COLUMN[spendDimension(by)]
}

/** One group: the price aggregate, its share of the total, and whether it is the null key. */
export type SpendRow = PriceRow & { share: Num; missing: boolean }

/** Aggregate rows (`key` plus `PRICE_AGG`) as the table shows them: the null key named, the
 *  share of their own total taken in Decimal, largest first. */
export function spendRows(input: readonly Record<string, unknown>[], d: SpendDimension): { rows: SpendRow[]; totalUsd: Num } {
  const missingKey = missingKeyOf(d)
  const built = input.map((x) => {
    const missing = x.key === null || x.key === undefined
    return { ...priceRow(missing ? missingKey : String(x.key), x), missing }
  })
  const total = built.reduce((t, r) => (r.costUsd === null ? t : t.plus(dec(r.costUsd))), ZERO)
  const out: SpendRow[] = built.map((r) => ({
    ...r,
    share: r.costUsd === null || total.isZero() ? null : dec(r.costUsd).dividedBy(total).toDecimalPlaces(4).toString(),
  }))
  /* Ties by key in code-point order, never `localeCompare`: the build machine is Turkish, and an
     ambient-locale sort would order the same rows differently per machine (scripts/lint-fmt.ts). */
  const byKey = (a: SpendRow, b: SpendRow) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
  out.sort((a, b) => {
    if (a.costUsd === null || b.costUsd === null) return a.costUsd === b.costUsd ? byKey(a, b) : a.costUsd === null ? 1 : -1
    const c = dec(b.costUsd).comparedTo(dec(a.costUsd))
    return c !== 0 ? c : byKey(a, b)
  })
  return { rows: out, totalUsd: out.length ? total.toDecimalPlaces(6).toString() : null }
}

/** The rows drawn, and how many wait behind "{n} more". The residual is never among the hidden:
 *  the largest attributed rows fill the cap less one, and the residual follows them. `all`
 *  draws every row. */
export function visibleRows(input: readonly SpendRow[], all: boolean, cap = SPEND_ROWS): { shown: SpendRow[]; more: number } {
  if (all || input.length <= cap) return { shown: [...input], more: 0 }
  const residual = input.filter((r) => r.missing)
  const named = input.filter((r) => !r.missing)
  const room = Math.max(0, cap - residual.length)
  return { shown: [...named.slice(0, room), ...residual], more: named.length - room }
}

export type SpendView = {
  by: SpendDimension
  rows: SpendRow[]
  /** Σ cost over the rows: what the table's shares are of. Null when nothing was spent. */
  totalUsd: Num
  /** (attributed + on-demand) ÷ total — "{attributed} is attributed". */
  coverage: Num
  /** "{committed} drew on commitments". */
  committedShare: Num
  /** Spend attributed to nothing: "{residual} is not attributed to anyone yet." when not zero. */
  unattributedUsd: Num
  observedAt: string | null
  windowDays: number
  /** The department chip (Round 3 Stage 3, ./department-filter.ts): the rows and `totalUsd` are the
   *  department's; the three shares stay the company's, so the page draws them only under All. */
  dept: DeptFilter
}

const since = (today: string) => raw`occurred_on >= (${today}::date - ${SPEND_WINDOW_DAYS}::int)`

export async function spendView(ctx: TenantContext, today: string, by: unknown, dept: DeptFilter = ALL_DEPARTMENTS): Promise<SpendView> {
  const d = spendDimension(by)
  return asRegisterTenant(ctx, async (tx) => {
    const grouped = await rows<Record<string, unknown>>(
      tx,
      raw`select ${COLUMN[d]} as key, ${PRICE_AGG} from register.usage_line_current where ${since(today)} and ${teamDeptCondition(dept)} group by 1`,
    )
    const totals = await attributionTotalsIn(tx, today)
    const { rows: out, totalUsd } = spendRows(grouped, d)
    return {
      by: d,
      rows: out,
      totalUsd,
      coverage: totals.coverage,
      committedShare: totals.committedShare,
      unattributedUsd: totals.unattributedUsd,
      observedAt: totals.observedAt,
      windowDays: SPEND_WINDOW_DAYS,
      dept,
    }
  })
}

export type SpendGroup = {
  by: SpendDimension
  key: string
  missing: boolean
  /** The group itself; `share` is of all spend in the window. */
  facts: SpendRow
  /** The group by `NEXT_DIMENSION[by]`; each `share` is of the group. */
  split: { by: SpendDimension; rows: SpendRow[] }
  observedAt: string | null
}

/** A key longer than any stored ref is not a group; it is never sent to the database. */
const MAX_KEY = 512

/** One group's sheet, or null when nothing was spent under that key in the window. */
export async function spendGroup(ctx: TenantContext, today: string, by: unknown, key: string, dept: DeptFilter = ALL_DEPARTMENTS): Promise<SpendGroup | null> {
  const d = spendDimension(by)
  if (key === '' || key.length > MAX_KEY) return null
  const next = NEXT_DIMENSION[d]
  const missing = key === missingKeyOf(d)
  // The department chip narrows the group as it narrowed the table it was opened from.
  const match = missing ? raw`${COLUMN[d]} is null and ${teamDeptCondition(dept)}` : raw`${COLUMN[d]} = ${key} and ${teamDeptCondition(dept)}`
  return asRegisterTenant(ctx, async (tx) => {
    const self = await one<Record<string, unknown>>(tx, raw`select ${PRICE_AGG} from register.usage_line_current where ${since(today)} and ${match}`)
    if (!self || self.cost === null || self.cost === undefined) return null
    const all = await one<{ cost: string | null }>(tx, raw`select sum(cost_usd_ref)::text as cost from register.usage_line_current where ${since(today)}`)
    const split = await rows<Record<string, unknown>>(tx, raw`select ${COLUMN[next]} as key, ${PRICE_AGG} from register.usage_line_current where ${since(today)} and ${match} group by 1`)
    const stamp = await one<{ at: string | null }>(tx, raw`select max(finished_at) as at from register.ingest_run`)
    const row = priceRow(key, self)
    const total = all?.cost ? dec(all.cost) : ZERO
    const share = row.costUsd === null || total.isZero() ? null : dec(row.costUsd).dividedBy(total).toDecimalPlaces(4).toString()
    return {
      by: d,
      key,
      missing,
      facts: { ...row, share, missing },
      split: { by: next, rows: spendRows(split, next).rows },
      observedAt: toIso(stamp?.at ?? null),
    }
  })
}

/** "Price paid vs list": one row per commitment that has a price position, soonest end first
 *  (the Commitments order). */
export type PricePaidRow = { commitmentId: string; label: string; spread: SpreadRow }

export async function pricePaidView(ctx: TenantContext): Promise<PricePaidRow[]> {
  return asRegisterTenant(ctx, async (tx) => {
    const commitments = await listCommitmentsIn(tx)
    const spreads = await latestSpreadsIn(tx)
    return commitments.flatMap((c) => {
      const spread = spreads.get(c.id)
      return spread ? [{ commitmentId: c.id, label: c.label, spread }] : []
    })
  })
}
