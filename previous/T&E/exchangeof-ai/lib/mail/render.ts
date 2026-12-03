/* RENDERING A MAIL — the one rule the queue (lib/mail/outbox.ts), the dispatcher (lib/mail/dispatch.ts), the mock
   mailer and the golden/preview renderer share, so what the outbox holds, what is sent and what a test renders cannot
   drift (Round 4 · Part 3 · Stage A, lane L2: `lib/report/mail.ts` and `adapters/mock/interpolate.ts` moved here; both
   old paths re-export this file for the callers and tests that still import them).

   THE BODIES. `messages/<locale>/mail.json` nests them by the id's dots — `alert.strand_risk_opened` is
   `mail.alert.strand_risk_opened.{subject,body}` — because next-intl forbids a dot inside a key; `MAIL` is that tree
   flattened, per locale. The same flat map drives the golden render test over the whole catalogue in both locales.

   ICU-free interpolation: `{name}` → vars.name. Numbers arrive already formatted by fmt-v0 as strings (ADR-19); this
   never formats anything itself.

   WHAT A VARIABLE MAY CARRY (SECURITY-R1 SEC-039). Variables hold user text — a display name, an organisation name, a
   decline reason — and they are pasted into platform-branded mail, subjects included ("{inviterName} invited you to
   {orgName}"). Every value is made safe here:

     · control characters are removed: C0 (U+0000–U+001F), DEL, C1 (U+0080–U+009F), the Unicode line and paragraph
       separators, and the bidirectional overrides and isolates (U+202A–U+202E, U+2066–U+2069) that make "moc.evil"
       read as "evil.com";
     · whitespace runs, line breaks included, collapse to one space, so a value cannot open a new paragraph that reads as
       the platform's own words, or a new header line;
     · each value is capped (MAX_VAR_LENGTH, then an ellipsis);
     · the SUBJECT is one line, whatever the template or a value holds;
     · `html: true` (a transport that sends HTML) escapes & < > " ' in the values;
     · a `{placeholder}` with no value is `mail_var_missing` — thrown, unless the caller asks to keep it (the golden and
       the "as sent" preview show it, which is how a missing variable is seen); the queue throws outside tests, because a
       message that says `{expiresAt}` to its reader is the defect this rule exists for.

   ONE BRANCH, NOTHING ELSE (Round 4 · Part 2, #49). A body may hold `{audience, select, personal {…} other {…}}` —
   ICU's select, and only the select: it picks the branch whose key equals the variable's value, `other` when the value
   is absent or matches no key, and the branch's own text is then interpolated like the rest. So a personal account
   never reads "your company". The selector's value is compared, never pasted.

   Pure: no database, no clock, no adapter. */
import { MailVarMissingError } from '@/adapters/errors'
import enMail from '@/messages/en/mail.json'
import trMail from '@/messages/tr/mail.json'

import { mailTemplate } from './catalogue'

// Defined in adapters/errors.ts; re-exported where it always was.
export { MailVarMissingError }

export const MAX_VAR_LENGTH = 512
export const MAX_SUBJECT_LENGTH = 200

const CONTROLS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g
const WHITESPACE = /\s+/g

/** One variable, made safe to paste into a subject or a body. */
export function sanitizeVar(value: string, max: number = MAX_VAR_LENGTH): string {
  // Whitespace controls (tab, LF, CR …) become spaces first so words do not fuse; the rest go.
  const spaced = value.replace(/[\t\n\v\f\r\u0085\u2028\u2029]/g, ' ')
  const cleaned = spaced.replace(CONTROLS, '').replace(WHITESPACE, ' ').trim()
  if (cleaned.length <= max) return cleaned
  return `${cleaned.slice(0, max - 1).trimEnd()}…`
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** A subject is one line: any break becomes a space, other controls go, and it is capped. The
 *  values in it are already sanitised; this is for the template's own text. */
export function oneLine(text: string, max: number = MAX_SUBJECT_LENGTH): string {
  const flat = text.replace(/[\r\n\u0085\u2028\u2029]+/g, ' ').replace(CONTROLS, '')
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`
}

export type InterpolateOptions = {
  /** Escape the values for an HTML body (a real adapter). The mock outbox is plain text. */
  html?: boolean
  /** `throw` (default): a placeholder with no value is MailVarMissingError. `keep`: leave it. */
  onMissing?: 'throw' | 'keep'
  /** Named in the error. */
  template?: string
}

/* MACHINE DATA, NOT USER TEXT (SECURITY-R1 SEC-032, fix round; verifier 3 #3). The audit anchor
   mail carries every chain head — one `<chain key> <last id> <last hash>` line per chain, dozens
   of lines — and the rules above (breaks collapsed, 512 characters) would flatten and truncate it
   into something nobody could check a database against. A variable named here keeps its line
   breaks and a larger cap ONLY when its whole value has exactly the declared shape: nothing but
   uuids, integers and hex hashes, one head per line. Any other value in that variable — or a
   value that fails the shape by one character — is sanitised like every other variable. */
const UUID_RE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const HEAD_RE = `${UUID_RE} (?:\\d+|-) [0-9a-f]{64}`
/* `seriesLines` (Round 4 · Part 2, the weekly prices email): one published series per line —
   "<series> · <value> · <kind word> · <as-of date>" — built by the digest job from published
   points through lib/fmt, never from a person's text. Its shape: up to sixty-four lines of up to
   two hundred printable characters, no control character, no bidirectional override. */
const SERIES_LINE_RE = '[^\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069]{1,200}'
export const STRUCTURED_VARS: Readonly<Record<string, { shape: RegExp; max: number }>> = {
  heads: { shape: new RegExp(`^${HEAD_RE}(?:\\n${HEAD_RE})*$`), max: 65_536 },
  seriesLines: { shape: new RegExp(`^${SERIES_LINE_RE}(?:\\n${SERIES_LINE_RE}){0,63}$`), max: 16_384 },
}

function safeValue(key: string, value: string): string {
  const spec = Object.prototype.hasOwnProperty.call(STRUCTURED_VARS, key) ? STRUCTURED_VARS[key] : undefined
  if (spec && value.length <= spec.max && spec.shape.test(value)) return value
  return sanitizeVar(value)
}

const SELECT_HEAD = /\{\s*(\w+)\s*,\s*select\s*,/g

/** The text of the `{…}` group that opens at `open` (the index of its `{`), and the index after its `}`. */
function group(text: string, open: number): { inner: string; end: number } | null {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return { inner: text.slice(open + 1, i), end: i + 1 }
  }
  return null
}

/** Every `{name, select, a {…} other {…}}` replaced by the branch the variable picks, `other`
 *  when it picks none. A group that does not parse (unclosed, options unread, no `other`) is left as written (the placeholder pass and
 *  the copy gate then show it). Branches may hold `{placeholders}` and further selects. */
function resolveSelects(text: string, vars: Readonly<Record<string, string | null | undefined>>): string {
  let out = ''
  let at = 0
  while (at < text.length) {
    SELECT_HEAD.lastIndex = at
    const head = SELECT_HEAD.exec(text)
    if (!head) break
    const whole = group(text, head.index)
    out += text.slice(at, head.index)
    if (!whole) {
      out += head[0]
      at = head.index + head[0].length
      continue
    }
    // Options: `key {text}` pairs after the head.
    const options = new Map<string, string>()
    let rest = text.slice(head.index + head[0].length, whole.end - 1)
    for (;;) {
      const m = /^\s*([\w=]+)\s*\{/.exec(rest)
      if (!m) break
      const g = group(rest, m[0].length - 1)
      if (!g) break
      options.set(m[1]!, g.inner)
      rest = rest.slice(g.end)
    }
    // A group whose options stop parsing partway, or that has no `other`, is left as written too.
    if (rest.trim() !== '' || !options.has('other')) {
      out += text.slice(head.index, whole.end)
      at = whole.end
      continue
    }
    const picked = Object.prototype.hasOwnProperty.call(vars, head[1]!) ? vars[head[1]!] : undefined
    const branch = (typeof picked === 'string' && options.has(picked) ? options.get(picked) : options.get('other')) ?? ''
    out += resolveSelects(branch, vars)
    at = whole.end
  }
  return out + text.slice(at)
}

/** `{name}` → the sanitised vars.name. Single pass: a value is never itself interpolated. A
 *  select (see the header) is resolved first, so the branch it picks is interpolated like the rest. */
export function interpolate(text: string, vars: Readonly<Record<string, string | null | undefined>>, opts: InterpolateOptions = {}): string {
  const missing: string[] = []
  const out = resolveSelects(text, vars).replace(/\{(\w+)\}/g, (whole, key: string) => {
    const v = Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : undefined
    if (typeof v !== 'string') {
      missing.push(key)
      return whole
    }
    const safe = safeValue(key, v)
    return opts.html ? escapeHtml(safe) : safe
  })
  if (missing.length && (opts.onMissing ?? 'throw') === 'throw') throw new MailVarMissingError(opts.template ?? null, [...new Set(missing)])
  return out
}

/** Subject and body together: the subject forced to one line. */
export function renderTemplate(
  t: { subject: string; body: string },
  vars: Readonly<Record<string, string | null | undefined>>,
  opts: InterpolateOptions = {},
): { subject: string; body: string } {
  return { subject: oneLine(interpolate(t.subject, vars, opts)), body: interpolate(t.body, vars, opts) }
}

/** Under vitest (or NODE_ENV=test) a missing variable is kept visible rather than thrown. */
export function missingVarPolicy(env: Readonly<Record<string, string | undefined>> = process.env): 'throw' | 'keep' {
  return env.VITEST !== undefined || env.NODE_ENV === 'test' ? 'keep' : 'throw'
}


/* ── the bodies ─────────────────────────────────────────────────────────────────────────────────────────────────── */

type Tree = { [k: string]: string | Tree }
export type MailBody = { subject: string; body: string }

function flattenMail(tree: Tree, prefix = '', out: Record<string, MailBody> = {}): Record<string, MailBody> {
  for (const [k, v] of Object.entries(tree)) {
    if (typeof v === 'string') continue
    const id = prefix ? `${prefix}.${k}` : k
    if (typeof v.subject === 'string' && typeof v.body === 'string') out[id] = { subject: v.subject, body: v.body }
    else flattenMail(v, id, out)
  }
  return out
}

/** Every body, flat by template id, per locale. */
export const MAIL: Record<'en' | 'tr', Record<string, MailBody>> = {
  en: flattenMail(enMail as Tree),
  tr: flattenMail(trMail as Tree),
}

/** The body a template has in a locale, or null when mail.json has none. */
export function mailBody(locale: 'en' | 'tr', template: string): MailBody | null {
  return MAIL[locale][template] ?? null
}

/** Render one template the way the queue will — used by the golden test and the digest page's "as sent" preview.
 *  Throws on an id outside the catalogue or a missing body. A missing VALUE stays visible here (`onMissing: 'keep'`). */
export function renderMail(locale: 'en' | 'tr', template: string, vars: Record<string, string>): MailBody {
  if (!mailTemplate(template)) throw new Error(`mail: ${template} is not in the catalogue`)
  const b = MAIL[locale][template]
  if (!b) throw new Error(`mail: messages/${locale}/mail.json has no body for ${template}`)
  return renderTemplate(b, vars, { onMissing: 'keep', template })
}
