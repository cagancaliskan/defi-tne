/* P2's onboarding action register — the permission each step asserts and the
   `audit_event.action` it writes. Read the header of lib/actions/auth/registry.ts. */
import type { Permission } from '@/lib/auth/roles'
import type { ActionSpec } from '@/lib/actions/auth/registry'

export type { ActionSpec }

export const ONBOARDING_ACTIONS: readonly ActionSpec[] = [
  { name: 'onboarding/profile.saveProfileAction', permission: 'settings.org.write', auditAction: 'onboarding.profile.save' },

  { name: 'onboarding/kyb.submitKybTierAction', permission: 'settings.org.write', auditAction: 'onboarding.kyb.submit' },
  { name: 'onboarding/kyb.addUboAction', permission: 'settings.org.write', auditAction: 'onboarding.kyb.ubo.add' },
  { name: 'onboarding/kyb.runLivenessAction', permission: 'settings.org.write', auditAction: 'onboarding.kyb.liveness' },
  /* Round 4 · Part 3 (the SEAMS lane, item 3): "Send the link to my phone" — the video check's door, mailed. */
  { name: 'onboarding/kyb.sendLivenessLinkAction', permission: 'settings.org.write', auditAction: 'onboarding.kyb.liveness_link' },

  { name: 'onboarding/providers.addProviderAccountAction', permission: 'register.source.connect', auditAction: 'onboarding.provider_account.add' },
  { name: 'onboarding/providers.removeProviderAccountAction', permission: 'register.source.revoke', auditAction: 'onboarding.provider_account.remove' },

  { name: 'onboarding/payout.addPayoutAccountAction', permission: 'settings.payout.write', auditAction: 'onboarding.payout.add' },

  { name: 'onboarding/acknowledgements.signAcknowledgementAction', permission: 'acknowledgement.sign', auditAction: 'onboarding.acknowledgement.sign' },

  /* W2-L7 (DECISIONS-SPEC D10, J29): a personal account's details, and its own-account statement. */
  { name: 'onboarding/profile.savePersonalProfileAction', permission: 'settings.org.write', auditAction: 'onboarding.profile.save' },
  { name: 'onboarding/kyb.declareOwnAccountAction', permission: 'settings.org.write', auditAction: 'onboarding.kyb.own_account' },
] satisfies readonly { name: string; permission: Permission | null; auditAction: string }[]
