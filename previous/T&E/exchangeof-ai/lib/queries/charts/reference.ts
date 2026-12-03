/* lib/queries/charts/reference.ts — the list rate a licensee's chart can draw beside the fixing
   (charts spec §2.1 `ref.list_rate`, §2.5).

   A STEP, NEVER A LINE. `register.instrument_list_rate` is bitemporal: each row is in force over
   `[effective_from, effective_to)`, so the chart draws a flat step per row and joins nothing —
   the rate on a day between two rows is the earlier row's, never an interpolation. `to` is the
   row's end date, exclusive; null while it is still in force.

   Only `list` and `derived` rows are a list rate (a committed or promotional rate is somebody's
   deal, not the provider's price). The kind the chart labels it with: `list` → posted, `derived`
   → derived, and a row whose source is tagged `[EST]` → estimate, whatever its basis — the seed
   marks every figure it had to assume that way (db/seed/reference.ts).

   Read in the tenant's own session — the reference grant on the table is app_tenant's (0020), and
   a tenant session is the only one a licensee's chart opens. Never a staff session. Server-only;
   the market and register sides only (this file names nothing behind the benchmark barrier). */
import 'server-only'

import { sql as raw } from 'drizzle-orm'

import type { InstrumentKind } from '@/domain/enums'
import type { TenantContext } from '@/lib/auth/session'
import { stepPointOf } from '@/lib/charts/pick'
import type { StepPoint } from '@/lib/charts/types'
import { withSession } from '@/lib/db/withSession'
import type { Unit } from '@/lib/fmt/fmt-v0'
import { instrumentRateUnit } from '@/lib/index/observations'

type ListRateRow = {
  from: string
  to: string | null
  v: string
  basis: string
  at: string
  region: string
  rowUnit: string
  rowCurrency: string
  estimated: boolean
}

/** The kind the chart labels a list-rate step with. */
export function stepKind(basis: 'list' | 'derived', estimated: boolean): StepPoint['kind'] {
  if (estimated) return 'estimate'
  return basis === 'list' ? 'posted' : 'derived'
}

/** Is a list-rate row, in its own unit and currency, the same quantity as a series price in
 *  `unit`? The instrument's rate unit (`PTU-month` → `$/PTU-mo`, lib/index/observations.ts), or —
 *  for a commitment denominated in its own currency (a Global Commit dollar, 20 §2) — the currency
 *  per unit of commitment, which is what a `per_unit` series prices. Anything else is a different
 *  quantity. */
export function sameQuantity(rowUnit: string, rowCurrency: string, unit: Unit): boolean {
  if (instrumentRateUnit(rowUnit, rowCurrency) === unit) return true
  return unit === 'per_unit' && rowUnit === rowCurrency
}

/** Every list-rate step for the instrument in the series' region (or, when that region has
 *  none, the instrument's `global` rows) and data class, in the series' unit and currency,
 *  ascending. A row in another unit is a different quantity and is left out — never converted. */
export async function listRateSteps(ctx: TenantContext, instrument: InstrumentKind, region: string, unit: Unit, currency: string, dataClass = 'D2'): Promise<StepPoint[]> {
  const got = await withSession({ tenantId: ctx.tenantId, userId: ctx.userId, orgType: ctx.orgType, role: ctx.role }, async (tx) =>
    (await tx.execute(
      raw`select to_char(l.effective_from at time zone 'UTC', 'YYYY-MM-DD') as "from",
                 to_char(l.effective_to at time zone 'UTC', 'YYYY-MM-DD') as "to",
                 l.rate::text as v, l.rate_basis::text as basis,
                 to_char(l.observed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as at,
                 l.region, l.unit as "rowUnit", l.currency as "rowCurrency",
                 coalesce(l.source_uri, '') like '[EST]%' as estimated
            from register.instrument_list_rate l
           where l.instrument = ${instrument}::market.instrument_kind
             and l.currency = ${currency}
             and l.rate_basis in ('list', 'derived')
             and l.region in (${region}, 'global')
             and l.data_class = ${dataClass}
           order by l.effective_from`,
    )) as unknown as ListRateRow[],
  )
  const own = got.filter((r) => r.region === region)
  const rowsInRegion = own.length ? own : got.filter((r) => r.region === 'global')
  return rowsInRegion
    .filter((r) => sameQuantity(r.rowUnit, r.rowCurrency, unit))
    .map((r) => stepPointOf({ from: r.from, to: r.to, v: r.v, kind: stepKind(r.basis === 'list' ? 'list' : 'derived', r.estimated), basis: r.basis, at: r.at }))
}
