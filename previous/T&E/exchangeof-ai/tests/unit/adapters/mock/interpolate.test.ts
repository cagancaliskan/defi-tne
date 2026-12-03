/* SECURITY-R1 SEC-039 — what a mail variable may carry. Values are user text (a display name, an
   organisation name, a decline reason) pasted into platform-branded mail, subjects included. */
import { describe, expect, it } from 'vitest'

import {
  MAX_SUBJECT_LENGTH,
  MAX_VAR_LENGTH,
  MailVarMissingError,
  escapeHtml,
  interpolate,
  missingVarPolicy,
  oneLine,
  renderTemplate,
  sanitizeVar,
} from '@/adapters/mock/interpolate'
import { renderMail } from '@/lib/report/mail'

describe('sanitizeVar', () => {
  it('turns CR/LF into one space, so a value cannot add a header or a paragraph', () => {
    expect(sanitizeVar('Ada\r\nBcc: victim@example.test')).toBe('Ada Bcc: victim@example.test')
    expect(sanitizeVar('line one\n\n\nline two')).toBe('line one line two')
  })

  it('removes C0, C1, the Unicode separators and the bidi overrides', () => {
    expect(sanitizeVar('a\u0000b\u0007c\u007fd\u0085e\u009bf')).toBe('abcd ef')
    expect(sanitizeVar('x y z')).toBe('x y z')
    expect(sanitizeVar('moc.‮live')).toBe('moc.live')
    expect(sanitizeVar('⁦evil⁩')).toBe('evil')
  })

  it('caps a long value with an ellipsis', () => {
    const v = sanitizeVar('x'.repeat(10_000))
    expect(v.length).toBe(MAX_VAR_LENGTH)
    expect(v.endsWith('…')).toBe(true)
  })

  it('leaves ordinary names, amounts and URLs as they are', () => {
    for (const ok of ['Northwind Systems Inc', '$1,250,000.00', 'TRY 1,250,000.00', 'https://app.local/reset/x?token=abc', 'Şirket Ağı A.Ş.', '−4.50']) {
      expect(sanitizeVar(ok)).toBe(ok)
    }
  })
})

describe('interpolate / renderTemplate', () => {
  it('keeps a subject on one line whatever the value holds', () => {
    const out = renderTemplate({ subject: '{inviterName} invited you to {orgName}', body: 'Hi {name}' }, { inviterName: 'Eve\r\nX-Spoof: 1', orgName: 'Org', name: 'Ada' })
    expect(out.subject).toBe('Eve X-Spoof: 1 invited you to Org')
    expect(out.subject).not.toMatch(/[\r\n]/)
  })

  it('caps the subject and a 10 kB value', () => {
    const out = renderTemplate({ subject: 'We have your request, {name}', body: '{name}' }, { name: 'n'.repeat(10_000) })
    expect(out.subject.length).toBeLessThanOrEqual(MAX_SUBJECT_LENGTH)
    expect(out.body.length).toBe(MAX_VAR_LENGTH)
    expect(oneLine('a\nb')).toBe('a b')
  })

  it('is single pass: a value that looks like a placeholder is never expanded', () => {
    expect(interpolate('{a} {b}', { a: '{b}', b: 'B' })).toBe('{b} B')
  })

  it('throws mail_var_missing for a placeholder with no value, unless asked to keep it', () => {
    expect(() => interpolate('Expires {expiresAt}', {}, { template: 'password.reset' })).toThrow(MailVarMissingError)
    try {
      interpolate('{a}{b}', { a: 'x' })
    } catch (e) {
      expect((e as MailVarMissingError).code).toBe('mail_var_missing')
      expect((e as MailVarMissingError).missing).toEqual(['b'])
    }
    expect(interpolate('Expires {expiresAt}', {}, { onMissing: 'keep' })).toBe('Expires {expiresAt}')
  })

  it('escapes values for an HTML body when a real adapter asks', () => {
    expect(interpolate('<p>{name}</p>', { name: '<script>alert("x")</script> & co' }, { html: true })).toBe('<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; co</p>')
    expect(escapeHtml(`'`)).toBe('&#39;')
  })

  it('keeps missing values visible under vitest and refuses them elsewhere', () => {
    expect(missingVarPolicy({ VITEST: 'true' })).toBe('keep')
    expect(missingVarPolicy({ NODE_ENV: 'test' })).toBe('keep')
    expect(missingVarPolicy({ NODE_ENV: 'production' })).toBe('throw')
    expect(missingVarPolicy({ NODE_ENV: 'development' })).toBe('throw')
  })
})

describe('the preview renderer applies the same rule as the mailer', () => {
  it('renderMail sanitises a hostile variable exactly as the outbox would', () => {
    const vars = { sliceRef: 'SL-1\r\nInjected', buyerName: 'Lakeshore', sellerName: 'North‮wind', instrument: 'azure_ptu', units: '40' }
    const out = renderMail('en', 'consent.request', vars)
    expect(out.subject).not.toMatch(/[\r\n]/)
    expect(out.body).not.toContain('‮')
    expect(out.body).not.toContain('SL-1\r\n')
  })
})

/* SECURITY-R1 SEC-032 (fix round, verifier 3 #3): the anchor mail's `heads` — machine data — keeps
   its lines and escapes the 512-character cap, but only when every character has the declared
   shape; anything else in that variable is sanitised like user text. */
describe('a structured variable (`heads`)', () => {
  const head = (n: number) => `0f1e2d3c-4b5a-4968-8776-${String(655443322110 + n)} ${100 + n} ${'a'.repeat(63)}${n % 10}`
  const many = Array.from({ length: 40 }, (_, i) => head(i)).join('\n')

  it('keeps one head per line, beyond the ordinary cap', () => {
    expect(many.length).toBeGreaterThan(MAX_VAR_LENGTH)
    const out = interpolate('Heads:\n{heads}\nEnd', { heads: many })
    expect(out).toBe(`Heads:\n${many}\nEnd`)
  })

  it('is sanitised like any other value the moment one character is off the shape', () => {
    const smuggled = `${head(1)}\nBcc: victim@example.test`
    expect(interpolate('{heads}', { heads: smuggled })).toBe(sanitizeVar(smuggled))
    expect(interpolate('{heads}', { heads: `${head(1)}\n` })).toBe(sanitizeVar(`${head(1)}\n`))
    // Another variable holding the same text gets no allowance.
    expect(interpolate('{name}', { name: many })).toBe(sanitizeVar(many))
  })
})

/* Round 4 · Part 2 (W0 · C0b): the weekly prices email's `seriesLines` is machine data too — one
   published series per line, built from published points through lib/fmt. It keeps its lines
   when every line is printable and at most two hundred characters; one control character, one
   bidirectional override or one line over the cap and it is sanitised like user text. */
describe('a structured variable (`seriesLines`)', () => {
  const line = (n: number) => `Compute, series ${n} · $2.14 per million tokens · transacted · 3 Oct 2026 UTC`
  const lines = Array.from({ length: 12 }, (_, i) => line(i)).join('\n')

  it('keeps one series per line, beyond the ordinary cap', () => {
    expect(lines.length).toBeGreaterThan(MAX_VAR_LENGTH)
    expect(interpolate('Prices:\n{seriesLines}\nEnd', { seriesLines: lines })).toBe(`Prices:\n${lines}\nEnd`)
  })

  it('is sanitised the moment a line is off the shape', () => {
    for (const bad of [`${line(1)}\n${line(2)}‮`, `${line(1)}\n`, `${line(1)}\n\n${line(2)}`, `${line(1)}\u0007`, `${line(1)}\n${'x'.repeat(201)}`]) {
      expect(interpolate('{seriesLines}', { seriesLines: bad })).toBe(sanitizeVar(bad))
    }
    expect(interpolate('{name}', { name: lines })).toBe(sanitizeVar(lines))
  })
})

/* Round 4 · Part 2, #49: `{audience, select, personal {…} other {…}}` — the one ICU branch a mail
   body may hold, so a personal account never reads "your company". */
describe('a select branch', () => {
  const body = 'Hello {name}. For {audience, select, personal {you} other {your company}} now.'

  it('picks the branch the variable names, and `other` for anything else, absent included', () => {
    expect(interpolate(body, { name: 'Ada', audience: 'personal' })).toBe('Hello Ada. For you now.')
    expect(interpolate(body, { name: 'Ada', audience: 'company' })).toBe('Hello Ada. For your company now.')
    expect(interpolate(body, { name: 'Ada' })).toBe('Hello Ada. For your company now.')
    expect(interpolate(body, { name: 'Ada', audience: undefined })).toBe('Hello Ada. For your company now.')
  })

  it('interpolates the chosen branch, nested placeholders and nested selects included', () => {
    const nested = '{audience, select, personal {{name}, a {kind, select, a {first} other {second}} word} other {nobody}}'
    expect(interpolate(nested, { audience: 'personal', name: 'Ada', kind: 'a' })).toBe('Ada, a first word')
    expect(interpolate(nested, { audience: 'personal', name: 'Ada', kind: 'z' })).toBe('Ada, a second word')
    expect(interpolate(nested, { audience: 'company', name: 'Ada' })).toBe('nobody')
  })

  it('compares the selector, never pastes it, and never expands a value', () => {
    expect(interpolate('{audience, select, personal {P} other {O}}', { audience: '{name}', name: 'Ada' })).toBe('O')
    expect(interpolate('{audience, select, personal {{name}} other {O}}', { audience: 'personal', name: '{audience}' })).toBe('{audience}')
  })

  it('a group that does not close is left as written, and a missing placeholder inside a branch still counts', () => {
    expect(interpolate('{audience, select, personal {P}', { audience: 'personal' }, { onMissing: 'keep' })).toBe('{audience, select, personal {P}')
    expect(() => interpolate('{audience, select, personal {{who}} other {O}}', { audience: 'personal' })).toThrow(MailVarMissingError)
  })

  it('a group whose options stop parsing, or that has no `other`, is left as written, never emptied', () => {
    expect(interpolate('X {audience, select, personal {p}} Z', { audience: 'other' }, { onMissing: 'keep' })).toBe('X {audience, select, personal {p}} Z')
    expect(interpolate('X {audience, select, personal {p} oops other {o}} Z', { audience: 'other' }, { onMissing: 'keep' })).toBe('X {audience, select, personal {p} oops other {o}} Z')
    expect(interpolate('X {audience, select, personal {p} other {o}} Z', { audience: 'other' })).toBe('X o Z')
  })
})
