/* Validation — the gate, not a warning (16 §5.3). Checks run in order; only check 1 stops
   the report short in the sense that a header mismatch makes every later check moot, but
   every check still runs and reports so the operator sees the whole picture at once. */
import { Decimal, dec, type DecimalLike, ZERO } from '@/domain/decimal'
import { reconcileMonth } from '@/domain/reconcile'
import { CanonicalRowSchema, naturalKey, type CanonicalRow, type RawCanonicalRow } from './canonical'
import { enumerateGaps, isValidCalendarDate } from './dateset'

export interface AdapterSchema {
  name: string
  /** Expected header, in order — compared against `ctx.header` (check 1). */
  header: readonly string[]
  /** The timezone convention this adapter declares for `occurred_on` (check 2). */
  timezone: string
}

export interface ValidateCtx {
  /** IsoDate `YYYY-MM-DD`. Never read from the ambient clock — the caller supplies it. */
  today: string
  /** The header actually present in the file, in order. */
  header: readonly string[]
  /** Model slugs known to resolve to a `price_point` (check 8). */
  pricePoints: ReadonlySet<string>
  statedInvoice?: { total: DecimalLike; currency: string }
  /** A prior successful load's parsed rows, to prove idempotency (check 7). Omit on a
   *  window's first load — the check then trivially passes and says so. */
  previousLoad?: readonly CanonicalRow[]
}

export interface ValidationCheck {
  n: number
  name: string
  level: 'hard' | 'soft'
  passed: boolean
  detail: string
}

export interface ValidationReport {
  checks: ValidationCheck[]
  blocked: boolean
}

export interface ReloadComparison {
  newRowCount: number
  costDelta: Decimal
}

/** The idempotency contract (16 §3.4 item 3 / §5.3 check 7): re-running any ingest window
 *  must produce zero new rows and zero cost delta against the same window's prior load. */
export function compareReload(previous: readonly CanonicalRow[], next: readonly CanonicalRow[]): ReloadComparison {
  const prevKeys = new Set(previous.map(naturalKey))
  const newRowCount = next.filter((r) => !prevKeys.has(naturalKey(r))).length
  const sum = (rows: readonly CanonicalRow[]) => rows.reduce((acc, r) => acc.plus(r.cost), ZERO)
  return { newRowCount, costDelta: sum(next).minus(sum(previous)) }
}

function headersEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

/** `validate` is the parse-and-gate boundary (16 §5.3): raw, string-valued rows in;
 *  `ValidationReport` out. A caller that needs the parsed rows for persistence calls
 *  `CanonicalRowSchema.safeParse` per row itself once `blocked` is `false` — `validate`
 *  does the same parse internally to run checks 4–10, but its own contract is the report. */
export function validate(rows: readonly RawCanonicalRow[], adapterSchema: AdapterSchema, ctx: ValidateCtx): ValidationReport {
  const checks: ValidationCheck[] = []

  // 1 — header matches the adapter's expected schema exactly. Hard.
  const headerOk = headersEqual(ctx.header, adapterSchema.header)
  checks.push({
    n: 1,
    name: 'header matches adapter schema',
    level: 'hard',
    passed: headerOk,
    detail: headerOk ? `header matches ${adapterSchema.name}` : `expected [${adapterSchema.header.join(',')}], got [${ctx.header.join(',')}]`,
  })

  // Parse every row against CanonicalRowSchema. This is where check 4's "hard on parse"
  // half happens — a row that fails to parse never reaches checks 5–10.
  const parsed: CanonicalRow[] = []
  const parseFailures: { index: number; error: string }[] = []
  for (let i = 0; i < rows.length; i++) {
    const r = CanonicalRowSchema.safeParse(rows[i])
    if (r.success) parsed.push(r.data)
    else parseFailures.push({ index: i, error: r.error.issues.map((iss) => iss.message).join('; ') })
  }

  // 2 — every occurred_on parses to a real calendar date; no future dates; timezone
  // convention declared per adapter. Hard.
  const badDates = rows.filter((r) => !isValidCalendarDate(r.occurred_on))
  const futureDates = rows.filter((r) => isValidCalendarDate(r.occurred_on) && r.occurred_on > ctx.today)
  const tzDeclared = adapterSchema.timezone.trim().length > 0
  const check2Passed = badDates.length === 0 && futureDates.length === 0 && tzDeclared
  checks.push({
    n: 2,
    name: 'dates parse, no future dates, timezone declared',
    level: 'hard',
    passed: check2Passed,
    detail: `${badDates.length} unparseable date(s), ${futureDates.length} future date(s) (today=${ctx.today}), timezone ${tzDeclared ? `declared (${adapterSchema.timezone})` : 'NOT declared'}`,
  })

  // 3 — one currency per file. Hard.
  const currencies = new Set(rows.map((r) => r.currency))
  const check3Passed = currencies.size <= 1
  checks.push({
    n: 3,
    name: 'one currency per file',
    level: 'hard',
    passed: check3Passed,
    detail: check3Passed ? `currency ${[...currencies][0] ?? '(no rows)'}` : `mixed currencies: ${[...currencies].join(', ')} — this file mixes two accounts`,
  })

  // 4 — cost/quantity parse as Decimal (hard); negatives allowed but counted (soft).
  const negatives = parsed.filter((r) => r.quantity.isNegative() || r.cost.isNegative())
  const check4Passed = parseFailures.length === 0
  checks.push({
    n: 4,
    name: 'quantity/cost parse as Decimal; negatives counted',
    level: 'hard',
    passed: check4Passed,
    detail: `${parseFailures.length} row(s) failed to parse${parseFailures.length ? ` (first: row ${parseFailures[0].index}: ${parseFailures[0].error})` : ''}; ${negatives.length} row(s) carry a negative quantity or cost (credits)`,
  })

  // 5 — date coverage is contiguous; gaps enumerated. Soft.
  const gaps = enumerateGaps(parsed.map((r) => r.occurredOn))
  checks.push({
    n: 5,
    name: 'date coverage is contiguous',
    level: 'soft',
    passed: gaps.length === 0,
    detail: gaps.length === 0 ? 'no gaps' : `${gaps.length} gap(s): ${gaps.map((g) => (g.from === g.to ? g.from : `${g.from}..${g.to}`)).join(', ')}`,
  })

  // 6 — duplicate natural keys within the file. Hard.
  const keyCounts = new Map<string, number>()
  for (const r of parsed) keyCounts.set(naturalKey(r), (keyCounts.get(naturalKey(r)) ?? 0) + 1)
  const dupKeys = [...keyCounts.entries()].filter(([, c]) => c > 1)
  checks.push({
    n: 6,
    name: 'no duplicate natural keys',
    level: 'hard',
    passed: dupKeys.length === 0,
    detail: dupKeys.length === 0 ? 'no duplicates' : `${dupKeys.length} duplicate key(s), e.g. "${dupKeys[0][0]}" ×${dupKeys[0][1]}`,
  })

  // 7 — idempotency: re-load produces 0 new rows, 0 cost delta. Hard.
  if (ctx.previousLoad) {
    const cmp = compareReload(ctx.previousLoad, parsed)
    checks.push({
      n: 7,
      name: 'idempotent reload (0 new rows, 0 cost delta)',
      level: 'hard',
      passed: cmp.newRowCount === 0 && cmp.costDelta.isZero(),
      detail: `${cmp.newRowCount} new row(s), cost delta ${cmp.costDelta.toString()}`,
    })
  } else {
    checks.push({ n: 7, name: 'idempotent reload (0 new rows, 0 cost delta)', level: 'hard', passed: true, detail: 'no previous load supplied — first load of this window' })
  }

  // 8 — model resolves to a price_point for ≥90% of classified cost (soft <90%, hard <60%).
  const classified = parsed.filter((r) => r.billingClass !== null)
  const classifiedCost = sumCost(classified)
  const resolvedCost = sumCost(classified.filter((r) => r.model !== null && ctx.pricePoints.has(r.model)))
  const resolvedRatio = classifiedCost.isZero() ? new Decimal(1) : resolvedCost.div(classifiedCost)
  const check8Hard = resolvedRatio.lt('0.60')
  const check8Passed = resolvedRatio.gte('0.90')
  checks.push({
    n: 8,
    name: 'model resolves to a price_point for ≥90% of classified cost',
    level: check8Hard ? 'hard' : 'soft',
    passed: check8Passed,
    detail: `${resolvedRatio.times(100).toDecimalPlaces(2).toString()}% of classified cost resolved to a price_point`,
  })

  // 9 — classified share ≥60% of cost. Soft — below 60% the dTok figures are `derived`.
  const totalCost = sumCost(parsed)
  const classifiedRatio = totalCost.isZero() ? new Decimal(1) : classifiedCost.div(totalCost)
  checks.push({
    n: 9,
    name: 'billing_class classified for ≥60% of cost',
    level: 'soft',
    passed: classifiedRatio.gte('0.60'),
    detail: `${classifiedRatio.times(100).toDecimalPlaces(2).toString()}% of cost classified — below 60% dTok figures are 'derived'`,
  })

  // 10 — month-total reconciliation vs the stated invoice. Hard at the report boundary.
  if (ctx.statedInvoice) {
    const { deltaPct, verdict } = reconcileMonth(totalCost, ctx.statedInvoice.total)
    checks.push({
      n: 10,
      name: 'month total reconciles to the stated invoice',
      level: 'hard',
      passed: verdict !== 'block',
      detail: `delta ${deltaPct.toDecimalPlaces(4).toString()}% (${verdict}) — ingested ${totalCost.toString()} vs stated ${dec(ctx.statedInvoice.total).toString()} ${ctx.statedInvoice.currency}`,
    })
  } else {
    checks.push({ n: 10, name: 'month total reconciles to the stated invoice', level: 'hard', passed: true, detail: 'no stated invoice supplied for this window' })
  }

  const blocked = checks.some((c) => c.level === 'hard' && !c.passed)
  return { checks, blocked }
}

function sumCost(rows: readonly CanonicalRow[]): Decimal {
  return rows.reduce((acc, r) => acc.plus(r.cost), ZERO)
}
