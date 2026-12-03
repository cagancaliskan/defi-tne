/* WHO A SENTENCE IS FOR (DECISIONS-SPEC D6, D12, J16; decisions/solo.md §4.1). Pure.

   Three kinds of customer read the same pages: a team, a one-person company and a personal
   account. The rules every Wave 2 lane holds (R30):
     1. no officer or role word on a page a personal or one-person account can open;
     2. a "who does this" sentence names people (`listOf`) or, when the viewer can fix it
        themselves, says "you" — an imperative (`…Self` keys);
     3. a personal account never reads "company" or "organisation" (`…Personal` keys).

   `variant(key, { personal, canFix })` picks the most specific wording that exists:
     personal and canFix → keyPersonalSelf · keyPersonal · keySelf · key
     personal            → keyPersonal · key
     canFix              → keySelf · key
     neither             → key
   "Exists" means listed in `AUDIENCE_KEYS` — every variant key, with its namespace, which
   tests/unit/lib/audience.test.ts holds to both locales. A key with no variant resolves to
   itself. The account kind is stored (0048); a one-person company is derived — one active
   member — and never stored. */
import type { AccountKind, OrgType } from '@/domain/enums'

/** The account's kind; every organisation that is not a customer is a `company`. */
export function accountKindOf(t: { orgType?: OrgType | null; accountKind?: AccountKind | null }): AccountKind {
  return t.orgType === 'customer' && t.accountKind === 'personal' ? 'personal' : 'company'
}

/** A customer with exactly one active member — a one-person company or a personal account. */
export function isSolo(t: { orgType?: OrgType | null; activeMembers?: number | null }): boolean {
  return t.orgType === 'customer' && t.activeMembers === 1
}

/* ACCOUNT SIZE, DERIVED (Round 3 Stage 2, 9 Oct 2026; plan Part 2 "Four experiences").

   Four experiences read the product differently — the menu (lib/nav/customer.ts), the Settings
   sections (lib/settings/sections.ts) and Home's rows (lib/queries/work.ts) — and none of them is
   stored or asked at sign-up:

     personal     the account kind is `personal` (0048) — one person, for themselves;
     departments  the company has at least one live department (Stage 3 counts them; 0 until then);
     solo         "Just me": a company with exactly one active member;
     team         every other company.

   A team that shrinks to one is "Just me" again; an owner enters Departments by creating the
   first one. `isSolo` stays for the auth-side rules (who may sign alone); a page asks the
   experience. Callers pass `accountKindOf(…)` — a non-customer is a `company`, and the menu
   and Settings only ask this of a customer seat. */
export const EXPERIENCES = ['personal', 'solo', 'team', 'departments'] as const
export type Experience = (typeof EXPERIENCES)[number]

export type ExperienceFacts = {
  accountKind: AccountKind
  /** Members whose person is not suspended (`AppSession.activeMembers`). */
  activeMembers: number
  /** Live departments (Stage 3 adds the count to `membershipsOf`; 0 until then). */
  departments: number
}

/** Which of the four experiences an account is: personal from its kind, then departments,
 *  then one active member is "Just me", else a team. Pure. */
export function experienceOf(f: ExperienceFacts): Experience {
  if (f.accountKind === 'personal') return 'personal'
  if (f.departments > 0) return 'departments'
  if (f.activeMembers === 1) return 'solo'
  return 'team'
}

/** True for the two one-person experiences (Personal, Just me): no Commitments entry in the
 *  menu, an "Add a commitment" row on Home instead. */
export function isOnePerson(e: Experience): boolean {
  return e === 'personal' || e === 'solo'
}

/** Every variant key there is (namespace included). A lane that adds a variant adds it here
 *  and in both locales in the same change. */
export const AUDIENCE_KEYS: ReadonlySet<string> = new Set([
  // Market header and capacity region (W2-L3)
  'market-common.header.sellTierSelf',
  'market-common.header.sellTierPersonal',
  'market-common.header.sellPayoutPersonal',
  'market-common.capacity.bookClosedSelf',
  'market-common.capacity.bookClosedPersonal',
  // Buy (W2-L5)
  'market-buyer.buy.blocked.kyb_tierSelf',
  'market-buyer.buy.blocked.kyb_tierPersonal',
  'market-buyer.buy.blocked.provider_accountSelf',
  'market-buyer.buy.step.signSelf',
  // Sell's checklist and transfer terms (W2-L4)
  'market-seller.sell.checks.row.seller_tier.metPersonal',
  'market-seller.sell.checks.row.seller_tier.unmetPersonal',
  'market-seller.sell.checks.row.seller_tier.fixPersonal',
  'market-seller.sell.checks.row.payout.metPersonal',
  'market-seller.sell.checks.row.payout.unmetPersonal',
  'market-seller.sell.terms.finalityPersonal',
  'market-seller.sell.terms.confirmPersonal',
  // The buyer-confirmation setting, when the confirmers are exactly the viewer (J40; W2-L8)
  'settings.buyerConfirm.onBodySelf',
  // The company verification page, for the only person who signs (J33; W2-L7)
  'onboarding.kyb.livenessBodySelf',
])

export type AudienceOptions = {
  personal: boolean
  canFix: boolean
  /** The namespace `key` is relative to, when the caller's translator is bound to one
   *  (`variant('header.sellTier', { …, ns: 'market-common' })` answers `header.sellTierSelf`).
   *  Absent: `key` is a full path, and so is the answer. */
  ns?: string
}

/** The most specific wording of `key` for this reader (see the header). */
export function variant(key: string, { personal, canFix, ns }: AudienceOptions, keys: ReadonlySet<string> = AUDIENCE_KEYS): string {
  const candidates = personal && canFix
    ? [`${key}PersonalSelf`, `${key}Personal`, `${key}Self`]
    : personal
      ? [`${key}Personal`]
      : canFix
        ? [`${key}Self`]
        : []
  const prefix = ns ? `${ns}.` : ''
  return candidates.find((k) => keys.has(`${prefix}${k}`)) ?? key
}

/** The signing-as line above every legal act (J16, AM-W2-10): a team names the role, a
 *  one-person company drops it, a personal account signs "for yourself". */
export function signingAsKey(t: { orgType?: OrgType | null; accountKind?: AccountKind | null; activeMembers?: number | null }): 'common.sign.signingAs' | 'common.sign.signingAsSolo' | 'common.sign.signingAsSelf' {
  if (accountKindOf(t) === 'personal') return 'common.sign.signingAsSelf'
  return isSolo(t) ? 'common.sign.signingAsSolo' : 'common.sign.signingAs'
}

/** A sentence that ends in a name ending in a full stop ("…for Bosphorus Yazılım A.Ş.") would
 *  end "A.Ş..": one stop closes it. Only a run of stops at the very end is touched, so a name
 *  in the middle of a sentence (Turkish puts it first) keeps its own. */
export function endWithOneStop(sentence: string): string {
  return sentence.replace(/\.{2,}$/, '.')
}
