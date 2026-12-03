/* WHERE T&E'S OWN AWS CREDENTIALS COME FROM (Round 4 · Part 3 · Stage A, lane L7; plan "Storage/secrets/audit
   (AWS)": "AWS via Vercel OIDC (`AWS_ROLE_ARN`, never static keys)"; ADR-0017 §3 decision 9).

   There is no access key in any environment variable, ever. Two sources, and nothing else:

     · OIDC (staging, production, a Vercel preview): Vercel signs a short-lived identity token for the deployment
       (the `x-vercel-oidc-token` request header inside a function, `VERCEL_OIDC_TOKEN` in a build or a pulled dev env);
       STS `AssumeRoleWithWebIdentity` trades it for 15-minute credentials of `AWS_ROLE_ARN` — the role the founder's
       CloudFormation stack creates (F17), trusting only this Vercel team and project. Cached in the process until five
       minutes before they expire. STS's AssumeRoleWithWebIdentity is not itself signed: the token IS the proof.
     · MINIO (dev tier only, `S3_ENDPOINT` on a loopback address): the local MinIO of `docker compose --profile minio`
       answers to MinIO's own documented default root user. That pair is public, is not a credential to anything, and is
       accepted only when BOTH the tier is dev AND the endpoint is loopback — adapters/shared/http.ts refuses a loopback
       http endpoint outside dev anyway. (Orchestrator decision, pending the founder's line: no `S3_ACCESS_*` names
       exist, so a developer's MinIO needs no new variable and no key is ever written down.)

   STS goes through adapters/shared/http.ts (vendor `aws`: `sts.<region>.amazonaws.com`, `POST /`), like every other
   call. Never logs a token or a credential; the STS answer is parsed and dropped. */
import { AdapterNotBuiltError } from '@/adapters/errors'
import { vendorFetch, vendorHttpError } from '@/adapters/shared/http'
import { appEnv } from '@/lib/env/app-env'
import { SystemClock } from '@/lib/clock'
import type { AwsCredentials } from './sigv4'

type Env = Readonly<Record<string, string | undefined>>

export type CredentialSource = 'oidc' | 'minio_dev'

export interface ResolvedCredentials extends AwsCredentials {
  readonly source: CredentialSource
  /** Epoch ms after which the credentials must be refreshed; null for the MinIO pair. */
  readonly refreshAfterMs: number | null
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

/** The wall clock: STS expiry is AWS's clock, never the demo clock. */
const wall = new SystemClock()

/** True when `S3_ENDPOINT` names a loopback MinIO in the dev tier. */
export function isMinioDev(env: Env = process.env): boolean {
  const endpoint = (env.S3_ENDPOINT ?? '').trim()
  if (!endpoint || appEnv(env) !== 'dev') return false
  try {
    return LOOPBACK.has(new URL(endpoint).hostname)
  } catch {
    return false
  }
}

/* MinIO's documented default root user (min.io docs, "MINIO_ROOT_USER … defaults to minioadmin"). docker-compose.yml's
   `minio` service sets nothing, so the server answers to exactly this pair on 127.0.0.1 only. */
const MINIO_DEFAULT_USER = 'minioadmin'

/** The OIDC token Vercel gives this invocation, or null. Read the way `@vercel/functions` reads it, without the package:
 *  the request context's header first, then the environment. */
export function vercelOidcToken(env: Env = process.env): string | null {
  const ctx = (globalThis as Record<symbol, unknown>)[Symbol.for('@vercel/request-context')] as { get?: () => { headers?: Record<string, string | undefined> } | undefined } | undefined
  const fromHeader = ctx?.get?.()?.headers?.['x-vercel-oidc-token']
  const token = (fromHeader ?? env.VERCEL_OIDC_TOKEN ?? '').trim()
  return token || null
}

/** Build the STS AssumeRoleWithWebIdentity request (pure). */
export function assumeRoleRequest(args: { region: string; roleArn: string; token: string; sessionName?: string; durationSeconds?: number }): { url: string; body: URLSearchParams } {
  const body = new URLSearchParams({
    Action: 'AssumeRoleWithWebIdentity',
    Version: '2011-06-15',
    RoleArn: args.roleArn,
    RoleSessionName: args.sessionName ?? 'exchangeof-ai',
    WebIdentityToken: args.token,
    DurationSeconds: String(args.durationSeconds ?? 900),
  })
  return { url: `https://sts.${args.region}.amazonaws.com/`, body }
}

const tag = (xml: string, name: string): string | null => {
  const m = new RegExp(`<${name}>([^<]+)</${name}>`).exec(xml)
  return m ? m[1]!.trim() : null
}

/** Parse STS's XML answer into credentials (pure). Throws without echoing the body. */
export function parseAssumeRoleResponse(xml: string): { accessKeyId: string; secretAccessKey: string; sessionToken: string; expiration: string } {
  const accessKeyId = tag(xml, 'AccessKeyId')
  const secretAccessKey = tag(xml, 'SecretAccessKey')
  const sessionToken = tag(xml, 'SessionToken')
  const expiration = tag(xml, 'Expiration')
  if (!accessKeyId || !secretAccessKey || !sessionToken || !expiration) throw new Error('aws sts: the AssumeRoleWithWebIdentity answer has no Credentials block')
  return { accessKeyId, secretAccessKey, sessionToken, expiration }
}

let cached: ResolvedCredentials | null = null

/** Drop the cached STS credentials (tests; a rotation). */
export function resetAwsCredentials(): void {
  cached = null
}

/** T&E's own AWS credentials for this process. */
export async function awsCredentials(env: Env = process.env): Promise<ResolvedCredentials> {
  if (isMinioDev(env)) return { accessKeyId: MINIO_DEFAULT_USER, secretAccessKey: MINIO_DEFAULT_USER, source: 'minio_dev', refreshAfterMs: null }
  const nowMs = wall.now().getTime()
  if (cached && cached.refreshAfterMs !== null && nowMs < cached.refreshAfterMs) return cached
  const roleArn = (env.AWS_ROLE_ARN ?? '').trim()
  const region = (env.AWS_REGION ?? '').trim()
  if (!roleArn || !region) throw new AdapterNotBuiltError('AWS_ROLE_ARN', 'unset (T&E reaches AWS only through the OIDC role; F17)')
  const token = vercelOidcToken(env)
  if (!token) throw new AdapterNotBuiltError('AWS_ROLE_ARN', 'no Vercel OIDC token in this process (deployments and `vercel env pull` provide one)')
  const req = assumeRoleRequest({ region, roleArn, token })
  const res = await vendorFetch({ vendor: 'aws', method: 'POST', url: req.url, body: req.body, headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/xml' } })
  if (res.status !== 200) throw vendorHttpError('aws', res)
  const c = parseAssumeRoleResponse(res.text())
  const expiresMs = Date.parse(c.expiration)
  cached = {
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secretAccessKey,
    sessionToken: c.sessionToken,
    source: 'oidc',
    refreshAfterMs: Number.isFinite(expiresMs) ? expiresMs - 5 * 60_000 : nowMs + 5 * 60_000,
  }
  return cached
}

/** The wall clock's now, for signing. */
export function signingNow(): Date {
  return wall.now()
}
