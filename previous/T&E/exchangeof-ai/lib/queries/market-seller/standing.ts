/* THE SELLER'S STANDING — may this organisation sell at all? (W2 C0; BUILD-SPEC R5.)

   Four facts, read in the seller's own tenant session (RLS decides), the ones the database's
   listing guards refuse on (0007 `market.guard_listing` g_kyb / g_attested; 0604):
     · tier            — `core.tenant.kyb_tier` (T2 to list, 20 §7);
     · finalitySigned  — the finality acknowledgement (`core.acknowledgement`, 20 §7) — the
                         same predicate as `finalityAcknowledged` and the wizard's own;
     · payoutTrusted   — an active trusted payout account (`compliance.trusted_payout_account`,
                         08 §6);
     · suspended       — `market.seller_is_suspended`, the predicate `g_listed` runs (SEC-001,
                         0604; a definer since 0605, callable by app_tenant).
   `sellerRefusal(standing)` (lib/actions/market-seller/rules.ts) turns them into the one
   refusal the Market header, Sell screen 1 and Home all show. */
import type { KybTier } from '@/domain/enums'
import type { SellerStanding } from '@/lib/actions/market-seller/rules'
import type { TenantContext } from '@/lib/auth/session'
import { asSeller, raw, rows } from './sql'

export async function sellerStanding(ctx: TenantContext): Promise<SellerStanding> {
  const found = await asSeller(ctx, (tx) =>
    rows<{ tier: KybTier; finality: boolean; payout: boolean; suspended: boolean }>(
      tx,
      raw`select t.kyb_tier::text as tier,
                 exists (select 1 from core.acknowledgement a
                          where a.tenant_id = core.current_tenant() and a.kind = 'finality') as finality,
                 exists (select 1 from compliance.trusted_payout_account p
                          where p.tenant_id = core.current_tenant() and p.active) as payout,
                 market.seller_is_suspended(t.id) as suspended
            from core.tenant t
           where t.id = core.current_tenant()`,
    ),
  )
  const r = found[0]
  // No row is no organisation to sell for: the most refused standing, never an invented pass.
  if (!r) return { tier: 'T0', finalitySigned: false, payoutTrusted: false, suspended: true }
  return { tier: r.tier, finalitySigned: r.finality === true, payoutTrusted: r.payout === true, suspended: r.suspended === true }
}
