/* GOV4's small vocabulary, shared by the session read (lib/auth/session.ts), the sign action
   (lib/actions/auth/trading-prohibition.ts) and Account › Security (SEC-L8). Kept out of the
   `'use server'` file, which may export only actions. */
import type { OrgType } from '@/domain/enums'
import { EXCLUSIVE_ORG_TYPES, TRADING_PROHIBITION_MAX_AGE_DAYS } from '@/lib/auth/roles'

/** The organisation types whose seats sign the prohibition (te_staff, benchmark_admin). */
export const prohibitionOrgTypes: ReadonlySet<OrgType | string> = new Set<string>(EXCLUSIVE_ORG_TYPES)

/** True when a record `ageDays` old (the later of signed and reaffirmed, in business days from
 *  `ops.now()`) still covers the seat: 365 days is fresh, 366 is stale. */
export function prohibitionFresh(ageDays: number | null): boolean {
  return ageDays !== null && ageDays <= TRADING_PROHIBITION_MAX_AGE_DAYS
}
