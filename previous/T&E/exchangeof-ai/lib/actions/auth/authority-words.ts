/* The authority's name in each mail recipient's own words (W2-L1, F1; `authority.*` mails).

   A security notice goes to every owner in their own locale (lib/notify/security.ts), but the
   action that gives the grant runs in one request, in one locale. So the words are built here for
   both, from the same keys the members page prints — `settings.members.authority.{sign,buy}.name`
   ("Can sign for the company" / "Şirket adına imza atabilir"), and `authority.bothName` when both
   are given at once. Not a "use server" module: it exports a plain function. No number, no code:
   `sign` / `buy` never reach the mail as the bare slug. */
import type { AuthorityGrant } from '@/lib/auth/roles'
import enSettings from '@/messages/en/settings.json'
import trSettings from '@/messages/tr/settings.json'

type AuthorityNames = Partial<Record<AuthorityGrant, { name?: string }>> & { bothName?: string }

function namesOf(catalogue: unknown): AuthorityNames {
  const members = (catalogue as { members?: { authority?: AuthorityNames } }).members
  return members?.authority ?? {}
}

const NAMES = { en: namesOf(enSettings), tr: namesOf(trSettings) } as const

/** `{ en: { authority }, tr: { authority } }` for `notifySecurity({ localized })`. A grant with no
 *  catalogue entry falls back to its slug rather than to nothing. */
export function authorityWords(grants: readonly AuthorityGrant[]): { en: { authority: string }; tr: { authority: string } } {
  const both = grants.includes('sign') && grants.includes('buy')
  const words = (locale: 'en' | 'tr'): string => {
    const n = NAMES[locale]
    if (both) return n.bothName ?? `${n.sign?.name ?? 'sign'} · ${n.buy?.name ?? 'buy'}`
    const g = grants[0] ?? 'sign'
    return n[g]?.name ?? g
  }
  return { en: { authority: words('en') }, tr: { authority: words('tr') } }
}
