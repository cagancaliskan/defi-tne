/* THE ADDRESSES A PROVIDER'S PEOPLE WRITE FROM (SECURITY-R2 SEC2-003; lens TCD-1).

   A consent letter goes to the address on the register (lib/actions/transfers/core/consent.ts),
   and a second person confirms the name before any letter may go (`confirmAuthorityAction`). The
   confirmer used to see the name and nothing else: an entry reading "Jane Roe, Head of Commercial
   Legal, Anthropic" at `jane.roe@anthropic-legal-review.com` looked exactly like the real one. So
   the confirmer now sees the address, and this list says whether its domain is one the provider
   is known to write from. An unknown domain is not a refusal — a provider's counsel may sit at a
   law firm — it is a line the confirmer reads before deciding ("This address is not on a known
   {provider} domain.").

   Pure data: the provider enum's codes (domain/enums.ts `PROVIDER_KIND`) and the corporate
   domains of each. A provider with no list here (the CSV import is not a provider) never matches,
   so every address for it is flagged. A subdomain of a listed domain matches (`legal.openai.com`);
   a look-alike does not (`openai.com.evil.example`, `notopenai.com`). */
import type { ProviderKind } from '@/domain/enums'

export const PROVIDER_EMAIL_DOMAINS: Readonly<Record<ProviderKind, readonly string[]>> = {
  openai: ['openai.com'],
  anthropic: ['anthropic.com'],
  google_vertex: ['google.com'],
  aws_bedrock: ['amazon.com'],
  azure_foundry: ['microsoft.com'],
  mistral: ['mistral.ai'],
  groq: ['groq.com'],
  deepseek: ['deepseek.com'],
  together: ['together.ai'],
  litellm: ['berri.ai'],
  openrouter: ['openrouter.ai'],
  portkey: ['portkey.ai'],
  helicone: ['helicone.ai'],
  manual_csv: [],
}

/** The domain of an address, lower-cased, or null when it is not one. */
export function emailDomain(email: string | null | undefined): string | null {
  if (typeof email !== 'string') return null
  const at = email.trim().toLowerCase().lastIndexOf('@')
  if (at < 1) return null
  const domain = email.trim().toLowerCase().slice(at + 1)
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain) ? domain : null
}

/** True when `email` is at one of `provider`'s domains or a subdomain of one; false otherwise;
 *  null when there is no address to judge. */
export function domainKnown(provider: string, email: string | null | undefined): boolean | null {
  if (email === null || email === undefined || email.trim() === '') return null
  const domain = emailDomain(email)
  if (domain === null) return false
  const known = (PROVIDER_EMAIL_DOMAINS as Record<string, readonly string[] | undefined>)[provider] ?? []
  return known.some((d) => domain === d || domain.endsWith(`.${d}`))
}
