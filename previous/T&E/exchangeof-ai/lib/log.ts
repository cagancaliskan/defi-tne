/* Structured logging with credential redaction. 16 §10.4: a pasted inference key must
   never reach a log line, a stack trace or the Next build output. The CI `redaction` job
   runs the app against a fixture credential and greps everything — this filter is what
   makes that job pass, so every log call in the codebase goes through `log`, and console.*
   is reserved for scripts.

   Redaction keeps the recognisable PREFIX and drops the secret: `sk-ant-api03-…` becomes
   `sk-ant-api03-[REDACTED]`, which is enough to see WHICH kind of key was pasted (the
   connector_refusal row records the prefix on purpose) and nothing else.

   The vendor shapes (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 14): Stripe secret, restricted and
   webhook-signing keys (`sk_live_…`, `rk_test_…`, `whsec_…`), Sumsub app tokens (`sbx:…`, `prd:…`) and its signed
   request headers, the OpenAI admin key (`sk-admin-…`), Slack tokens (`xoxb-…`, `xapp-…`) and incoming-webhook URLs
   (the path IS the secret), and a PEM private key block, whole. `redactEvent` applies the same rules to a Sentry event
   before it leaves the process (instrumentation.ts `beforeSend`), and also drops what an error report never needs:
   cookies, headers, the request body, the query string, the user, and a person's e-mail address. */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

type Fields = Record<string, unknown>

const PATTERNS: ReadonlyArray<{ re: RegExp; keep: number | string }> = [
  // A PEM private key, whole: from its BEGIN line to its END line, or to the end of the text if it was cut off (a key
  // that went through JSON.stringify, its line breaks escaped, is one line and goes the same way). Not twice: a block
  // already reduced to its BEGIN line and the marker is left alone.
  { re: /-----BEGIN ((?:[A-Z0-9]+ )*)PRIVATE KEY-----(?!\[REDACTED\])(?:(?!-----END)[\s\S])*(?:-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----)?/g, keep: 'pem' },
  // Anthropic: sk-ant-api03-…, sk-ant-admin01-… — keep through the second dash group
  { re: /sk-ant-[a-z0-9]+-[A-Za-z0-9_-]{4,}/g, keep: 0 },
  // OpenAI admin keys: sk-admin-…
  { re: /\bsk-admin-[A-Za-z0-9_-]{4,}/g, keep: 0 },
  // OpenAI / generic: sk-proj-…, sk-write-…, sk-…
  { re: /sk-(?:proj|write|live|test)-[A-Za-z0-9_-]{4,}/g, keep: 0 },
  // Stripe: secret and restricted keys (sk_live_…, sk_test_…, rk_live_…, rk_test_…) and webhook signing secrets (whsec_…)
  { re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{4,}/g, keep: 'prefix' },
  { re: /\bwhsec_[A-Za-z0-9+/=]{4,}/g, keep: 'prefix' },
  // Sumsub app tokens: sbx:… (sandbox) and prd:… (production)
  { re: /\b(?:sbx|prd):[A-Za-z0-9._-]{8,}/g, keep: 'prefix' },
  // Sumsub's signed request headers, serialised into a message
  { re: /(x-app-(?:token|access-sig)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, keep: -1 },
  // Slack: incoming-webhook URLs (the path is the secret) and tokens (xoxb-, xoxp-, xoxa-, xoxr-, xoxs-, xapp-)
  { re: /(https:\/\/hooks\.slack\.com\/(?:services|workflows|triggers)\/)[A-Za-z0-9/_-]+/g, keep: -1 },
  { re: /\b(?:xox[abposr]|xapp)-[A-Za-z0-9-]{8,}/g, keep: 'prefix' },
  { re: /\bsk-[A-Za-z0-9_-]{8,}/g, keep: 0 },
  // Google API keys
  { re: /\bAIza[0-9A-Za-z_-]{10,}/g, keep: 4 },
  // Groq
  { re: /\bgsk_[A-Za-z0-9]{8,}/g, keep: 4 },
  // AWS access key ids (long-lived and STS)
  { re: /\b(?:AKIA|ASIA)[0-9A-Z]{12,}/g, keep: 4 },
  // Bearer / Basic authorization values
  { re: /\b((?:Bearer|Basic)\s+)[A-Za-z0-9._~+/=-]{8,}/gi, keep: -1 },
  // authorization / x-api-key headers serialised into a message
  { re: /((?:authorization|x-api-key|api[_-]?key)["']?\s*[:=]\s*["']?(?:(?:Bearer|Basic)\s+)?)[^\s"',}]+/gi, keep: -1 },
  // connection strings: keep scheme and user, drop the password
  { re: /((?:postgres(?:ql)?|mysql|redis|mongodb(?:\+srv)?):\/\/[^:\s/]+:)[^@\s]+(?=@)/gi, keep: -1 },
  { re: /(password\s*=\s*)[^\s&;]+/gi, keep: -1 },
]

const REDACTED = '[REDACTED]'

/** Vendor prefixes we keep when redacting (longest first). adapters/shared/providers.ts KNOWN_SECRET_PREFIXES, plus the OpenAI admin key's. */
const KNOWN_SECRET_PREFIXES = ['sk-ant-admin01-', 'sk-ant-api03-', 'sk-ant-', 'sk-admin-', 'sk-proj-', 'sk-write-', 'sk-live-', 'sk-test-', 'sk-'] as const

/** The vendor prefix a `keep: 'prefix'` shape keeps: Stripe's `sk_live_`, Sumsub's `sbx:`, Slack's `xoxb-`, … */
function vendorPrefix(m: string): string {
  return /^(?:(?:sk|rk)_(?:live|test)_|whsec_|(?:sbx|prd):|(?:xox[abposr]|xapp)-)/.exec(m)?.[0] ?? ''
}

/** Redact every recognised credential shape in `s`. Idempotent. */
export function redact(s: string): string {
  if (process.env.LOG_REDACT === '0') return s
  let out = s
  for (const { re, keep } of PATTERNS) {
    out = out.replace(re, (m: string, ...rest: unknown[]) => {
      const g1 = typeof rest[0] === 'string' ? rest[0] : undefined
      const offset = rest.find((r) => typeof r === 'number') as number
      const src = rest[rest.length - 1] as string
      // already redacted on a previous pass — leave it (idempotent)
      if (src.slice(offset + m.length).startsWith(REDACTED) || m.endsWith(REDACTED)) return m
      if (keep === -1) return `${g1 ?? ''}${REDACTED}`
      if (keep === 'pem') return `-----BEGIN ${g1 ?? ''}PRIVATE KEY-----${REDACTED}`
      if (keep === 'prefix') return `${vendorPrefix(m)}${REDACTED}`
      if (keep === 0) {
        // keep only the recognised vendor prefix (e.g. `sk-ant-api03-`), never the key body:
        // request-path keys legitimately contain `-`/`_`, so "everything before the last dash" leaks
        const p = KNOWN_SECRET_PREFIXES.find((k) => m.startsWith(k))
        return `${p ?? 'sk-'}${REDACTED}`
      }
      return `${m.slice(0, keep as number)}${REDACTED}`
    })
  }
  return out
}

/** A field whose NAME says it holds a credential is dropped whatever its value looks like. */
const SECRET_KEY = /secret|password|token|api[_-]?key|authorization|private[_-]?key|access[_-]?sig|cookie/i

function redactValue(v: unknown, depth = 0): unknown {
  if (depth > 6) return REDACTED
  if (typeof v === 'string') return redact(v)
  if (v instanceof Error) return { name: v.name, message: redact(v.message), stack: v.stack ? redact(v.stack) : undefined }
  if (Array.isArray(v)) return v.map((x) => redactValue(x, depth + 1))
  if (v && typeof v === 'object') {
    const o: Fields = {}
    for (const [k, val] of Object.entries(v as Fields)) {
      o[k] = SECRET_KEY.test(k) ? REDACTED : redactValue(val, depth + 1)
    }
    return o
  }
  return v
}

/** Where lines go. Tests swap it to capture output; the redaction CI job reads stdout. */
export type Sink = (line: string) => void
let sink: Sink = (line) => process.stdout.write(line + '\n')
export function setLogSink(next: Sink): void {
  sink = next
}

function emit(level: LogLevel, event: string, fields?: Fields): void {
  const line = JSON.stringify({ level, event: redact(event), ...(fields ? (redactValue(fields) as Fields) : {}) })
  sink(line)
}

/** `log.info('ingest.run.done', { tenantId, rows })` — an event code, then fields. Never a
 *  sentence with a value interpolated into it: the event code is what the perimeter test
 *  greps for, and the fields are what gets redacted key-by-key. */
export const log = {
  debug: (event: string, fields?: Fields) => emit('debug', event, fields),
  info: (event: string, fields?: Fields) => emit('info', event, fields),
  warn: (event: string, fields?: Fields) => emit('warn', event, fields),
  error: (event: string, fields?: Fields) => emit('error', event, fields),
} as const

/* ── Sentry (ADR-0017 §3 decision 14: server-only observability) ──────────────────────────────────────────────────
   An error report leaves the process, so it carries less than a log line: no cookie, no header, no request body, no
   query string, no user, no e-mail address, and every credential shape redacted wherever it sits. A `/r/<id>` path is a
   capability link (lib/report/link.ts) and is cut to `/r/[id]`. Structural: it walks whatever the SDK hands it and
   never needs the SDK's types (instrumentation.ts passes it as `beforeSend`). */
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const REPORT_PATH = /\/r\/[^/?#\s"']+/g

function scrubText(s: string): string {
  return redact(s).replace(EMAIL, '[email]').replace(REPORT_PATH, '/r/[id]')
}

function scrubDeep(v: unknown, depth = 0): unknown {
  if (depth > 8) return REDACTED
  if (typeof v === 'string') return scrubText(v)
  if (Array.isArray(v)) return v.map((x) => scrubDeep(x, depth + 1))
  if (v && typeof v === 'object') {
    const o: Fields = {}
    for (const [k, val] of Object.entries(v as Fields)) o[k] = SECRET_KEY.test(k) ? REDACTED : scrubDeep(val, depth + 1)
    return o
  }
  return v
}

/** Sentry's `beforeSend`: the event with everything above removed or redacted. Never throws; never returns null. */
export function redactEvent<E extends object>(event: E): E {
  const e = { ...event } as Fields
  delete e.user
  delete e.server_name
  const req = e.request as Fields | undefined
  if (req && typeof req === 'object') {
    const url = typeof req.url === 'string' ? req.url.split(/[?#]/)[0] : undefined
    e.request = { method: req.method, ...(url ? { url } : {}) }
  }
  if (Array.isArray(e.breadcrumbs)) e.breadcrumbs = []
  else if (e.breadcrumbs && typeof e.breadcrumbs === 'object') e.breadcrumbs = { values: [] }
  return scrubDeep(e) as E
}

/** An https Sentry ingest DSN (`https://<key>@o<org>.ingest[.<region>].sentry.io/<project>`), or null — instrumentation.ts
 *  starts Sentry only with one, so the SDK's transport can reach no other host. Pure. */
export function acceptedSentryDsn(raw: string | undefined): string | null {
  const dsn = (raw ?? '').trim()
  if (!dsn) return null
  try {
    const u = new URL(dsn)
    if (u.protocol !== 'https:' || !u.username || u.password || u.port || !/(^|\.)sentry\.io$/.test(u.hostname) || !/^\/\d+$/.test(u.pathname)) return null
    return dsn
  } catch {
    return null
  }
}
