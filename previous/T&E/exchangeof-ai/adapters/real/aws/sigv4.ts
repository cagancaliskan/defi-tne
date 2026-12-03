/* AWS SIGNATURE VERSION 4 (Round 4 · Part 3 · Stage A, lane L7; plan "Storage/secrets/audit (AWS)").

   S3, KMS and STS all take a request signed with SigV4. The SDK would bring a dependency tree for three calls; the
   algorithm is small, public and has a published test suite, so it lives here — pure, no network, no clock of its own
   (the caller hands the instant: a protocol timestamp AWS checks against its own clock within 15 minutes, which is why
   the callers pass the WALL clock, `new SystemClock().now()`, and never the demo clock).

   What is signed: `host`, `content-type` when present, and every `x-amz-*` header (the date, the content hash, the
   session token, the checksum, the encryption and Object Lock headers) — so none of them can be changed in flight.
   S3 signs its path with each segment encoded ONCE; every other service encodes it twice (the AWS rule).

   Never logs; the secret access key is used to derive the signing key and dropped. tests/unit/uploads/sigv4.test.ts
   holds the algorithm to the AWS suite's `get-vanilla` and `get-vanilla-query-order-key-case` vectors. */
import { createHash, createHmac } from 'node:crypto'

export interface AwsCredentials {
  readonly accessKeyId: string
  readonly secretAccessKey: string
  readonly sessionToken?: string
}

export interface SignInput {
  method: string
  url: string
  /** Headers to send (any case). `host` is added from the URL when absent. */
  headers: Record<string, string>
  /** The payload's sha256 hex, or `UNSIGNED-PAYLOAD`. Empty body: sha256 of nothing. */
  payloadSha256: string
  region: string
  service: string
  credentials: AwsCredentials
  /** The signing instant. */
  now: Date
  /** Send the payload hash as `x-amz-content-sha256` (S3 requires it). */
  contentSha256Header?: boolean
}

export const EMPTY_SHA256 = createHash('sha256').update('').digest('hex')

export function sha256Hex(data: Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex')
}

const hmac = (key: Buffer | string, data: string): Buffer => createHmac('sha256', key).update(data, 'utf8').digest()

/** RFC 3986 encoding as AWS spells it: everything but A–Z a–z 0–9 - . _ ~ is %XX, upper case. */
export function uriEncode(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
}

function canonicalUri(pathname: string, service: string): string {
  if (pathname === '' || pathname === '/') return '/'
  // `URL.pathname` is already percent-encoded once; decode each segment and encode it the AWS way.
  const segments = pathname.split('/').map((seg) => {
    let raw: string
    try {
      raw = decodeURIComponent(seg)
    } catch {
      raw = seg
    }
    const once = uriEncode(raw)
    return service === 's3' ? once : uriEncode(once)
  })
  return segments.join('/')
}

function canonicalQuery(params: URLSearchParams): string {
  const pairs = [...params.entries()].map(([k, v]) => [uriEncode(k), uriEncode(v)] as const)
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
  return pairs.map(([k, v]) => `${k}=${v}`).join('&')
}

/** `20150830T123600Z` and `20150830`. */
export function amzDates(now: Date): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  return { amzDate: iso, dateStamp: iso.slice(0, 8) }
}

/** The headers to send: the caller's, plus `x-amz-date`, the session token, the content hash (S3) and `Authorization`. */
export function signRequest(input: SignInput): Record<string, string> {
  const u = new URL(input.url)
  const { amzDate, dateStamp } = amzDates(input.now)
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(input.headers)) out[k.toLowerCase()] = v
  out.host ??= u.host
  out['x-amz-date'] = amzDate
  if (input.credentials.sessionToken) out['x-amz-security-token'] = input.credentials.sessionToken
  if (input.contentSha256Header) out['x-amz-content-sha256'] = input.payloadSha256

  const signed = Object.keys(out)
    .filter((k) => k === 'host' || k === 'content-type' || k === 'content-md5' || k.startsWith('x-amz-'))
    .sort()
  const canonicalHeaders = signed.map((k) => `${k}:${out[k]!.trim().replace(/\s+/g, ' ')}\n`).join('')
  const signedHeaders = signed.join(';')
  const canonicalRequest = [input.method.toUpperCase(), canonicalUri(u.pathname, input.service), canonicalQuery(u.searchParams), canonicalHeaders, signedHeaders, input.payloadSha256].join('\n')
  const scope = `${dateStamp}/${input.region}/${input.service}/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n')
  const kDate = hmac(`AWS4${input.credentials.secretAccessKey}`, dateStamp)
  const kSigning = hmac(hmac(hmac(kDate, input.region), input.service), 'aws4_request')
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex')
  out.authorization = `AWS4-HMAC-SHA256 Credential=${input.credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  // `host` is set by fetch from the URL; sending it explicitly is refused by undici.
  delete out.host
  return out
}
