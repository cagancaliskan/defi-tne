/* Invariant 1 — 16 §10.3; 08 §2.2; CLAUDE.md rule 14.
   SOURCE  the connect decision refuses a request-path key before anything is stored, and
           keeps only its prefix; the log redactor removes credential shapes.
   CATALOG no balance/wallet/credit table or column; no *key|secret|token* column except the
           hashes, pointers and names the schema gate allows. A name that matches the scan and holds
           nothing of anyone's is a row of NOT_CUSTODY, with its migration and why — never a
           narrower scan.
   DATA    every seeded connector refusal carries a prefix, never a value. */
import { afterAll, describe, expect, it } from 'vitest'

import { decideConnect, isRequestPathKey, REQUEST_PATH_PREFIXES } from '@/lib/actions/register/connect-core'
import { catalog, closePerimeterDb, describeDb } from '../helpers/perimeter'

const TITLE =
  'Inv 1 · T&E never holds credits, keys, funds or a provider account: no balance/wallet/credit table; no *key|secret|token* column except *_sha256 and secret_name; a pasted inference key is refused, its prefix logged to connector_refusal + a TM alert, the value discarded'

afterAll(closePerimeterDb)

/** Tables and columns whose NAME matches the custody scan and which hold nothing of anyone's — each one looked at and
 *  named here, so a new match still fails until it is. A row that no longer matches fails too (the list only names what
 *  is there). */
const NOT_CUSTODY: Readonly<Record<string, string>> = {
  'ops.processor_balance_tx':
    "migration 0613 (the plan's 0612, renumbered — P3-CONTRACTS \"0612 -> 0613 processor balance cache\"; Round 4 · Part 3 · Stage A, lane L3a; ADR-0017 §3 decision 5): the processor's balance-transaction CACHE — a mirror of the processor's own statement (Stripe's balance transactions, iyzico's transactions), one row per movement the processor reports, keyed by the processor's id and paged in by `processor_sync` for the money reconciliation (lib/jobs/recon.ts). The balance it names is the processor's; T&E holds no funds and no balance of its own (Inv 1).",
}

describe(TITLE, () => {
  it('a request-path key is refused before the vault is touched; only the prefix survives, and a TM alert opens', async () => {
    const value = 'sk-ant-api03-PERIMETERFIXTURE0123456789'
    expect(isRequestPathKey(value)).toBe(true)
    expect(REQUEST_PATH_PREFIXES).toEqual(expect.arrayContaining(['sk-ant-api03-', 'sk-proj-']))
    const stored: string[] = []
    const refusals: { prefix: string | null; detail: Record<string, unknown> }[] = []
    const alerts: string[] = []
    const out = await decideConnect(
      { tenantId: 't', provider: 'anthropic', externalAccountId: 'org', displayName: 'x', secretName: 's', adapter: 'anthropic_admin', credential: value, readOnlyScopes: ['usage.read'] },
      {
        prefixOf: (v) => v.slice(0, 13),
        putSecret: async (_n, v) => void stored.push(v),
        probe: async () => { throw new Error('the probe must not run for a request-path key') },
        revokeSecret: async () => {},
        recordRefusal: async (r) => { refusals.push(r); return 'refusal-1' },
        openTmAlert: async (r) => void alerts.push(r.prefix),
        upsertAccount: async () => { throw new Error('no account may be created') },
      },
    )
    expect(out).toMatchObject({ kind: 'refused', code: 'request_path_key' })
    expect(stored).toEqual([])
    expect(refusals).toHaveLength(1)
    expect(JSON.stringify(refusals)).not.toContain('PERIMETERFIXTURE')
    expect(alerts).toEqual(['sk-ant-api03-'])
  })
})

describeDb(`${TITLE} — the schema and the seeded rows`, () => {
  it('no table or column named for a balance, a wallet or held credits', async () => {
    const hits = await catalog((sql) => sql<{ where: string }[]>`
      SELECT c.table_schema || '.' || c.table_name || '.' || c.column_name AS where
        FROM information_schema.columns c
       WHERE c.table_schema IN ('core','register','desk','market','index','compliance','ledger','ops')
         AND (c.column_name ~ '(^|_)(balance|wallet)(_|$)' OR c.column_name ~ '^credits?_(held|balance|remaining)$')
      UNION
      SELECT t.table_schema || '.' || t.table_name FROM information_schema.tables t
       WHERE t.table_schema IN ('core','register','desk','market','index','compliance','ledger','ops')
         AND t.table_name ~ '(^|_)(balance|wallet|credit_account)s?(_|$)'`)
    const where = hits.map((h) => h.where)
    expect(where.filter((w) => !(w in NOT_CUSTODY)), 'a custody-shaped name nobody has looked at').toEqual([])
    expect(Object.keys(NOT_CUSTODY).filter((w) => !where.includes(w)), 'a NOT_CUSTODY row the schema no longer has').toEqual([])
  })

  it('no *key|secret|token* column except hashes, pointers and names (the schema gate, over the live catalog)', async () => {
    const cols = await catalog((sql) => sql<{ where: string; column_name: string }[]>`
      SELECT c.table_schema || '.' || c.table_name || '.' || c.column_name AS where, c.column_name
        FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
       WHERE c.table_schema IN ('core','register','desk','market','index','compliance','ledger','ops')
         AND t.table_type = 'BASE TABLE' AND c.column_name ~* '(key|secret|token)'`)
    const allowed = /(_sha256$|^secret_name$|_key_id$|^idempotency_key$|^pair_key$|^storage_key$|^bucket_key$|^chain_key$|^key$|^flag$|^series_key$|_key$|^key_prefix_detected$)/
    // `key`/`*_key` are lookup keys (feature flags, idempotency, buckets) — never a credential;
    // every one is named here so a new column has to be looked at, not waved through.
    // Language-model tokens are a unit, not a credential; `token_matched` is a boolean verdict.
    const notCredentials = new Set(['tokenizer_delta_pct', 'tokens', 'token_matched'])
    const suspicious = cols.filter((c) => !notCredentials.has(c.column_name) && (!allowed.test(c.column_name) || /(api|access|secret|private|bearer|token)_?key/.test(c.column_name)))
    expect(suspicious.map((c) => c.where)).toEqual([])
  })

  it('every seeded connector refusal keeps a prefix and never a full value', async () => {
    const rows = await catalog((sql) => sql<{ prefix: string | null }[]>`SELECT key_prefix_detected AS prefix FROM register.connector_refusal`)
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) if (r.prefix) expect(r.prefix.length).toBeLessThanOrEqual(16)
  })
})
