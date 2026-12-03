/* Attestation (08 §2.2, §2.5; critic C22).

   "Does this commitment still exist, and how much of it is left?" — asked at listing, at
   match, at consent request and every 24 hours by the `attestation_repoll` job. A hard fail
   suspends the listing within one cycle (Invariant 6), which is why `fail_after` is an
   INSTANT and not a probability: `pnpm clock advance` past it produces the suspension.

   Strength is the honest part. Azure PTU and Vertex GSU have a read-only surface, so the
   poll IS evidence: `strong`. OpenAI Guaranteed Capacity and Anthropic Priority Tier do not
   (19 §2), so the poll alone is `weak` — and 08 §2.2 asks for "a live probe from the
   seller's own key", which collides head-on with Invariant 1. The resolution (critic A1) is
   the probe receipt: the seller runs a published script locally and uploads the signed
   rate-limit response as a `core.document`; the app never sees a key. A receipt on file
   upgrades the strength, and nothing else does. The receipt on file is the application's own
   record since lane L5 (0212 `register.probe_receipt`, written by the wizard as the broker), read
   here through `register.probe_receipt_on_file(ref)` — the mock no longer keeps its own copy.

   Two sources, in order (round 3, plan Part 4c). An ARMED row in `mock.attestation` wins: it
   is the seed's and the tests' knob (`fail_after`, `exhausted`, a chosen remaining). With no
   armed row the mock asks the provider's own record — `mock.provider_commitment(ref, today)`,
   1203 — which a real provider has for every commitment its customer holds: unknown ref →
   `not_found`, ended before today → `expired`, else `active` with the instrument's remaining
   (dollars, or whole units at the committed rate; the pure mirror is `fallbackRemaining` in
   lib/actions/market-seller/rules.ts) and `defaultStrength`. Before 1203 every commitment
   entered through the UI polled `not_found`, and its listing cap was 0. */
import { dec } from '@/domain/decimal'
import type { Attestation, AttestationSnapshot } from '@/adapters/types'
import { fromJsonb, isoOf, mockSql, nowIso } from './db'
import { attestationResult, defaultStrength } from './rules'

interface AttestationRow {
  commitment_ref: string
  strength: 'strong' | 'weak'
  status: AttestationSnapshot['status']
  remaining_units: string | null
  remaining_unit: string | null
  fail_after: Date | null
  raw: unknown
  has_receipt: boolean
}

/** `mock.provider_commitment(ref, as_of)` (1203): the provider's record of an unarmed ref. */
interface ProviderRecordRow {
  found: boolean
  expired: boolean
  remaining: string | null
  strength: 'strong' | 'weak' | null
  remaining_unit: string | null
  has_receipt: boolean
}

/** The snapshot the poll returns, plus the two fields `market.attestation_poll` stores. */
export interface MockAttestationSnapshot extends AttestationSnapshot {
  strength: 'strong' | 'weak'
  result: 'ok' | 'fail'
  raw: Record<string, unknown>
}

export interface MockAttestation extends Attestation {
  poll(commitmentRef: string, secretName: string | null): Promise<MockAttestationSnapshot>
  /** The knob the seed and `/admin/mocks` use to arm a hard fail at a chosen instant. */
  arm(input: {
    commitmentRef: string
    instrument: string
    status?: AttestationSnapshot['status']
    remaining?: string
    remainingUnit?: string
    failAfter?: string | null
  }): Promise<void>
}

/** No armed row: the provider's own record of the commitment (1203). The business day is the
 *  app's (`at`), passed in, so the poll and `attestationResult` read one clock. */
async function pollProviderRecord(commitmentRef: string, secretName: string | null, at: string): Promise<MockAttestationSnapshot> {
  const [rec] = await mockSql()<ProviderRecordRow[]>`
    SELECT p.found, p.expired, p.remaining::text AS remaining, p.strength, p.remaining_unit,
           register.probe_receipt_on_file(${commitmentRef}) AS has_receipt
      FROM mock.provider_commitment(${commitmentRef}, ${at.slice(0, 10)}::date) p
  `
  if (!rec?.found) {
    // An unknown commitment ref is `not_found`, not an exception: the listing guard has
    // to be able to show "the provider does not know this commitment" as a refusal.
    return {
      commitmentRef, status: 'not_found', polledAt: at, hardFail: true,
      strength: 'weak', result: 'fail', raw: { reason: 'not_in_provider_record', secret_name: secretName },
    }
  }
  const status: AttestationSnapshot['status'] = rec.expired ? 'expired' : 'active'
  const result = attestationResult({ commitmentRef, failAfter: null, nowIso: at, status })
  const strength = rec.strength ?? 'weak'
  return {
    commitmentRef,
    status,
    remaining: rec.remaining === null ? undefined : dec(rec.remaining),
    remainingUnit: rec.remaining_unit ?? undefined,
    polledAt: at,
    hardFail: result === 'fail',
    // The same upgrade as an armed row: a probe receipt on file makes a weak poll strong.
    strength: strength === 'weak' && rec.has_receipt ? 'strong' : strength,
    result,
    raw: { source: 'provider_record', has_probe_receipt: rec.has_receipt, fail_after: null, secret_name: secretName },
  }
}

export function createMockAttestation(): MockAttestation {
  return {
    async poll(commitmentRef, secretName) {
      const at = nowIso()
      const rows = await mockSql()<AttestationRow[]>`
        SELECT a.commitment_ref,
               a.strength::text AS strength,
               a.status,
               a.remaining_units,
               a.remaining_unit,
               a.fail_after,
               a.raw,
               register.probe_receipt_on_file(a.commitment_ref) AS has_receipt
          FROM mock.attestation a
         WHERE a.commitment_ref = ${commitmentRef}
      `
      const row = rows[0]
      if (!row) return pollProviderRecord(commitmentRef, secretName, at)
      const failAfter = isoOf(row.fail_after)
      const result = attestationResult({ commitmentRef, failAfter, nowIso: at, status: row.status })
      return {
        commitmentRef,
        status: row.status,
        remaining: row.remaining_units === null ? undefined : dec(row.remaining_units),
        remainingUnit: row.remaining_unit ?? undefined,
        polledAt: at,
        hardFail: result === 'fail',
        strength: row.strength === 'weak' && row.has_receipt ? 'strong' : row.strength,
        result,
        // `secret_name` and never a value: `market.attestation_poll.raw` is stored, and what
        // it may carry is the POINTER the provider account holds (16 §10.1).
        raw: { ...fromJsonb<Record<string, unknown>>(row.raw, {}), has_probe_receipt: row.has_receipt, fail_after: failAfter, secret_name: secretName },
      }
    },

    async arm(input) {
      const strength = defaultStrength(input.instrument, false)
      await mockSql()`
        INSERT INTO mock.attestation (commitment_ref, strength, status, remaining_units, remaining_unit, fail_after, raw)
        VALUES (${input.commitmentRef}, ${strength}::market.attestation_strength, ${input.status ?? 'active'},
                ${input.remaining ?? null}, ${input.remainingUnit ?? null},
                ${input.failAfter ?? null}::timestamptz, ${JSON.stringify({ instrument: input.instrument })}::jsonb)
        ON CONFLICT (commitment_ref) DO UPDATE
          SET strength        = EXCLUDED.strength,
              status          = EXCLUDED.status,
              remaining_units = EXCLUDED.remaining_units,
              remaining_unit  = EXCLUDED.remaining_unit,
              fail_after      = EXCLUDED.fail_after,
              raw             = EXCLUDED.raw
      `
    },
  }
}
