/* Turkish tax identifiers: their check digits (DECISIONS-SPEC D10; decisions/solo.md §3.5).

   A person's T1 identity check carries a tax identifier. Turkish citizens use the T.C. identity
   number (TCKN, eleven digits, two check digits); a Turkish sole proprietor may use the tax
   number (VKN, ten digits, one check digit); a foreign resident in Turkey uses a YKN (the same
   eleven-digit rule as a TCKN, starting with 9). A number that fails its own arithmetic is a
   typing mistake, and is refused at the field — before it reaches the vendor, the duplicate flag
   (0908) or a stored row.

   Pure: digits in, a boolean out. The check digit is the only thing checked — that a number is
   well-formed says nothing about whose it is; the vendor's identity check says that. */

function digitsOf(s: string): number[] | null {
  if (!/^[0-9]+$/.test(s)) return null
  return [...s].map((c) => c.charCodeAt(0) - 48)
}

/** A T.C. identity number: eleven digits, the first not zero; digit ten is
 *  `(7 × (d1 + d3 + d5 + d7 + d9) − (d2 + d4 + d6 + d8)) mod 10`; digit eleven is the sum of the
 *  first ten, mod 10. */
export function isValidTckn(value: string): boolean {
  const d = digitsOf(value.trim())
  if (!d || d.length !== 11 || d[0] === 0) return false
  const odd = d[0] + d[2] + d[4] + d[6] + d[8]
  const even = d[1] + d[3] + d[5] + d[7]
  const tenth = (((odd * 7 - even) % 10) + 10) % 10
  if (tenth !== d[9]) return false
  const eleventh = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10
  return eleventh === d[10]
}

/** A foreign resident's identity number (YKN): the TCKN arithmetic, starting with 9. */
export function isValidYkn(value: string): boolean {
  return value.trim().startsWith('9') && isValidTckn(value)
}

/** A Turkish tax number (VKN): ten digits. For each of the first nine, `t = (d + 10 − i) mod 10`
 *  (i from 1); `t` counts as 9 when it is 9, else `(t × 2^(10 − i)) mod 9`; the tenth digit is
 *  `(10 − sum mod 10) mod 10`. */
export function isValidVkn(value: string): boolean {
  const d = digitsOf(value.trim())
  if (!d || d.length !== 10) return false
  let sum = 0
  for (let i = 1; i <= 9; i += 1) {
    const t = (d[i - 1] + 10 - i) % 10
    sum += t === 9 ? 9 : (t * 2 ** (10 - i)) % 9
  }
  return (10 - (sum % 10)) % 10 === d[9]
}

/** The schemes a person's tax identifier may be filed under (0049's CHECK). */
export const TAX_ID_SCHEMES = ['tr_tckn', 'tr_vkn', 'tr_ykn', 'eu_vat', 'national_tax_id'] as const
export type TaxIdScheme = (typeof TAX_ID_SCHEMES)[number]

/** True when `value` is well-formed for `scheme`. The three Turkish schemes check their digits;
 *  the others are letters, digits, spaces and hyphens, four to forty characters. */
export function isValidTaxId(scheme: TaxIdScheme, value: string): boolean {
  switch (scheme) {
    case 'tr_tckn':
      return isValidTckn(value)
    case 'tr_ykn':
      return isValidYkn(value)
    case 'tr_vkn':
      return isValidVkn(value)
    case 'eu_vat':
    case 'national_tax_id':
      return /^[A-Za-z0-9][A-Za-z0-9 -]{2,38}[A-Za-z0-9]$/.test(value.trim())
  }
}

/** The identifier as it is stored: spaces and hyphens out, letters upper-cased — so the same
 *  number typed two ways is one value for the duplicate flag (0908). */
export function canonicalTaxId(value: string): string {
  return value.replace(/[\s-]+/g, '').toUpperCase()
}

/** The identifier as a person may see it: everything but the last four characters masked. */
export function maskTaxId(value: string): string {
  const v = canonicalTaxId(value)
  return v.length <= 4 ? v : `${'•'.repeat(v.length - 4)}${v.slice(-4)}`
}
