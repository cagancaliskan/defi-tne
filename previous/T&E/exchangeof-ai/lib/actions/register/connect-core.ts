/* The connect flow's decision, with its effects injected so the refusals are testable
   without a vault or a database (P5-A brief §1; PRD §2.2, §2.9; Invariants 1 and 16).

   Order matters, and it is the corpus's order:

     1. A REQUEST-PATH (inference) key is recognised by its prefix BEFORE anything is stored.
        "We never accept a request-path inference key. If the customer pastes one, we detect
        the prefix, refuse, and delete it without storing" (05 §2.9). What survives is the
        prefix (16 §10.4), a `connector_refusal` row and a transaction-monitoring alert —
        pasting one is a fraud signal (08 §2.2).
     2. Anything else is put in the vault under the connect flow's secret NAME and PROBED
        (`ProviderConnector.probeScopes`). The value never leaves the vault.
     3. A write-capable credential, or a scope set wider than the adapter's read-only one, is
        refused with the narrower role named, and the vault entry is revoked (its material
        emptied). "Refuse it at the UI and tell them exactly which narrower role to create"
        (05 §2.2).
     4. A read-only probe creates (or re-points) the `provider_account`: a secret NAME, the
        granted scopes, the probe result — never a credential column (`lint:schema`).
     5. Only THEN is the entry the account used to point at revoked (SECURITY-R1 SEC-047). Each
        attempt writes its own vault entry (`te/<slug>/<adapter>/<uuid>`, adapters/mock/rules.ts),
        so a refused rotation in steps 1–3 revokes only its own attempt and the live
        credential keeps working; a passed one moves the pointer, and the old entry goes. */
import type { ProbeResult } from '@/adapters/types'

/** Request-path key prefixes (16 §10.3; the mock's `REQUEST_PATH` rule). Admin keys
 *  (`sk-ant-admin…`) are NOT on this list: they are the read-only surface we ask for. */
export const REQUEST_PATH_PREFIXES = ['sk-ant-api03-', 'sk-proj-', 'sk-svcacct-'] as const

export function isRequestPathKey(value: string): boolean {
  const v = value.trim()
  return REQUEST_PATH_PREFIXES.some((p) => v.startsWith(p))
}

export type ConnectInput = {
  tenantId: string
  provider: string
  externalAccountId: string
  displayName: string
  secretName: string
  adapter: string
  /** The pasted value. Handed to `putSecret` or to `prefixOf`, and to nothing else. */
  credential: string
  readOnlyScopes: readonly string[]
}

export type ConnectDeps = {
  prefixOf: (value: string) => string
  putSecret: (name: string, value: string) => Promise<void>
  probe: (secretName: string) => Promise<ProbeResult>
  revokeSecret: (name: string) => Promise<void>
  recordRefusal: (r: { reason: 'request_path_key' | 'write_capable' | 'over_scoped'; prefix: string | null; detail: Record<string, unknown> }) => Promise<string>
  openTmAlert: (r: { refusalId: string; prefix: string }) => Promise<void>
  /** Creates or re-points the account. May answer the secret name the account pointed at
   *  before (a rotation), which is revoked once the pointer has moved. */
  upsertAccount: (a: { scopes: string[]; probe: ProbeResult }) => Promise<string | { accountId: string; replacedSecretName: string | null }>
}

export type ConnectOutcome =
  | { kind: 'connected'; accountId: string; scopes: string[] }
  | { kind: 'refused'; code: 'request_path_key' | 'write_capable_credential' | 'over_scoped_credential'; refusalId: string; prefix: string | null; narrower: readonly string[] }

/** A credential the connect flow must refuse as write-capable: anything but a proved `false`, unless the vendor is
 *  reachable only through a GET-only allowlist (F5). The exception is narrow: the probe must have recognised an ADMIN
 *  key (`writeCapable === true`, the admin prefix) AND proved at least one read (`scopes` not empty). A key that reads
 *  nothing (an OpenAI service-account or legacy user key, an Anthropic session key) is not "an admin key we reach
 *  read-only"; it is some other credential and is refused and discarded. Pure. */
export function writeRefused(probe: Pick<ProbeResult, 'writeCapable' | 'egressGuard' | 'scopes'>): boolean {
  if (probe.writeCapable === false) return false
  if (probe.egressGuard === 'get_only_allowlist' && probe.writeCapable === true && probe.scopes.length > 0) return false
  return true
}

export async function decideConnect(input: ConnectInput, deps: ConnectDeps): Promise<ConnectOutcome> {
  if (isRequestPathKey(input.credential)) {
    const prefix = deps.prefixOf(input.credential)
    const refusalId = await deps.recordRefusal({ reason: 'request_path_key', prefix, detail: { provider: input.provider, discarded: true, stored: false } })
    await deps.openTmAlert({ refusalId, prefix })
    return { kind: 'refused', code: 'request_path_key', refusalId, prefix, narrower: input.readOnlyScopes }
  }

  await deps.putSecret(input.secretName, input.credential)
  let probe: ProbeResult
  try {
    probe = await deps.probe(input.secretName)
  } catch (e) {
    await deps.revokeSecret(input.secretName)
    throw e
  }

  if (probe.requestPathKey) {
    // The prefix check is the first line; the probe is the second. Either way nothing is kept.
    await deps.revokeSecret(input.secretName)
    const prefix = deps.prefixOf(input.credential)
    const refusalId = await deps.recordRefusal({ reason: 'request_path_key', prefix, detail: { provider: input.provider, discarded: true } })
    await deps.openTmAlert({ refusalId, prefix })
    return { kind: 'refused', code: 'request_path_key', refusalId, prefix, narrower: input.readOnlyScopes }
  }

  // Honest probes (Round 4 · Part 3, lane L10): a real probe answers `true`, `false` or `'unknown'`, and only a proved
  // `false` is read-only. The one exception is founder F5 (pending): an Anthropic/OpenAI ADMIN key is write-capable by
  // the vendor's design, and is accepted only because T&E reaches that vendor through a GET-only allowlist on usage and
  // cost paths (adapters/shared/http.ts) — the probe says so in `egressGuard`, after checking the allowlist itself.
  if (writeRefused(probe)) {
    await deps.revokeSecret(input.secretName)
    const refusalId = await deps.recordRefusal({ reason: 'write_capable', prefix: null, detail: { provider: input.provider, narrower: [...input.readOnlyScopes] } })
    return { kind: 'refused', code: 'write_capable_credential', refusalId, prefix: null, narrower: input.readOnlyScopes }
  }

  const extra = probe.scopes.filter((s) => !input.readOnlyScopes.includes(s))
  if (extra.length > 0) {
    await deps.revokeSecret(input.secretName)
    const refusalId = await deps.recordRefusal({ reason: 'over_scoped', prefix: null, detail: { provider: input.provider, extra, narrower: [...input.readOnlyScopes] } })
    return { kind: 'refused', code: 'over_scoped_credential', refusalId, prefix: null, narrower: input.readOnlyScopes }
  }

  const upserted = await deps.upsertAccount({ scopes: probe.scopes, probe })
  const { accountId, replacedSecretName } = typeof upserted === 'string' ? { accountId: upserted, replacedSecretName: null } : upserted
  // The pointer has moved; the entry it replaced is revoked now, never before (SEC-047).
  if (replacedSecretName && replacedSecretName !== input.secretName) await deps.revokeSecret(replacedSecretName)
  return { kind: 'connected', accountId, scopes: probe.scopes }
}
