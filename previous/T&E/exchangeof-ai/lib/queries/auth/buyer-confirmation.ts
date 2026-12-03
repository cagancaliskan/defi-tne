/* The buyer-confirmation SETTING, as /settings/members shows it (DECISIONS-SPEC D4, J15, J40;
   decisions/buyer-confirm.md §4.7, §7.1): "Confirm price and units before the provider is asked",
   off by default, changed by an owner or an admin after a step-up, every change kept.

     required     the latest setting is on
     setByName    who changed it last, and `setAt` when — null before any change
     confirmers   the names of the people who can buy for the organisation now
                  (`authorityHoldersOf(tenantId).buy`, names only)
     nobody       on, and nobody can buy for the organisation now (the desk cannot arrange a
                  transfer for it until someone can)
     self         the confirmers are exactly the viewer (J40: "…until you confirm")

   WHO SEES IT (J15; plan rule 4). Null — nothing drawn — unless the viewer may change it
   (`settings.org.write`: an owner or an admin of a customer organisation) and the company BUYS:
   somebody can buy for it now, or the option is on (so it can always be turned off again). The
   page itself keeps it from a personal account while its texts are pending.

   The option's own row is read in the tenant's session (0606 `tenant_rw`: its own rows); the
   name of whoever changed it through `register.member_name` (a member of the caller's own
   organisation, else null); the holders through the bootstrap read the Market uses. */
import type { TenantContext } from '@/lib/auth/session'
import { permits } from '@/lib/auth/roles'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { asTenant, raw, rows, toIso } from '@/lib/queries/auth/sql'

export type BuyerConfirmationSettingView = {
  required: boolean
  setByName: string | null
  setAt: string | null
  confirmers: string[]
  nobody: boolean
  /** The confirmers are exactly the viewer (J40 `onBodySelf`). Optional: C0 froze the view
   *  without it, and absent reads as "not only the viewer". */
  self?: boolean
}

export async function buyerConfirmationSetting(ctx: TenantContext): Promise<BuyerConfirmationSettingView | null> {
  if (ctx.orgType !== 'customer' || !permits(ctx, 'settings.org.write')) return null
  const [latest, holders] = await Promise.all([
    asTenant({ tenantId: ctx.tenantId, userId: ctx.userId, orgType: ctx.orgType, role: ctx.role }, (tx) =>
      rows<{ required: boolean; set_at: string | Date; set_by_name: string | null }>(
        tx,
        raw`select p.required, p.set_at, register.member_name(p.set_by) as set_by_name
              from market.buyer_confirmation_policy p
             where p.tenant_id = ${ctx.tenantId}::uuid
             order by p.seq desc limit 1`,
      ),
    ),
    authorityHoldersOf(ctx.tenantId),
  ])
  const row = latest[0] ?? null
  const required = row?.required === true
  const buyers = holders.buy
  if (!required && buyers.length === 0) return null
  return {
    required,
    setByName: row?.set_by_name ?? null,
    setAt: row ? toIso(row.set_at) : null,
    confirmers: buyers.map((h) => h.name),
    nobody: required && buyers.length === 0,
    self: buyers.length === 1 && buyers[0].userId === ctx.userId,
  }
}
