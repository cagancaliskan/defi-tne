/* adapters/real/aws/credentials.ts — T&E reaches AWS through Vercel OIDC and never a static key; the local MinIO's
   public default pair only in the dev tier on loopback (Round 4 · Part 3 · Stage A, lane L7). */
import { afterEach, describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { setTransportForTests } from '@/adapters/shared/http'
import { assumeRoleRequest, awsCredentials, isMinioDev, parseAssumeRoleResponse, resetAwsCredentials, vercelOidcToken } from '@/adapters/real/aws/credentials'

const STS_OK = `<AssumeRoleWithWebIdentityResponse><AssumeRoleWithWebIdentityResult><Credentials>
  <AccessKeyId>ASIATESTTESTTEST0000</AccessKeyId><SecretAccessKey>secret/value</SecretAccessKey>
  <SessionToken>session+token</SessionToken><Expiration>2999-01-01T00:00:00Z</Expiration>
</Credentials></AssumeRoleWithWebIdentityResult></AssumeRoleWithWebIdentityResponse>`

afterEach(() => {
  setTransportForTests(null)
  resetAwsCredentials()
})

describe('MinIO in dev', () => {
  it('is admitted only in the dev tier on a loopback endpoint', () => {
    expect(isMinioDev({ APP_ENV: 'dev', S3_ENDPOINT: 'http://127.0.0.1:9000' })).toBe(true)
    expect(isMinioDev({ APP_ENV: 'dev', S3_ENDPOINT: 'http://localhost:9000' })).toBe(true)
    expect(isMinioDev({ APP_ENV: 'staging', S3_ENDPOINT: 'http://127.0.0.1:9000' })).toBe(false)
    expect(isMinioDev({ APP_ENV: 'dev', S3_ENDPOINT: 'https://minio.example.com' })).toBe(false)
    expect(isMinioDev({ APP_ENV: 'dev' })).toBe(false)
  })

  it('answers with the MinIO default pair and no network', async () => {
    setTransportForTests(async () => {
      throw new Error('no network for MinIO credentials')
    })
    const c = await awsCredentials({ APP_ENV: 'dev', S3_ENDPOINT: 'http://127.0.0.1:9000' })
    expect(c.source).toBe('minio_dev')
    expect(c.sessionToken).toBeUndefined()
  })
})

describe('Vercel OIDC → STS AssumeRoleWithWebIdentity', () => {
  it('builds the unsigned STS request for the role', () => {
    const r = assumeRoleRequest({ region: 'eu-central-1', roleArn: 'arn:aws:iam::000000000000:role/te-app', token: 'jwt' })
    expect(r.url).toBe('https://sts.eu-central-1.amazonaws.com/')
    expect(Object.fromEntries(r.body)).toEqual({ Action: 'AssumeRoleWithWebIdentity', Version: '2011-06-15', RoleArn: 'arn:aws:iam::000000000000:role/te-app', RoleSessionName: 'exchangeof-ai', WebIdentityToken: 'jwt', DurationSeconds: '900' })
  })

  it('parses the credentials and refuses an answer without them', () => {
    expect(parseAssumeRoleResponse(STS_OK)).toEqual({ accessKeyId: 'ASIATESTTESTTEST0000', secretAccessKey: 'secret/value', sessionToken: 'session+token', expiration: '2999-01-01T00:00:00Z' })
    expect(() => parseAssumeRoleResponse('<Error><Code>AccessDenied</Code></Error>')).toThrow(/no Credentials block/)
  })

  it('reads the token from the request context first, then VERCEL_OIDC_TOKEN', () => {
    expect(vercelOidcToken({ VERCEL_OIDC_TOKEN: ' env-token ' })).toBe('env-token')
    expect(vercelOidcToken({})).toBeNull()
    const key = Symbol.for('@vercel/request-context')
    ;(globalThis as Record<symbol, unknown>)[key] = { get: () => ({ headers: { 'x-vercel-oidc-token': 'header-token' } }) }
    try {
      expect(vercelOidcToken({ VERCEL_OIDC_TOKEN: 'env-token' })).toBe('header-token')
    } finally {
      delete (globalThis as Record<symbol, unknown>)[key]
    }
  })

  it('trades the token through the one network path, and caches until five minutes before expiry', async () => {
    const seen: { url: string; body: string }[] = []
    setTransportForTests(async (url, init) => {
      seen.push({ url, body: String(init.body) })
      return new Response(STS_OK, { status: 200, headers: { 'content-type': 'text/xml' } })
    })
    const env = { APP_ENV: 'staging', AWS_REGION: 'eu-central-1', AWS_ROLE_ARN: 'arn:aws:iam::000000000000:role/te-app', VERCEL_OIDC_TOKEN: 'jwt' }
    const c = await awsCredentials(env)
    expect(c).toMatchObject({ source: 'oidc', accessKeyId: 'ASIATESTTESTTEST0000', sessionToken: 'session+token' })
    await awsCredentials(env)
    expect(seen).toHaveLength(1)
    expect(seen[0]!.url).toBe('https://sts.eu-central-1.amazonaws.com/')
    expect(seen[0]!.body).toContain('Action=AssumeRoleWithWebIdentity')
  })

  it('refuses with no role or no token — never a static key', async () => {
    await expect(awsCredentials({ APP_ENV: 'production', AWS_REGION: 'eu-central-1' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(awsCredentials({ APP_ENV: 'production', AWS_REGION: 'eu-central-1', AWS_ROLE_ARN: 'arn:aws:iam::0:role/r', AWS_ACCESS_KEY_ID: 'AKIA…', AWS_SECRET_ACCESS_KEY: 'x' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
  })
})
