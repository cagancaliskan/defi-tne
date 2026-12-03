/* Invariant 16 — 16 §10.1–10.3; 08 §2.2.
   CATALOG `read_only_scopes` CHECK on register.provider_account.
   PROBE   a write scope on a provider account is refused by name.
   SOURCE  the mock probe classifies `sk-write-*` as write-capable and `sk-ant-api03-*` /
           `sk-proj-*` as request-path keys; the connect decision refuses both. */
import { afterAll, describe, expect, it } from 'vitest'

import { decideConnect } from '@/lib/actions/register/connect-core'
import { closePerimeterDb, code, constraintNames, describeDb, probe, refusal, repoFiles } from '../helpers/perimeter'

const TITLE = 'Inv 16 · read_only_scopes CHECK on provider_account; mock probe refuses sk-write-* (write-capable) and sk-ant-api03-*/sk-proj-* (request-path keys)'

afterAll(closePerimeterDb)

function deps(probe: { writeCapable: boolean; requestPathKey: boolean; scopes: string[] }) {
  const revoked: string[] = []
  return {
    revoked,
    d: {
      prefixOf: (v: string) => v.slice(0, 9),
      putSecret: async () => {},
      probe: async () => ({ ...probe, earliestAvailable: null }) as never,
      revokeSecret: async (n: string) => void revoked.push(n),
      recordRefusal: async () => 'r',
      openTmAlert: async () => {},
      upsertAccount: async () => { throw new Error('must not connect') },
    },
  }
}
const input = (credential: string) => ({ tenantId: 't', provider: 'openai', externalAccountId: 'o', displayName: 'd', secretName: 's', adapter: 'openai_admin', credential, readOnlyScopes: ['api.usage.read'] })

describe(TITLE, () => {
  it('the mock probe names both key shapes', () => {
    const src = repoFiles(['adapters/mock']).map((f) => code(f)).join('\n')
    expect(src).toMatch(/sk-write-/)
    expect(src).toMatch(/sk-ant-api03-|sk-proj-/)
  })

  it('a write-capable credential is refused and its secret revoked; so is a request-path key the probe catches', async () => {
    const w = deps({ writeCapable: true, requestPathKey: false, scopes: ['api.usage.read', 'write'] })
    expect(await decideConnect(input('sk-write-0123'), w.d)).toMatchObject({ kind: 'refused', code: 'write_capable_credential' })
    expect(w.revoked).toEqual(['s'])
    const p = deps({ writeCapable: false, requestPathKey: true, scopes: [] })
    expect(await decideConnect(input('opaque-admin-looking-value'), p.d)).toMatchObject({ kind: 'refused', code: 'request_path_key' })
    expect(p.revoked).toEqual(['s'])
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('the CHECK exists and refuses a write scope', async () => {
    expect(await constraintNames('register.provider_account')).toContain('read_only_scopes')
    const r = await probe(async (tx) => {
      const [a] = await tx<{ id: string }[]>`SELECT id::text FROM register.provider_account LIMIT 1`
      return refusal(tx, (sp) => sp`UPDATE register.provider_account SET granted_scopes = ARRAY['write'] WHERE id = ${a.id}::uuid`)
    })
    expect(r?.constraint).toBe('read_only_scopes')
  })
})
