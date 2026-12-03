/* Invariant 23 — integrity.md §1.14; 05 §4.4; ADR-04 (a double collect collects once).
   SOURCE  every mutating Server Action module takes a client idempotencyKey; the transfers
           operation wrapper replays the stored response for 24 hours.
   CATALOG ops.idempotency_key stores the response and its sha256, with an expiry; payment events
           and journal entries are UNIQUE on their idempotency key.
   PROBE   a second payment event with the same idempotency key is refused (23505). */
import { afterAll, describe, expect, it } from 'vitest'

import { catalog, closePerimeterDb, code, constraintNames, describeDb, probe, read, refusal, repoFiles } from '../helpers/perimeter'

const TITLE = 'Inv 23 · Idempotency: every mutating action takes a client key; ops.idempotency_key(key, response_sha256) replays the stored response for 24h (tested with a double settlement.collect)'

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('every "use server" action module takes an idempotencyKey, itself or through a guard that requires one', () => {
    const exempt = new Set(['lib/actions/auth/sign-out.ts'])
    const enforcing = new Set(repoFiles(['lib/actions']).filter((f) => /guard\.ts$|form\.ts$|run\.ts$/.test(f) && /idempotencyKey/.test(code(f))))
    const missing = repoFiles(['lib/actions'])
      .filter((f) => /^\s*['"]use server['"]/m.test(read(f)))
      .filter((f) => /export async function \w+Action\b/.test(code(f)))
      .filter((f) => !exempt.has(f) && !/idempotencyKey/.test(code(f)))
      .filter((f) => {
        const dir = f.slice(0, f.lastIndexOf('/'))
        return ![...enforcing].some((g) => g.startsWith(dir + '/') && new RegExp(`from '\\./${g.slice(dir.length + 1).replace('.ts', '')}'`).test(code(f)))
      })
    expect(missing).toEqual([])
  })

  it('the operation wrapper replays a stored response inside 24 hours', () => {
    expect(code('lib/actions/transfers/run.ts')).toMatch(/withIdempotency\(/)
    const store = code('lib/queries/auth/idempotency.ts')
    expect(store).toMatch(/expires_at > ops\.now\(\)/)
    expect(store).toMatch(/replayed: true/)
    expect(read('db/migrations/0011_ops.sql')).toMatch(/expires_at\s+timestamptz NOT NULL DEFAULT \(ops\.now\(\) \+ interval '24 hours'\)/)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('the idempotency table keeps the response, its hash and an expiry', async () => {
    const cols = await catalog((sql) => sql<{ column_name: string }[]>`SELECT column_name FROM information_schema.columns WHERE table_schema = 'ops' AND table_name = 'idempotency_key'`)
    expect(cols.map((c) => c.column_name)).toEqual(expect.arrayContaining(['key', 'response', 'response_sha256', 'expires_at']))
    expect(await constraintNames('market.payment_event')).toContain('payment_event_idempotency_key_key')
    expect(await constraintNames('ledger.journal_entry')).toContain('journal_entry_idempotency_key_key')
  })

  it('a second collect with the same key is refused by the database (a double settlement.collect collects once)', async () => {
    const r = await probe(async (tx) => {
      const [e] = await tx<{ id: string }[]>`SELECT id::text FROM market.payment_event LIMIT 1`
      return refusal(tx, (sp) => sp.unsafe(`INSERT INTO market.payment_event SELECT (jsonb_populate_record(NULL::market.payment_event, to_jsonb(p) || jsonb_build_object('id', gen_random_uuid()))).* FROM market.payment_event p WHERE p.id = '${e.id}'`))
    })
    expect(r?.code).toBe('23505')
  })
})
