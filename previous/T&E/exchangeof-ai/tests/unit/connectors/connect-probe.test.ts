/* The connect decision reads an HONEST probe (Round 4 · Part 3 · Stage A, lane L10; Invariant 16 as amended by founder
   F5, pending): only a proved `writeCapable: false` is read-only; `true` and `'unknown'` are refused — except an admin
   key whose vendor T&E reaches only through a GET-only allowlist (`egressGuard: 'get_only_allowlist'`, set by the real
   Anthropic/OpenAI probes after checking adapters/shared/http.ts) AND the probe proved a read (`scopes` not empty). The mock's `sk-write-*` keeps being refused
   (tests/perimeter/inv-16-read-only-connectors.test.ts). */
import { describe, expect, it } from 'vitest'

import { getOnlyEgress } from '@/adapters/real/connectors/shared'
import type { ProbeResult } from '@/adapters/types'
import { decideConnect, isRequestPathKey, writeRefused } from '@/lib/actions/register/connect-core'

describe('writeRefused', () => {
  it.each([
    [{ writeCapable: false, scopes: [] }, false],
    [{ writeCapable: true, scopes: ['usage.read'] }, true],
    [{ writeCapable: 'unknown', scopes: ['usage.read'] }, true],
    [{ writeCapable: true, scopes: ['usage.read'], egressGuard: 'get_only_allowlist' }, false],
    // the exception is for an admin key that proved a read: not for one that read nothing, nor for an unrecognised key
    [{ writeCapable: true, scopes: [], egressGuard: 'get_only_allowlist' }, true],
    [{ writeCapable: 'unknown', scopes: ['usage.read'], egressGuard: 'get_only_allowlist' }, true],
    [{ writeCapable: 'unknown', scopes: [], egressGuard: 'get_only_allowlist' }, true],
  ] as const)('%o → refused %s', (probe, refused) => {
    expect(writeRefused(probe as unknown as Pick<ProbeResult, 'writeCapable' | 'egressGuard' | 'scopes'>)).toBe(refused)
  })

  it('the guard holds today for the two admin-key vendors and for nobody keyless', () => {
    expect(getOnlyEgress('anthropic')).toBe(true)
    expect(getOnlyEgress('openai')).toBe(true)
    expect(getOnlyEgress('azure')).toBe(false)
    expect(getOnlyEgress('aws')).toBe(false)
    expect(getOnlyEgress('gcp')).toBe(false)
  })
})

function harness(probe: ProbeResult) {
  const revoked: string[] = []
  const upserts: unknown[] = []
  return {
    revoked,
    upserts,
    deps: {
      prefixOf: (v: string) => v.slice(0, 9),
      putSecret: async () => {},
      probe: async () => probe,
      revokeSecret: async (n: string) => void revoked.push(n),
      recordRefusal: async () => 'refusal-1',
      openTmAlert: async () => {},
      upsertAccount: async (a: unknown) => {
        upserts.push(a)
        return 'account-1'
      },
    },
  }
}
const input = { tenantId: 't', provider: 'anthropic', externalAccountId: 'org-1', displayName: 'Anthropic', secretName: 'te/acme/anthropic_admin_api/x', adapter: 'anthropic_admin_api', credential: 'sk-ant-admin01-contract', readOnlyScopes: ['usage.read', 'cost.read'] }

describe('decideConnect with an honest probe', () => {
  it('an Anthropic admin key under the GET-only allowlist connects (F5), with the reads it proved', async () => {
    const h = harness({ scopes: ['usage.read', 'cost.read'], writeCapable: true, requestPathKey: false, scopesVerified: false, egressGuard: 'get_only_allowlist' })
    expect(await decideConnect(input, h.deps)).toEqual({ kind: 'connected', accountId: 'account-1', scopes: ['usage.read', 'cost.read'] })
    expect(h.revoked).toEqual([])
  })

  it('the same key without the guard is refused and its vault entry revoked', async () => {
    const h = harness({ scopes: ['usage.read', 'cost.read'], writeCapable: true, requestPathKey: false, scopesVerified: false })
    expect(await decideConnect(input, h.deps)).toMatchObject({ kind: 'refused', code: 'write_capable_credential' })
    expect(h.revoked).toEqual([input.secretName])
  })

  it('a key that reads nothing is stored nowhere, even under the guard: refused, revoked, recorded as write-capable', async () => {
    for (const writeCapable of ['unknown', true] as const) {
      const h = harness({ scopes: [], writeCapable, requestPathKey: false, scopesVerified: false, egressGuard: 'get_only_allowlist' })
      expect(await decideConnect(input, h.deps)).toMatchObject({ kind: 'refused', code: 'write_capable_credential' })
      expect(h.revoked).toEqual([input.secretName])
      expect(h.upserts).toEqual([])
    }
  })

  it('an unrecognised key (writeCapable "unknown") that does read something is still refused under the guard', async () => {
    const h = harness({ scopes: ['cost.read'], writeCapable: 'unknown', requestPathKey: false, scopesVerified: false, egressGuard: 'get_only_allowlist' })
    expect(await decideConnect(input, h.deps)).toMatchObject({ kind: 'refused', code: 'write_capable_credential' })
    expect(h.upserts).toEqual([])
  })

  it('a probe that names a request-path key (a service-account or session key that read nothing) is refused as such and discarded', async () => {
    const h = harness({ scopes: [], writeCapable: 'unknown', requestPathKey: true, scopesVerified: false, egressGuard: 'get_only_allowlist' })
    expect(await decideConnect(input, h.deps)).toMatchObject({ kind: 'refused', code: 'request_path_key' })
    expect(h.revoked).toEqual([input.secretName])
    expect(h.upserts).toEqual([])
  })

  it('the service-account prefix is a request-path key, refused before anything is stored', async () => {
    const h = harness({ scopes: [], writeCapable: false, requestPathKey: false, scopesVerified: false })
    expect(isRequestPathKey('sk-svcacct-abc')).toBe(true)
    expect(await decideConnect({ ...input, credential: 'sk-svcacct-abc' }, h.deps)).toMatchObject({ kind: 'refused', code: 'request_path_key' })
  })

  it('"unknown" is not read-only: refused without the guard', async () => {
    const h = harness({ scopes: ['usage.read'], writeCapable: 'unknown', requestPathKey: false, scopesVerified: false })
    expect(await decideConnect(input, h.deps)).toMatchObject({ kind: 'refused', code: 'write_capable_credential' })
  })

  it('the guard does not excuse a scope outside the read-only set', async () => {
    const h = harness({ scopes: ['usage.read', 'organization.admin'], writeCapable: true, requestPathKey: false, scopesVerified: false, egressGuard: 'get_only_allowlist' })
    expect(await decideConnect(input, h.deps)).toMatchObject({ kind: 'refused', code: 'over_scoped_credential' })
  })
})
