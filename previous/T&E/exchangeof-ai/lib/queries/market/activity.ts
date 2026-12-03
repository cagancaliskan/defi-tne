/* The Market workspace's weekly VALUE read (plan v4.2 §9.3; migration 0043).

   weeklyValue(ctx, provider, n) opens a TENANT session (`asBuyerTenant`): app_tenant holds
   SELECT on market.v_weekly_value and ops.matview_refresh and on nothing behind them, so the
   grant IS the enforcement — the same footing as weeklyActivity in
   lib/queries/market-buyer/instruments.ts. The k-rule (≥ 5 distinct sellers, no seller above
   30 % of the week's value — the house k, 0020) is applied by the view, not here: this module
   cannot see a withheld value even by mistake, because the view never hands one over. Nothing
   in this file names the staff-only relation behind the view
   (tests/perimeter/market-weekly-grant.test.ts).

   Every figure leaves as a decimal string (money, rule 3) — never a JavaScript number for
   money, never a translated string. A withheld week is `faceValue: null, withheld: true`: the
   value is not ours to show (rule 2).

   NO COUNT HERE (SECURITY-R2 SEC2-042, 0051). The view judged its per-currency count by the
   largest seller's share of the VALUE, while the week's total in market.v_weekly_activity is
   judged by the share of the SLICES — so a week whose total was withheld could still be read
   off the currency rows. The view has no count column now, and this read selects none: the one
   weekly count is `weeklyActivity`'s (lib/queries/market-buyer/instruments.ts).

   TWO DOORS, ONE READ (23 Sep 2026, v4.3). `weeklyValueIn(tx, …)` is the read itself, for a
   caller that already holds a TENANT transaction: the workspace reads it inside the tenant
   wrapper `workspaceData` already opens (asSeller — the same `withSession`, `app_tenant`), so
   the page's wrapper budget stays at two (tests/unit/queries/market/workspace.test.ts).
   `weeklyValue(ctx, …)` opens its own tenant session around it, for everyone else. Either way
   the k-rule is the view's, so no session can read past it. The shaping — gap-fill, the
   latest complete week, the per-currency cells — is lib/queries/market/activity-weeks.ts. */
import type { ProviderKind } from '@/domain/enums'
import type { TenantContext } from '@/lib/auth/session'
import type { Currency } from '@/lib/fmt/fmt-v0'
import { log } from '@/lib/log'
import { asBuyerTenant, raw, rows, toIso, type Tx } from '@/lib/queries/market-buyer/sql'

export type WeeklyValuePoint = {
  /** Monday of the (ISO) week, `YYYY-MM-DD`. */
  weekStart: string
  /** The currency the face value is denominated in (the listings' committed-rate currency). */
  currency: 'USD' | 'TRY'
  /** Σ units × committed rate, a decimal string — or null when the week is withheld. */
  faceValue: string | null
  /** True when the week fails the k-rule; `faceValue` is then null. */
  withheld: boolean
}

export type WeeklyValue = {
  provider: ProviderKind
  points: WeeklyValuePoint[]
  /** When ops.refresh_all() last materialised the view, or null on a database that has not
   *  been refreshed since 0043 — rendered as "not yet refreshed", never a fabricated date. */
  refreshedAt: string | null
}

/** The stamp row the refresh writes for the view this module reads (0043). */
const VALUE_STAMP = 'market.v_weekly_value'

const CURRENCIES: readonly Currency[] = ['USD', 'TRY']
const isCurrency = (c: string): c is Currency => (CURRENCIES as readonly string[]).includes(c)

/** The (k-anonymous) face value per week and currency for one provider over
 *  the last `weeks` weeks — the current (ISO, Monday-start) week at the business clock and the
 *  `weeks − 1` before it, the window weeklyActivity uses. Only the rows the view holds are
 *  returned, ordered by week then currency: nothing is zero-filled (gap-filling is the
 *  caller's), so an empty range is an empty array. A week with slices in two currencies is
 *  two points, each judged by the k-rule on its own. Opens its own tenant session. */
export async function weeklyValue(ctx: TenantContext, provider: ProviderKind, weeks: number): Promise<WeeklyValue> {
  return asBuyerTenant(ctx, (tx) => weeklyValueIn(tx, provider, weeks))
}

/** The same read inside a TENANT transaction the caller already holds (workspaceData's
 *  asSeller). Never called under a staff-shaped session: the view would still apply the
 *  k-rule, but a tenant read belongs in a tenant session. */
export async function weeklyValueIn(tx: Tx, provider: ProviderKind, weeks: number): Promise<WeeklyValue> {
  const n = Number.isInteger(weeks) ? Math.min(Math.max(weeks, 1), 520) : 12
  const found = await rows<{ week_start: string; currency: string; face_value: string | null; withheld: boolean }>(
    tx,
    raw`select to_char(week_start, 'YYYY-MM-DD') as week_start, currency,
               face_value::text as face_value, withheld
          from market.v_weekly_value
         where provider = ${provider}::register.provider_kind
           and week_start >= ops.today() - (extract(isodow from ops.today())::int - 1) - (${n}::int - 1) * 7
           and week_start <= ops.today()
         order by week_start, currency`,
  )
  const stamp = await rows<{ refreshed_at: Date | string }>(
    tx,
    raw`select refreshed_at from ops.matview_refresh where relation = ${VALUE_STAMP}`,
  )
  const points: WeeklyValuePoint[] = []
  for (const p of found) {
    // A committed-rate currency outside the two books cannot be labelled truthfully in this
    // shape; say so in the log rather than relabel the money.
    if (!isCurrency(p.currency)) {
      log.warn('market.activity.weekly_value.unknown_currency', { provider, weekStart: p.week_start, currency: p.currency })
      continue
    }
    points.push({
      weekStart: p.week_start,
      currency: p.currency,
      faceValue: p.withheld ? null : p.face_value,
      withheld: p.withheld,
    })
  }
  return { provider, points, refreshedAt: toIso(stamp[0]?.refreshed_at ?? null) }
}
