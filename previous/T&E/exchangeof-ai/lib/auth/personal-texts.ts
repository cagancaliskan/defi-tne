/* PERSONAL ACCOUNTS' BINDING TEXTS ARE PROVISIONAL (DECISIONS-SPEC D11, J29; R27, R32; Round 4 ·
   Part 2, founder Q1, 11 Oct 2026: "YES, provisional on mocks").

   A personal account signs PERSONAL versions of the binding texts — finality, the own-use
   pledge, confidentiality, telemetry, marketing, the source declaration, the transfer-terms
   confirmation — new keys, never the company texts moved (R27). They are drafted now (W0 · C0b,
   12 Oct 2026; `PERSONAL_TEXT_KEYS` below) and wait for counsel (Q-C2; debt-register row 10).
   Until counsel approves them:
     · on the MOCK adapter bundle (every integration mocked, not a production build) they are
       signable, so the demo's personal account can buy and sell end to end;
     · a production build refuses `personal_texts_pending`: a personal account tracks its spend
       and sees the charts at T1, it cannot sign any of them, so it cannot buy or sell, and the
       Market says so in one sentence.

   A STATUS, NOT A FLAG. The TR denylist's pattern (scripts/copy-gate/deny.ts
   `TR_DENYLIST_STATUS`): one constant, flipped in review when counsel's approval arrives —
   never a runtime switch an operator could turn, and no demo switch (D3). `provisional` reads
   the build, not a setting: the same fourteen adapter switches the adapter factory reads
   (adapters/select.ts — `ADAPTER_<NAME>=mock`, or the dev alias `MOCK_<X>=1`, each said out
   loud, never the dev default of an unset switch) and the tier (lib/env/app-env.ts `isLive`),
   which refuses a mock bundle in production. Every function below takes the status (and the
   environment) as trailing parameters, defaulting to the constant and `process.env`, so a test
   injects every state (tests/unit/lib/personal-texts.test.ts).

   WHAT IT DOES NOT GATE (J29, J32). The own-account statement is a declaration of fact, like
   the sign-up's business-use tick: it is collected now, at T1. The three video-check consents
   are collected now too. Neither passes through here.

   WHO CALLS IT (R32): first thing in `signAcknowledgementAction` and `acceptNdaAction` (W2-L7),
   `sellAction` (the Sell tick) and `buyAction` (the pledge and the agreement), the T2 request.
   Each area throws its own refusal, so the caller hands in how: `requirePersonalTextsSignable(
   tenant, (code) => { throw new MarketRefused(code) })`. Without it the refusal is a
   `PersonalTextsPending`. The pages ask `personalTextsSignable` and render the text a personal
   account signs through `bindingTextKey` — never a company text under a personal version. */
import { everyAdapterExplicitlyMock } from '@/adapters/select'
import type { AccountKind } from '@/domain/enums'
import { isLive } from '@/lib/env/app-env'

export type PersonalTextsStatus = 'pending' | 'provisional' | 'approved'

/** `provisional` (Q1, 11 Oct 2026): signable on the mock bundle only. Flip to `approved` — in
 *  review, with counsel's approval named in the commit (row 10) — and the personal texts become
 *  signable everywhere at once. */
export const PERSONAL_TEXTS_STATUS: PersonalTextsStatus = 'provisional'

/** The refusal code every caller answers with. */
export const PERSONAL_TEXTS_PENDING = 'personal_texts_pending' as const

/** Thrown by `requirePersonalTextsSignable` when the caller hands in no refusal of its own. */
export class PersonalTextsPending extends Error {
  readonly code = PERSONAL_TEXTS_PENDING
  constructor() {
    super(PERSONAL_TEXTS_PENDING)
    this.name = 'PersonalTextsPending'
  }
}

type Env = Readonly<Record<string, string | undefined>>

/** The mock adapter bundle is the one in force: not the live tier (lib/env/app-env.ts `isLive`,
 *  the question the adapter factory asks before it refuses a mock), and every adapter EXPLICITLY
 *  the mock — `ADAPTER_<NAME>=mock`, or the dev alias `MOCK_<X>=1` (adapters/select.ts). A switch
 *  that is the mock only because dev leaves it unset does not count, nor does any switch that
 *  names a real implementation, nor a production build. */
export function mockBundleInForce(env: Env = process.env): boolean {
  if (isLive(env)) return false
  return everyAdapterExplicitlyMock(env)
}

/** True when the personal texts may be signed in this build. */
export function personalTextsInForce(status: PersonalTextsStatus = PERSONAL_TEXTS_STATUS, env: Env = process.env): boolean {
  return status === 'approved' || (status === 'provisional' && mockBundleInForce(env))
}

/** True when this account may sign a binding text now: a company always; a personal account
 *  once its texts are in force (approved, or provisional on the mock bundle). */
export function personalTextsSignable(
  t: { accountKind: AccountKind },
  status: PersonalTextsStatus = PERSONAL_TEXTS_STATUS,
  env: Env = process.env,
): boolean {
  return t.accountKind !== 'personal' || personalTextsInForce(status, env)
}

/** Refuses `personal_texts_pending` for a personal account while its texts are not in force. */
export function requirePersonalTextsSignable(
  ctx: { accountKind: AccountKind },
  refuse: (code: typeof PERSONAL_TEXTS_PENDING) => never = () => {
    throw new PersonalTextsPending()
  },
  status: PersonalTextsStatus = PERSONAL_TEXTS_STATUS,
  env: Env = process.env,
): void {
  if (!personalTextsSignable(ctx, status, env)) refuse(PERSONAL_TEXTS_PENDING)
}

/* THE TEXTS A PERSONAL ACCOUNT SIGNS (R27: new keys beside the company texts, never the company
   texts moved). Company key → personal key, both full paths (`<namespace>.<path>`). The six
   drafted by W0 · C0b are PROVISIONAL_LEGAL_KEYS (tests/unit/messages/legal-keys.ts) and exist in
   both locales (tests/unit/lib/personal-texts.test.ts); the transfer-terms pair is Wave 2's. */
export const PERSONAL_TEXT_KEYS = {
  'onboarding.acknowledgements.kinds.finality.body': 'onboarding.acknowledgements.kinds.finality.bodyPersonal',
  'onboarding.acknowledgements.kinds.telemetry_licence.body': 'onboarding.acknowledgements.kinds.telemetry_licence.bodyPersonal',
  'onboarding.acknowledgements.kinds.marketing_constraints.body': 'onboarding.acknowledgements.kinds.marketing_constraints.bodyPersonal',
  'onboarding.acknowledgements.kinds.mirror_intermediation_ban.body': 'onboarding.acknowledgements.kinds.mirror_intermediation_ban.bodyPersonal',
  'market-buyer.nda.body': 'market-buyer.nda.bodyPersonal',
  'market-seller.sell.act.confirm': 'market-seller.sell.act.confirmPersonal',
  'market-seller.sell.terms.confirm': 'market-seller.sell.terms.confirmPersonal',
  'market-seller.sell.terms.finality': 'market-seller.sell.terms.finalityPersonal',
} as const satisfies Record<string, string>

export type BindingTextKey = keyof typeof PERSONAL_TEXT_KEYS

/** True when `key` is a company text with a personal version — for a key built at run time
 *  (`onboarding.acknowledgements.kinds.${kind}.body`): a kind without one (a notice, the
 *  contributor code) keeps its company text under `bindingTextKey`'s contract, since no personal
 *  version of it is ever signed. */
export function isBindingTextKey(key: string): key is BindingTextKey {
  return Object.prototype.hasOwnProperty.call(PERSONAL_TEXT_KEYS, key)
}

/** The key of the text this account signs: the personal version for a personal account, the
 *  company text otherwise. Full paths; a page bound to a namespace strips its own prefix. */
export function bindingTextKey<K extends BindingTextKey>(key: K, t: { accountKind: AccountKind }): K | (typeof PERSONAL_TEXT_KEYS)[K] {
  return t.accountKind === 'personal' ? PERSONAL_TEXT_KEYS[key] : key
}
