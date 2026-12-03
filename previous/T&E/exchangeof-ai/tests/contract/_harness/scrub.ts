/* Scrubbing a recorded vendor exchange (Round 4 · Part 3 · Stage A, lane L1). A fixture is committed to the repository,
   so nothing in it may be a credential, a signature or a person: scripts/record-vendor.ts runs every recorded exchange
   through `scrubExchange` before a byte is written, and tests/contract/_harness/harness.test.ts holds the rules.

     · HEADERS: only an allowlist of header NAMES is kept at all; of those, the ones that carry a secret or a signature
       keep their name with the value `[SCRUBBED]` (so a contract test can still assert the header was sent).
     · URLS: the query string's values for credential-like keys are replaced; path segments that look like a key
       (a Slack webhook's last two segments) are replaced.
     · BODIES (JSON or form): values of keys that name a person, an address, a bank account, a credential or a token
       are replaced by a stable placeholder of the same kind; any string that looks like a key (sk_live_…, whsec_…,
       sbx:/prd: tokens, AKIA…, Bearer …) is replaced wherever it sits. */

export const SCRUBBED = '[SCRUBBED]'

/** Request and response header names a fixture keeps (lower case). Anything else is dropped. */
export const KEPT_HEADERS: ReadonlySet<string> = new Set([
  'content-type', 'accept', 'idempotency-key', 'request-id', 'x-request-id', 'x-ms-request-id', 'x-amzn-requestid', 'x-amz-request-id',
  'retry-after', 'stripe-version', 'stripe-account', 'location',
  // kept by NAME only (value scrubbed): proof the request was authenticated / signed.
  'authorization', 'x-app-token', 'x-app-access-sig', 'x-app-access-ts', 'x-postmark-server-token', 'stripe-signature', 'x-payload-digest', 'x-iyzi-rnd',
])

const SECRET_HEADERS: ReadonlySet<string> = new Set([
  'authorization', 'x-app-token', 'x-app-access-sig', 'x-app-access-ts', 'x-postmark-server-token', 'stripe-signature', 'x-payload-digest', 'x-iyzi-rnd',
])

/** Body keys whose value is personal or secret, by name. A key is first normalised to lower snake case (camelCase and
 *  kebab-case split into segments: `cardHolderName` -> `card_holder_name`, `Reply-To` -> `reply_to`), then matched by its
 *  last segment or its last segments, so `customer_email`, `registrationAddress` and `contactSurname` are all caught —
 *  over-scrubbing a harmless `*_name` is the price of never committing a person. */
const PERSONAL_SUFFIX = /(?:^|_)(e_?mail(_?address)?|name|first_?name|last_?name|sur_?name|full_?name|legal_?name|holder_?name|company_?title|phone(_?number)?|gsm(_?number)?|mobile(_?number)?|dob|date_?of_?birth|address|line1|line2|street|postal_?code|zip(_?code)?|city|iban|account_?number|routing_?number|tax_?id|tax_?number|tckn|vkn|national_?id|identity_?number|ip|ip_?address|password|secret|api_?key|user_?key|merchant_?key|token|access_?token|refresh_?token|client_?secret|card_?number|cvc|cvv|reply_?to|contact)$/

/** Keys that are personal only as the WHOLE key (a mail header's party; `date_from` is not one). */
const PERSONAL_WHOLE = /^(to|from|cc|bcc|sender|recipient|(to|from|cc|bcc)_?full)$/

function normaliseKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function isPersonalKey(key: string): boolean {
  const k = normaliseKey(key)
  return PERSONAL_SUFFIX.test(k) || PERSONAL_WHOLE.test(k)
}

/** Strings that are a credential wherever they appear. */
const SECRET_SHAPES: readonly RegExp[] = [
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{6,}/g,
  /\bwhsec_[A-Za-z0-9]{6,}/g,
  /\b(?:sbx|prd):[A-Za-z0-9._-]{6,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{12,}/g,
  /\bsk-(?:ant-)?[A-Za-z0-9_-]{8,}/g,
  /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{8,}/g,
]

/** Strings that are a person wherever they appear: an email address, a +E.164 phone number, a Turkish IBAN (plain or
 *  grouped in fours) and an 11-digit national identity number standing alone. */
const PERSONAL_SHAPES: readonly RegExp[] = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g,
  /(?<![\w+])\+[1-9]\d{7,14}(?!\d)/g,
  /\bTR\d{2}(?: ?\d{4}){5} ?\d{2}\b/gi,
  /(?<![\w.])[1-9]\d{10}(?!\w|\.\d)/g,
]

export function scrubString(s: string): string {
  return [...SECRET_SHAPES, ...PERSONAL_SHAPES].reduce((acc, re) => acc.replace(re, SCRUBBED), s)
}

export function scrubHeaders(h: Record<string, string> | Headers): Record<string, string> {
  const entries = h instanceof Headers ? [...h.entries()] : Object.entries(h)
  const out: Record<string, string> = {}
  for (const [k, v] of entries) {
    const name = k.toLowerCase()
    if (!KEPT_HEADERS.has(name)) continue
    out[name] = SECRET_HEADERS.has(name) ? SCRUBBED : scrubString(v)
  }
  return out
}

export function scrubUrl(url: string): string {
  const u = new URL(url)
  for (const [k] of [...u.searchParams.entries()]) if (isPersonalKey(k) || /key|token|secret|sig/i.test(k)) u.searchParams.set(k, SCRUBBED)
  if (u.hostname === 'hooks.slack.com') u.pathname = u.pathname.split('/').slice(0, 3).concat([SCRUBBED, SCRUBBED]).join('/')
  return scrubString(u.toString()).replace(/%5BSCRUBBED%5D/g, SCRUBBED)
}

/** A JSON value with personal and secret fields replaced, recursively. */
export function scrubJson(v: unknown, key = ''): unknown {
  if (Array.isArray(v)) return v.map((x) => scrubJson(x, key))
  if (v !== null && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, isPersonalKey(k) && (typeof x === 'string' || typeof x === 'number') ? SCRUBBED : scrubJson(x, k)]))
  }
  if (typeof v === 'string') return key !== '' && isPersonalKey(key) ? SCRUBBED : scrubString(v)
  return v
}

/** A body as text: JSON scrubbed by key, a form scrubbed by key, anything else by shape. */
export function scrubBody(text: string, contentType: string | null): string {
  const type = (contentType ?? '').toLowerCase()
  if (type.includes('json') || /^\s*[[{]/.test(text)) {
    try {
      return JSON.stringify(scrubJson(JSON.parse(text)), null, 2)
    } catch {
      /* not JSON after all */
    }
  }
  if (type.includes('x-www-form-urlencoded')) {
    const out = new URLSearchParams()
    for (const [k, v] of new URLSearchParams(text)) {
      const leaf = k.replace(/.*\[([^\]]+)\]$/, '$1')
      out.append(k, isPersonalKey(leaf) ? SCRUBBED : scrubString(v))
    }
    return out.toString()
  }
  return scrubString(text)
}
