/* numeric ↔ Decimal. Invariant: money is a Decimal, never a JavaScript number (CLAUDE.md
   rule 3). Postgres `numeric` arrives from postgres.js as a STRING — which is correct and
   lossless — and the danger is the innocent `Number(row.amount)` somewhere downstream.
   These custom types make the Drizzle-typed value a `Decimal` at the boundary, so the
   float never exists.

   Two shapes, matching the two column families the whole schema uses:
     money(…)  numeric(20,6)   every amount, always beside a `*_currency char(3)`
     rate(…)   numeric(20,10)  every rate / price-per-unit (signed: a transfer price may
                               be negative — 20 §5)
     ratio(p,s)               shares, percentages and fee rates that are NOT money

   Rounding to the column's scale happens here in TypeScript with ROUND_HALF_EVEN
   (domain/decimal.ts), because Postgres rounds half away from zero. */
import { customType } from 'drizzle-orm/pg-core'
import { Decimal, dec } from '@/domain/decimal'

function decimalColumn(precision: number, scale: number) {
  return customType<{ data: Decimal; driverData: string; notNull: false; default: false }>({
    dataType() {
      return `numeric(${precision}, ${scale})`
    },
    fromDriver(value: string): Decimal {
      return dec(value)
    },
    toDriver(value: Decimal | string): string {
      return dec(value).toDP(scale, Decimal.ROUND_HALF_EVEN).toString()
    },
  })
}

/** numeric(20,6) — every money column in the schema. */
export const money = decimalColumn(20, 6)
/** numeric(20,10) — every rate and price-per-unit. Signed. */
export const rate = decimalColumn(20, 10)
/** numeric(5,4) — shares, fee rates, caps. Not money: no currency sibling. */
export const ratio = decimalColumn(5, 4)
/** numeric(8,4) — percentages and factors (step changes, deltas). */
export const factor = decimalColumn(8, 4)
/** numeric(20,4) — quantities (units, reference quantities). */
export const quantity = decimalColumn(20, 4)

/** The scales, exported so tests and the seed can round the same way the driver will. */
export const SCALE = { money: 6, rate: 10, ratio: 4, factor: 4, quantity: 4 } as const
