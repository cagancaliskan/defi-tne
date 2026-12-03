/* The rules for the words a person types about themselves and their company (SECURITY-R1
   SEC-039).

   These strings do not stay in a form. A person's name and a company's legal name go into
   mail subjects and bodies ("We have your request, {name}", "{inviterName} invited you to
   {orgName}"), onto consent letters mailed to a provider's authority, into CSV exports and
   onto every page of the other party's record. So a name that carries a line break can start
   a new mail header, and a legal name can say anything at all in the venue's own voice.

   The rule, once, for sign-up, the onboarding profile, organisation settings and the waitlist
   approver's overrides:
     · no control character anywhere — no CR, no LF, no tab, no C1, no bidirectional override,
       no line or paragraph separator. REFUSED, never silently replaced: a sign-up whose name
       holds a newline is an attempt, and the form says which field was wrong;
     · letters (any script, with their marks), spaces and a short list of punctuation. A
       person's name has no digits; a company's may ("3M", "Bank 1 Saar");
     · runs of spaces collapse to one and the ends are trimmed, AFTER the control check, so a
       tab cannot become a space and slip through;
     · Unicode NFC, so "İ" typed two ways is stored one way.

   A corporate domain is a hostname: lower-case labels of letters, digits and hyphens, at
   least one dot. A registration number is letters, digits, spaces and `. - /`.

   Pure: zod and string operations, no I/O. */
import { z } from 'zod'

/** True when `s` holds a character no name may carry: C0 and C1 controls, DEL, the line and
 *  paragraph separators, and the bidirectional embedding, override and isolate controls.
 *  Read by code point so the rule itself holds no control character. */
export function hasControlCharacter(s: string): boolean {
  for (const ch of s) {
    const c = ch.codePointAt(0) as number
    if (c <= 0x1f || (c >= 0x7f && c <= 0x9f)) return true
    if (c === 0x2028 || c === 0x2029) return true
    if ((c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069)) return true
  }
  return false
}

/** Collapse runs of whitespace to one space, trim, and compose (NFC). */
export function tidyName(s: string): string {
  return s.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

const NO_CONTROL = 'must not contain a line break or a control character'

/** A person: letters and their marks, spaces, and `. ' ’ - ,`. Starts with a letter. */
const PERSON = /^[\p{L}\p{M}][\p{L}\p{M} .'’,-]*$/u

/** A company: letters, marks, digits, spaces and `. , ' ’ & ( ) - – / + :`. Starts with a
 *  letter or a digit and holds at least one letter. */
const ENTITY = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,'’&()\-–/+:]*$/u
const HAS_LETTER = /\p{L}/u

/** A registration number: letters, digits, spaces and `. - /`. */
const REGISTRATION = /^[\p{L}\p{N}][\p{L}\p{N} ./-]*$/u

/** A postal code: letters, digits, spaces and hyphens. */
const POSTAL = /^[\p{L}\p{N}][\p{L}\p{N} -]*$/u

/** A hostname with at least one dot; each label 1–63 characters, no leading or trailing
 *  hyphen; the last label is letters (or an IDN `xn--` label). */
const HOSTNAME = /^(?=.{3,200}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/

/** The shared shape: refuse controls, then tidy, then hold the tidy value to `rule`. */
function tidied(rule: z.ZodString) {
  return z
    .string()
    .refine((s) => !hasControlCharacter(s), NO_CONTROL)
    .transform(tidyName)
    .pipe(rule)
}

/** A person's name (sign-up). */
export const personName = tidied(z.string().min(2).max(120).regex(PERSON, 'letters, spaces and . \' - only'))

/** A company's legal or display name (sign-up, profile, settings, approver override). */
export const entityName = tidied(
  z
    .string()
    .min(2)
    .max(200)
    .regex(ENTITY, 'letters, digits, spaces and . , \' & ( ) - / + : only')
    .refine((s) => HAS_LETTER.test(s), 'must contain a letter'),
)

/** A company registration number. */
export const registrationNumber = tidied(z.string().min(1).max(80).regex(REGISTRATION, 'letters, digits, spaces and . - / only'))

/** One line of a postal address, or a city. */
export const addressLine = tidied(z.string().min(1).max(200))

/** A postal code. */
export const postalCode = tidied(z.string().min(1).max(20).regex(POSTAL, 'letters, digits, spaces and hyphens only'))

/** An ISO 3166-1 alpha-2 country code, upper-cased. */
export const countryCode = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2}$/, 'a two-letter country code')
  .transform((s) => s.toUpperCase())

/** A corporate domain: lower-cased, a trailing dot dropped, held to the hostname rule. */
export const corporateDomain = z
  .string()
  .refine((s) => !hasControlCharacter(s), NO_CONTROL)
  .transform((s) => s.trim().toLowerCase().replace(/\.$/, ''))
  .pipe(z.string().regex(HOSTNAME, 'a domain such as example.com'))

/** An e-mail address, trimmed and lower-cased (Better Auth stores it lower-cased; the waitlist
 *  row must use the same bytes or one address becomes two entries). */
export const emailAddress = z
  .string()
  .refine((s) => !hasControlCharacter(s), NO_CONTROL)
  .transform((s) => s.trim().toLowerCase())
  .pipe(z.string().email().max(254))
