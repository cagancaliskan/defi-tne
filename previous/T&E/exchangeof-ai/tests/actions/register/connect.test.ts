/* The connect flow's decision (lib/actions/register/connect-core.ts), with the vault, the
   probe and the database injected — PRD §2.2, §2.9; 16 §10.3; 08 §2.2; Invariants 1 and 16.

   What these pin is the corpus's ORDER: a request-path key is refused before anything is
   stored, and what survives any refusal is a prefix and a refusal row — never the value. */
import { describe, expect, it } from 'vitest'

import type { ProbeResult } from '@/adapters/types'
import { secretPrefix } from '@/adapters/mock/rules'
import { decideConnect, isRequestPathKey, REQUEST_PATH_PREFIXES, type ConnectDeps, type ConnectInput } from '@/lib/actions/register/connect-core'

const READ_ONLY = ['api.usage.read', 'api.costs.read'] as const

function harness(probe: ProbeResult | Error) {
  const calls: string[] = []
  const stored = new Map<string, string>()
  const refusals: { reason: string; prefix: string | null; detail: Record<string, unknown> }[] = []
  const alerts: { refusalId: string; prefix: string }[] = []
  const accounts: string[][] = []
  const deps: ConnectDeps = {
    prefixOf: (v) => secretPrefix(v),
    putSecret: async (name, value) => {
      calls.push(`put:${name}`)
      stored.set(name, value)
    },
    probe: async (name) => {
      calls.push(`probe:${name}`)
      if (probe instanceof Error) throw probe
      return probe
    },
    revokeSecret: async (name) => {
      calls.push(`revoke:${name}`)
      stored.delete(name)
    },
    recordRefusal: async (r) => {
      calls.push(`refusal:${r.reason}`)
      refusals.push(r)
      return `ref-${refusals.length}`
    },
    openTmAlert: async (a) => {
      calls.push('tm_alert')
      alerts.push(a)
    },
    upsertAccount: async ({ scopes }) => {
      calls.push('account')
      accounts.push(scopes)
      return 'acct-1'
    },
  }
  return { deps, calls, stored, refusals, alerts, accounts }
}

const input = (credential: string): ConnectInput => ({
  tenantId: 't-1',
  provider: 'openai',
  externalAccountId: 'org-northwind',
  displayName: 'Northwind OpenAI org',
  secretName: 'te/northwind/openai_admin_api',
  adapter: 'openai_admin_api',
  credential,
  readOnlyScopes: READ_ONLY,
})

const readOnlyProbe: ProbeResult = { scopes: [...READ_ONLY], writeCapable: false, requestPathKey: false } as ProbeResult

describe('request-path keys (05 §2.9; 16 §10.3; 08 §2.2)', () => {
  it('recognises the inference-key prefixes and not the admin key we ask for', () => {
    expect(REQUEST_PATH_PREFIXES).toContain('sk-ant-api03-')
    expect(isRequestPathKey('sk-ant-api03-AbCdEf0123456789')).toBe(true)
    expect(isRequestPathKey('  sk-proj-0123456789abcdef')).toBe(true)
    expect(isRequestPathKey('sk-ant-admin01-0123456789abcdef')).toBe(false)
  })

  it('is refused BEFORE the vault is touched, with a TM alert, and only the prefix survives', async () => {
    const h = harness(readOnlyProbe)
    const secret = 'sk-ant-api03-SECRETVALUE-with-dashes-0123456789'
    const out = await decideConnect(input(secret), h.deps)
    expect(out.kind).toBe('refused')
    if (out.kind !== 'refused') return
    expect(out.code).toBe('request_path_key')
    expect(h.calls).toEqual(['refusal:request_path_key', 'tm_alert'])
    expect(h.stored.size).toBe(0)
    expect(out.prefix).toBe('sk-ant-api03-')
    // Nothing that leaves the decision carries the value: not the refusal row, not the alert, not the outcome.
    const everything = JSON.stringify({ out, refusals: h.refusals, alerts: h.alerts })
    expect(everything).not.toContain('SECRETVALUE')
    expect(h.refusals[0].detail).toMatchObject({ discarded: true, stored: false })
  })

  it('a probe that detects a request-path key the prefix list missed revokes and refuses the same way', async () => {
    const h = harness({ scopes: [], writeCapable: false, requestPathKey: true, scopesVerified: true } as ProbeResult)
    const out = await decideConnect(input('xk-unknown-vendor-key-0123456789'), h.deps)
    expect(out).toMatchObject({ kind: 'refused', code: 'request_path_key' })
    expect(h.calls).toEqual(['put:te/northwind/openai_admin_api', 'probe:te/northwind/openai_admin_api', 'revoke:te/northwind/openai_admin_api', 'refusal:request_path_key', 'tm_alert'])
    expect(h.stored.size).toBe(0)
  })
})

describe('write-capable and over-scoped credentials (Invariant 16; PRD §2.2.1)', () => {
  it('a write-capable credential is revoked and refused naming the narrower read-only role', async () => {
    const h = harness({ scopes: ['api.usage.read', 'api.costs.read', 'api.keys.write'], writeCapable: true, requestPathKey: false } as ProbeResult)
    const out = await decideConnect(input('sk-admin-write-0123456789'), h.deps)
    expect(out).toMatchObject({ kind: 'refused', code: 'write_capable_credential', prefix: null })
    if (out.kind === 'refused') expect([...out.narrower]).toEqual([...READ_ONLY])
    expect(h.stored.size).toBe(0)
    expect(h.accounts).toHaveLength(0)
    expect(h.alerts).toHaveLength(0)
  })

  it('a read-only credential with scopes beyond the adapter’s set is refused as over-scoped', async () => {
    const h = harness({ scopes: ['api.usage.read', 'api.costs.read', 'api.projects.read'], writeCapable: false, requestPathKey: false } as ProbeResult)
    const out = await decideConnect(input('sk-admin-read-plus-0123456789'), h.deps)
    expect(out).toMatchObject({ kind: 'refused', code: 'over_scoped_credential' })
    expect(h.refusals[0].detail).toMatchObject({ extra: ['api.projects.read'] })
    expect(h.stored.size).toBe(0)
  })

  it('a failing probe never leaves the secret behind', async () => {
    const h = harness(new Error('probe unreachable'))
    await expect(decideConnect(input('sk-admin-read-0123456789'), h.deps)).rejects.toThrow('probe unreachable')
    expect(h.stored.size).toBe(0)
  })
})

describe('the read-only credential', () => {
  it('creates the account with the granted scopes and keeps the value in the vault only', async () => {
    const h = harness(readOnlyProbe)
    const out = await decideConnect(input('sk-admin-read-0123456789'), h.deps)
    expect(out).toEqual({ kind: 'connected', accountId: 'acct-1', scopes: [...READ_ONLY] })
    expect(h.calls).toEqual(['put:te/northwind/openai_admin_api', 'probe:te/northwind/openai_admin_api', 'account'])
    expect(h.refusals).toHaveLength(0)
  })
})

/* SECURITY-R1 SEC-047 — a rotation writes its own vault entry; the pointer moves only after the
   probe passes, and only then is the old entry revoked. A refused rotation leaves the live one. */
describe('rotation (SEC-047)', () => {
  const LIVE = 'te/northwind/openai_admin_api/1b4e28ba-2fa1-11d2-883f-0016d3cca427'
  const NEXT = 'te/northwind/openai_admin_api/6fa459ea-ee8a-3ca4-894e-db77e160355e'
  const rotation = (credential: string): ConnectInput => ({ ...input(credential), secretName: NEXT })

  it('a passed probe moves the pointer, then revokes the entry it replaced', async () => {
    const h = harness(readOnlyProbe)
    h.stored.set(LIVE, 'the-live-credential')
    h.deps.upsertAccount = async () => {
      h.calls.push('account')
      return { accountId: 'acct-1', replacedSecretName: LIVE }
    }
    const out = await decideConnect(rotation('sk-admin-read-0123456789'), h.deps)
    expect(out).toMatchObject({ kind: 'connected', accountId: 'acct-1' })
    expect(h.calls).toEqual([`put:${NEXT}`, `probe:${NEXT}`, 'account', `revoke:${LIVE}`])
    expect(h.stored.has(NEXT)).toBe(true)
    expect(h.stored.has(LIVE)).toBe(false)
  })

  it('a refused rotation revokes only its own attempt: the live credential is untouched', async () => {
    const h = harness({ scopes: [...READ_ONLY, 'api.admin.write'], writeCapable: true, requestPathKey: false } as ProbeResult)
    h.stored.set(LIVE, 'the-live-credential')
    const out = await decideConnect(rotation('sk-admin-write-0123456789'), h.deps)
    expect(out).toMatchObject({ kind: 'refused', code: 'write_capable_credential' })
    expect(h.stored.get(LIVE)).toBe('the-live-credential')
    expect(h.stored.has(NEXT)).toBe(false)
    expect(h.calls).not.toContain(`revoke:${LIVE}`)
    expect(h.accounts).toHaveLength(0)
  })

  it('a first connect (nothing replaced) revokes nothing', async () => {
    const h = harness(readOnlyProbe)
    h.deps.upsertAccount = async () => ({ accountId: 'acct-1', replacedSecretName: null })
    await decideConnect(rotation('sk-admin-read-0123456789'), h.deps)
    expect(h.calls.filter((c) => c.startsWith('revoke:'))).toEqual([])
  })
})
