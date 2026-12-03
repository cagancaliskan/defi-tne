/* domain/identity/names.ts — the rules for names that travel into mails and letters
   (SECURITY-R1 SEC-039): a control character is refused, never tidied away; a person's name is
   letters and a little punctuation; a company's may carry digits; domains are hostnames. */
import { describe, expect, it } from 'vitest'

import {
  corporateDomain,
  countryCode,
  emailAddress,
  entityName,
  hasControlCharacter,
  personName,
  registrationNumber,
  tidyName,
} from '@/domain/identity/names'

const ok = (schema: { safeParse: (v: unknown) => { success: boolean; data?: unknown } }, v: unknown) => {
  const r = schema.safeParse(v)
  return r.success ? r.data : undefined
}
const refused = (schema: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => !schema.safeParse(v).success

describe('control characters', () => {
  it('sees CR, LF, tab, NUL, DEL, C1, the line separators and the bidi controls', () => {
    for (const c of ['\r', '\n', '\t', '\u0000', '\u007f', '\u0085', ' ', ' ', '‮', '⁦']) {
      expect(hasControlCharacter(`a${c}b`), JSON.stringify(c)).toBe(true)
    }
    expect(hasControlCharacter('İsmail Yılmaz — A.Ş.')).toBe(false)
  })

  it('refuses a name with a line break rather than folding it into a space', () => {
    expect(refused(personName, 'Rosalind\r\nBcc: victim@example.com')).toBe(true)
    expect(refused(personName, 'Rosalind\tBeck')).toBe(true)
    expect(refused(entityName, 'Cartwright Ltd\nSubject: urgent')).toBe(true)
    expect(refused(registrationNumber, 'HRB 1\r\n2')).toBe(true)
    expect(refused(corporateDomain, 'cartwright.example\n')).toBe(true)
  })
})

describe('a person', () => {
  it('keeps letters of any script, spaces and . \' ’ - ,', () => {
    expect(ok(personName, 'İsmail Yılmaz')).toBe('İsmail Yılmaz')
    expect(ok(personName, "Siobhán O'Neill-Ryan")).toBe("Siobhán O'Neill-Ryan")
    expect(ok(personName, 'José María Aznar, Jr.')).toBe('José María Aznar, Jr.')
  })

  it('collapses runs of spaces and trims, after the control check', () => {
    expect(ok(personName, '  Dana   Whitfield ')).toBe('Dana Whitfield')
  })

  it('refuses digits, markup and symbols', () => {
    for (const bad of ['Dana 2', '<b>Dana</b>', 'Dana@Whitfield', 'D', '', "'Dana"]) expect(refused(personName, bad), bad).toBe(true)
  })
})

describe('a company', () => {
  it('allows digits and business punctuation', () => {
    for (const good of ['3M Company', 'Işık Teknoloji A.Ş.', 'T&E Operations', 'Meridian Labs GmbH (exhibit)', 'Smith, Jones & Co.', 'A/S Nordic+']) {
      expect(ok(entityName, good), good).toBe(good)
    }
  })

  it('needs a letter and refuses markup', () => {
    for (const bad of ['123', '<script>', 'Acme {name}', 'Acme‮Ltd']) expect(refused(entityName, bad), bad).toBe(true)
  })
})

describe('identifiers', () => {
  it('upper-cases a country and refuses three letters', () => {
    expect(ok(countryCode, ' gb ')).toBe('GB')
    expect(refused(countryCode, 'GBR')).toBe(true)
  })

  it('lower-cases a domain, drops a trailing dot and holds it to the hostname rule', () => {
    expect(ok(corporateDomain, ' Cartwright.Example. ')).toBe('cartwright.example')
    expect(ok(corporateDomain, 'xn--ik-1ka.com.tr')).toBe('xn--ik-1ka.com.tr')
    for (const bad of ['localhost', 'a..b', '-a.example', 'a_b.example', 'http://a.example']) expect(refused(corporateDomain, bad), bad).toBe(true)
  })

  it('lower-cases an e-mail address so one address is one waitlist row', () => {
    expect(ok(emailAddress, ' Rosalind.Beck@Cartwright.Example ')).toBe('rosalind.beck@cartwright.example')
  })

  it('tidyName composes to NFC', () => {
    expect(tidyName('İsmail')).toBe('İsmail')
  })
})
