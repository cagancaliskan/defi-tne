/* The Provider action register (COMMON.md §9). The consent/execution Server Actions the
   provider portal's pages actually submit against are P5-E's own
   (`transfers/consent.recordProviderResponseAction`, `transfers/execution.
   recordExecutionAction`, `transfers/execution.reportExecutionFailureAction`,
   `transfers/consent.retryFundingAction` — already registered in `lib/actions/transfers/
   registry.ts`); this package never re-implements them, so only the carve-out actions this
   package owns are listed here. */
import type { Permission } from '@/lib/auth/roles'

export type ActionSpec = {
  name: string
  permission: Permission
  alsoPermits?: readonly Permission[]
  auditAction: string
}

export const PROVIDER_ACTIONS: readonly ActionSpec[] = [
  { name: 'provider/carve-outs.proposeCarveOutAction', permission: 'provider.carve_out.write', auditAction: 'provider.carve_out.propose' },
  { name: 'provider/carve-outs.signCarveOutAction', permission: 'provider.carve_out.write', auditAction: 'provider.carve_out.sign' },
]
