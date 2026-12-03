/* The country list the signup and profile forms offer.

   Short on purpose. Country here decides the settlement currency rule (20 §7: a TR↔TR
   transfer is denominated in Turkish lira), the sanctions lists screened against (08 §2.1)
   and the invoicing entity (03 §4) — so it is a jurisdiction the venue is prepared to
   operate into, not a geography quiz. The seed's tenants live in these; anything else is a
   conversation with the desk, which is what the waitlist is for.

   ISO 3166-1 alpha-2 codes are identifiers, never translated (CLAUDE.md rule 10); the label
   beside each is. */
export const COUNTRY_CODES = ['US', 'TR', 'GB', 'DE', 'NL', 'FR', 'IE', 'SE', 'CH', 'CA', 'AU', 'SG', 'AE'] as const
export type CountryCode = (typeof COUNTRY_CODES)[number]

/** `messages/<locale>/auth.json` does not carry country names: they are proper nouns with
 *  stable exonyms, and the list would be 26 keys that never change. The English names are
 *  here; the Turkish ones beside them. */
const NAMES: Record<CountryCode, { en: string; tr: string }> = {
  US: { en: 'United States', tr: 'Amerika Birleşik Devletleri' },
  TR: { en: 'Türkiye', tr: 'Türkiye' },
  GB: { en: 'United Kingdom', tr: 'Birleşik Krallık' },
  DE: { en: 'Germany', tr: 'Almanya' },
  NL: { en: 'Netherlands', tr: 'Hollanda' },
  FR: { en: 'France', tr: 'Fransa' },
  IE: { en: 'Ireland', tr: 'İrlanda' },
  SE: { en: 'Sweden', tr: 'İsveç' },
  CH: { en: 'Switzerland', tr: 'İsviçre' },
  CA: { en: 'Canada', tr: 'Kanada' },
  AU: { en: 'Australia', tr: 'Avustralya' },
  SG: { en: 'Singapore', tr: 'Singapur' },
  AE: { en: 'United Arab Emirates', tr: 'Birleşik Arap Emirlikleri' },
}

/** Ordered by CODE, not by name: the order is then the same in both locales, which is the
 *  same discipline the number contract keeps for figures. */
export function countryOptions(locale: 'en' | 'tr'): { value: string; label: string }[] {
  return [...COUNTRY_CODES].sort().map((code) => ({ value: code, label: `${code} · ${NAMES[code][locale]}` }))
}

/** A country as a reader names it (Wave 1 quiet pass: codes are words). The ISO code stays
 *  the record's own value — callers put it in `title` — and a code outside the list is
 *  shown as itself rather than guessed at. */
export function countryName(code: string, locale: 'en' | 'tr'): string {
  return (COUNTRY_CODES as readonly string[]).includes(code) ? NAMES[code as CountryCode][locale] : code
}

/** The timezones the digest can fire in. Identifiers, never translated. */
export const TIMEZONES = [
  'UTC', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London',
  'Europe/Dublin', 'Europe/Amsterdam', 'Europe/Berlin', 'Europe/Paris', 'Europe/Stockholm',
  'Europe/Zurich', 'Europe/Istanbul', 'Asia/Singapore', 'Asia/Dubai', 'Australia/Sydney',
] as const

export function timezoneOptions(): { value: string; label: string }[] {
  return TIMEZONES.map((tz) => ({ value: tz, label: tz }))
}
