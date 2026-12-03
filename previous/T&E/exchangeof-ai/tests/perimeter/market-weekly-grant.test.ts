/* The market's weekly series reach a customer only through the owner-run views (0042, 0043).

   `market.mv_weekly_dashboard` carries face value and currency per week and provider, and
   `market.mv_weekly_value` (0043) carries the unwithheld face value and the k diagnostics
   (distinct sellers, the largest seller's share). Both are staff-only: app_tenant holds no
   grant on either (tests/db/tenant-read-perimeter.test.ts, STAFF_ONLY).
   `market.v_weekly_activity` is the counts-only window over the first; `market.v_weekly_value`
   is the k-anonymous window over the second (a value only where ≥ 5 sellers and none above
   30 %). A customer query module naming a matview would either fail at runtime (42501 under a
   tenant session) or — worse — work under a staff-shaped session (`asMarketReader`) and carry
   an unwithheld value to a customer page. So no matview name (`mv_…`) appears anywhere in the
   customer market query modules — `lib/queries/market` and every `lib/queries/market-*` —
   not even in a comment: the tenant path goes through the views, and each stamp is looked up
   by the view's own name (ops.matview_refresh, 0042/0043). */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { read, repoFiles, ROOT } from '../helpers/perimeter'

/** `lib/queries/market` and every `lib/queries/market-*` directory, present and future. */
const MARKET_QUERY_DIRS = readdirSync(join(ROOT, 'lib', 'queries'))
  .filter((d) => d === 'market' || d.startsWith('market-'))
  .map((d) => `lib/queries/${d}`)

describe('the weekly market series reach customers only through the owner-run views', () => {
  const files = repoFiles(MARKET_QUERY_DIRS)

  it('scans the customer market query modules (the grep is not vacuous)', () => {
    expect(MARKET_QUERY_DIRS).toEqual(expect.arrayContaining(['lib/queries/market', 'lib/queries/market-buyer', 'lib/queries/market-seller']))
    expect(files.length).toBeGreaterThan(5)
    expect(files).toEqual(expect.arrayContaining(['lib/queries/market-buyer/instruments.ts', 'lib/queries/market/activity.ts']))
  })

  it('never names a matview under lib/queries/market or lib/queries/market-*', () => {
    const hits = files.filter((f) => /\bmv_\w+/.test(read(f))).map((f) => `${f}: ${read(f).match(/\bmv_\w+/)?.[0]}`)
    expect(hits).toEqual([])
  })

  it('reads the counts-only view and its refresh stamp in the workspace query module', () => {
    const src = read('lib/queries/market-buyer/instruments.ts')
    expect(src).toMatch(/from market\.v_weekly_activity/)
    expect(src).toMatch(/from ops\.matview_refresh/)
  })

  it('reads the k-anonymous value view and its refresh stamp in the activity query module, under a tenant session', () => {
    const src = read('lib/queries/market/activity.ts')
    expect(src).toMatch(/from market\.v_weekly_value/)
    expect(src).toMatch(/from ops\.matview_refresh/)
    expect(src).toMatch(/'market\.v_weekly_value'/)
    expect(src).toMatch(/asBuyerTenant\(/)
    expect(src).not.toMatch(/asMarketReader|withStaff|asJob/)
  })
})
