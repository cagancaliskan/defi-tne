/* THE ONE DOOR FOR AN E-SIGNATURE CLICK IN THE TRANSFERS PACKAGE (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3",
   "First-party e-signature" and deviation 7; ADR-0017 §3 decision 8).

   Three acts in lib/actions/transfers/** are a person signing an envelope as themselves: the buyer's order on a posted
   lift (core/match.ts `signBuyerOrder`), the buyer's confirmation of a Mode 1 match (core/buyer-confirmation.ts), and a
   party's click on the settled price (core/evidence.ts `signSettledPrice`). They all go through `signEnvelope` here and
   nowhere else, so the switch from the mock's click to the first-party signature was ONE body (lane L5, batch 4):

     `esign.sign(envelopeId, act)` with `act = signingActOf(actor, role)` (lib/auth/signing-act.ts: the signer's
     identity and organisation, the network, the user agent of the request, the session's sha256, the step-up time and
     the consent words — what core.esign_sign records, migration 0053). The Actor carries what the act needs from the
     session that built it (`sessionId`, `ip`, `stepUpAt`, `impersonatedBy`; actorFromSession). The adapter refuses a
     person the envelope does not name in that role, a declined envelope, and (core.esign_sign) a session whose person
     is not the signer.

   The signature of `signEnvelope` is the contract: (envelopeId, actor, role, opts?) → the envelope's state after the
   click. THE FOURTH ARGUMENT (Round 4 · Part 3 · Stage A, the SEAMS lane, item 1): `{ documentSha256?, consent? }` —
   the sha256 of the document the screen showed (core.esign_sign refuses a mismatch with the envelope's) and the words
   it showed (`ConsentWords`, lib/auth/signing-act.ts), so each act records what its own screen said: the buyer's order
   the Buy sheet's sentence beside its one button (core/match.ts), the buyer's confirmation the whole act it ticked
   (core/buyer-confirmation.ts, whose consent sha256 IS the confirmation text's sha256), and the settled price — a
   screen with no tick — the document's sha256 under the default `ESIGN_CONSENT` (core/evidence.ts). Absent, the act
   is the one before: the envelope's own sha and the default words. */
import { adapters } from '@/adapters'
import { consentWordsOf, signingActOf, type ConsentLocale, type ConsentWords } from '@/lib/auth/signing-act'
import type { ConfirmationText } from '@/lib/transfers/confirmation-text'
import enMarketBuyer from '@/messages/en/market-buyer.json'
import trMarketBuyer from '@/messages/tr/market-buyer.json'
import type { Actor } from '../actor'
import { TransferRefusal } from '../state'

/** The Buy sheet's sentence beside its one button (app/[locale]/(customer)/market/_sheets/buy.tsx `lead`): what the
 *  press agrees to. The sheet's ticks (the pledge, the agreement) are their own signed acts (lib/actions/market-buyer/
 *  steps.ts), never the order's words. */
export const BUY_ORDER_CONSENT_KEY = 'market-buyer.buy.confirm.consequence'

/** The buyer's order's consent words, in the language the sheet was read in. */
export function buyOrderConsent(locale: ConsentLocale): ConsentWords {
  return consentWordsOf({ namespace: 'market-buyer', en: enMarketBuyer, tr: trMarketBuyer }, BUY_ORDER_CONSENT_KEY, locale)
}

/** The buyer's confirmation's consent words: the WHOLE act the reader ticked (lib/transfers/confirmation-text.ts), its
 *  lines NFC-normalised and joined by a newline — so the consent sha256 the signature records is the confirmation
 *  text's own sha256 (`words.sha256`), and the two records can never disagree. The key names the version and language:
 *  `transfers.buyerConfirm.act.v1@tr`. */
export function buyerConfirmationConsent(words: Pick<ConfirmationText, 'version' | 'locale' | 'lines'>): ConsentWords {
  return { key: `transfers.buyerConfirm.act.${words.version}@${words.locale}`, text: words.lines.map((l) => l.normalize('NFC')).join('\n') }
}

export type SigningRole = 'signer' | 'countersigner'
export type EnvelopeState = 'sent' | 'signed' | 'countersigned'

/** What the screen showed the person who signs: the document's sha256 and the consent words (both optional). */
export interface SignEnvelopeOptions {
  documentSha256?: string
  consent?: ConsentWords
}

/** A person signs an envelope as themselves, in the role they are named in. A job (no person) never signs. */
export async function signEnvelope(envelopeId: string, actor: Actor, role: SigningRole, opts: SignEnvelopeOptions = {}): Promise<{ state: EnvelopeState }> {
  if (!actor.userId) throw new TransferRefusal('not_a_signer', 'a signature is a person’s own act')
  const act = await signingActOf(
    {
      userId: actor.userId,
      organizationId: actor.tenantId,
      ip: actor.ip ?? null,
      sessionId: actor.sessionId ?? null,
      stepUpAt: actor.stepUpAt ?? null,
      impersonatedBy: actor.impersonatedBy ?? null,
    },
    role,
    {
      ...(opts.documentSha256 !== undefined ? { documentSha256: opts.documentSha256 } : {}),
      ...(opts.consent !== undefined ? { consent: opts.consent } : {}),
    },
  )
  const a = await adapters()
  const res = await a.esign.sign(envelopeId, act)
  return { state: res.state }
}
