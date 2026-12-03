/* A payout account in a PERSON's own name (DECISIONS-SPEC D10; decisions/solo.md §3.6).

   A company's payout account is compared with its legal name by the entity fold
   (components/auth/name-fold.ts), which drops legal-form words ("Ltd", "A.Ş."). A person's is
   compared with their identity-verified legal name by the PERSON fold — the SEC-029 canonical
   form (domain/identity/ubo-name.ts: NFKC, the Turkish I folded, marks and case gone, spaces
   collapsed) — so "Deniz Kaya", "DENİZ KAYA" and "Deniz  Kaya" are one holder, and nothing is
   dropped from a person's name.

   A JOINT ACCOUNT IS NOT AN ACCOUNT IN THE PERSON'S OWN NAME. A holder that names two people —
   "Deniz Kaya & Ali Kaya", "Deniz Kaya ve Ali Kaya", "Deniz Kaya and Ali Kaya", "Kaya, Deniz;
   Kaya, Ali" — is refused `holder_name_mismatch` whatever else it says: money paid there is
   also someone else's. Pure. */
import { uboNameCanonical } from './ubo-name'

const JOINT = /(\s&\s|&|\s\+\s|\sve\s|\sand\s|,|;|\/)/i

/** True when the holder string names more than one person. */
export function isJointHolder(holder: string): boolean {
  return JOINT.test(` ${holder.trim()} `)
}

/** True when `holder` is the person `legalName`, and only them. */
export function personHolderMatches(holder: string, legalName: string): boolean {
  if (isJointHolder(holder)) return false
  const a = uboNameCanonical(holder)
  return a.length > 0 && a === uboNameCanonical(legalName)
}
