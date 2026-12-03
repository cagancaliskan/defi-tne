/* The KYB ladder as an order, and "a verified customer" (founder answer 1, 25 Sep 2026;
   decisions/charts-audience.md §1).

   T1 is "identity checked" (messages/{en,tr}/admin.json, the tier gloss): the bar Buy clears
   (lib/queries/market-buyer/eligibility.ts) and desk matching clears
   (lib/queries/desk/matching.ts, `kyb_tier >= 'T1'`). T2 ("ownership and control checked") is the
   seller's bar. Reading a published price needs a known identity, not proven ownership — so the
   chart's bar is T1 too.

   A VERIFIED CUSTOMER is an organisation of type `customer` at T1 or higher. Any seat of it
   qualifies: reading needs no officer and no grant. A personal account is a customer
   organisation like any other (decisions D6, `core.tenant.account_kind`), whose identity check is
   a `kyb_check` that grants T1 (D10, J29) — so it qualifies the same way, with nothing
   chart-specific. The database states the same rule in `index.history_verified_customer()`
   (0707); the two are pinned together by tests/unit/domain/identity/kyb.test.ts and
   tests/db/index-series-history.test.ts.

   What this does NOT read, on purpose: sanctions state, the conduct ladder, a pending re-KYB or
   a pending expiry (a chart that vanished on an undisposed hit would tip its subject off, the
   SEC-008 reasoning). When every service must stop, compliance suspends the organisation, and
   the seat disappears with every page it could open.

   Pure: no I/O. The two older private copies of the order (`KYB_ORDER` in
   lib/queries/market-buyer/eligibility.ts and domain/lifecycle/guards.ts) belong to other owners
   and are left alone. */
import { KYB_TIER, type KybTier, type OrgType } from '@/domain/enums'

/** The ladder, lowest first — `domain/enums.ts`'s order, which is the database enum's. */
export const KYB_TIERS: readonly KybTier[] = KYB_TIER

/** "Identity checked": the Buy bar and the chart bar. */
export const VERIFIED_TIER: KybTier = 'T1'

/** True when `tier` is `min` or higher on the ladder. */
export function kybAtLeast(tier: KybTier, min: KybTier): boolean {
  return KYB_TIERS.indexOf(tier) >= KYB_TIERS.indexOf(min)
}

/** A customer organisation at T1 or higher. Providers (T0 by constraint), staff, the index and
 *  the regulator are never verified customers, whatever tier a row might carry. */
export function isVerifiedCustomer(s: { orgType: OrgType | null; kybTier: KybTier }): boolean {
  return s.orgType === 'customer' && kybAtLeast(s.kybTier, VERIFIED_TIER)
}
