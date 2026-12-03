/* The adapter factory. One call, one bundle, read once per process (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3
   decision 1; plan "PART 3", "Adapter selection").

   Until Part 3 this was all-or-nothing: every `MOCK_*` switch had to be on or `adapters()` threw, and a production
   build refused to construct anything. Now each of the fourteen adapters is chosen on its own by `ADAPTER_<NAME>`
   (adapters/select.ts — the tier table is there), and the bundle ALWAYS builds:

     · a `mock` is imported lazily from adapters/mock/* — so a process with every adapter real never loads mock code;
     · a `real` (or e-sign's `first_party` / `qualified`) is imported lazily from adapters/real/* through
       `REAL_FACTORIES` below — one line per adapter, added by the lane that builds it, in the same change;
     · a choice that cannot answer — `real` with no implementation yet, a switch missing in a hardened tier, a word
       outside the vocabulary, a `mock` in production — becomes a stand-in whose every call throws the named error
       (adapters/errors.ts: `AdapterNotBuiltError`, `AdapterSwitchError`) AT CALL TIME. A staging deployment that
       switched one vendor on early still serves every page that does not need it; `pnpm env:check` catches a missing
       switch before a deploy.

   The clock is not a switch: the demo clock is installed here when `MOCK_CLOCK=1` (dev only; lib/clock.ts ignores it
   in a hardened tier), which is what makes `pnpm clock advance` move the TypeScript side with `ops.now()` (ADR-17).
   The token bucket is not a switch either (adapters/shared/rate-limit.ts: the application's own table), and the six
   CSV parsers are real everywhere.

   Callers take the whole bundle: `const a = await adapters(); await a.payments.collect(…)`. Nothing imports
   `adapters/mock/*` directly except the seed, the fixture generator, the tests, the mock hosted pages and Admin › Test
   tools through adapters/mock/panel.ts (tests/perimeter/no-mock-imports.test.ts). */
import { AdapterNotBuiltError, AdapterUnavailableError } from '@/adapters/errors'
import { ADAPTER_NAMES, adapterSwitch, selectAll, type AdapterMode, type AdapterName, type Selection } from '@/adapters/select'
import type { Adapters } from '@/adapters/types'
import { MOCK_ADAPTER_FLAGS, MOCK_FLAGS, type MockAdapterFlag, type MockFlag } from '@/adapters/types'
import { demoClockOn } from '@/lib/clock'
import { CSV_ADAPTERS, type CsvAdapter as CorpusCsvAdapter } from './csv'
import type { MockAttestation } from './mock/attestation'
import type { MockMailer } from './mock/mailer'
import { createRateLimiter } from './shared/rate-limit'

/**
 * The bundle, with two deliberate departures from `Adapters`:
 *
 * 1. Widened where a mock exposes a method the interface does not: `/admin/mocks` and the seed need `attestation.arm`;
 *    the real attestation (lane L10) answers the same reading and refuses `arm` with `AdapterNotBuiltError`. The third
 *    reconciliation leg is no longer an adapter at all (lane L10: the provider's statement is `market.provider_billing_
 *    observation`, 0612, and the buyer's side is its own connector rows). E-sign is not widened any more: the first-party
 *    `Esign` (lane L5) has `sign` and the signatures in `status` itself. The mailer's `sendSlack` (the alert
 *    jobs' chat leg) is in the `Mailer` contract itself since lane L2, so the real mailer answers it too.
 *
 * 2. `csv` is typed against P4b's `CsvAdapter`, whose rows are the CORPUS canonical row
 *    (`domain/ingest`, 16 §5.2) — where `billingClass` is nullable, and nullable is
 *    load-bearing (05 §2.2.3). Mapping between the two would mean inventing a billing class.
 */
export interface AppAdapters extends Omit<Adapters, 'csv'> {
  csv: Record<string, CorpusCsvAdapter>
  attestation: MockAttestation
  mailer: MockMailer
}

/* THE REAL IMPLEMENTATIONS, ONE LINE EACH, ADDED BY THE LANE THAT BUILDS THEM (lazy: `await import('./real/…')`).
   Keyed by adapter and by the mode that chooses it. Empty in stage A's adapter core: every `real` is
   `AdapterNotBuiltError` until its line lands. Examples of the lines to come:
     FX:      { real: async () => (await import('./real/fx')).createFx() }                       (L6)
     ESIGN:   { first_party: async () => (await import('./real/esign')).createFirstPartyEsign() } (L5)
     SECRETS: { real: async () => (await import('./real/aws/secret-store')).createKmsSecretStore() } (L7) */
type RealFactories = { [K in AdapterName]?: Partial<Record<Exclude<AdapterMode, 'mock'>, () => Promise<unknown>>> }
export const REAL_FACTORIES: RealFactories = {
  FX: { real: async () => (await import('./real/fx')).createFx() }, // L6: the rate of record (register.fx_rate), no seed rate
  SECRETS: { real: async () => (await import('./real/aws/secret-store')).createKmsSecretStore() }, // L7: KMS envelopes in ops.secret_envelope (1302)
  BLOBS: { real: async () => (await import('./real/aws/s3')).createS3Blobs() }, // L7: S3 (MinIO in dev/CI), SSE-KMS, ChecksumSHA256
  MAILER: { real: async () => (await import('./real/mailer')).createRealMailer() }, // L2: the outbox queue + Postmark/Slack transport (stage D stub)
  PAGER: { real: async () => (await import('./real/pager')).createRealPager() }, // L2: ops.internal_alert + PagerDuty Events v2 (stage D stub) + OPS_ALERT_TO
  PAYMENTS: { real: async () => (await import('./real/payments')).createRealPayments() }, // L3a: Stripe Connect / iyzico request shapes (stage F stub, L3c)
  KYB: { real: async () => (await import('./real/identity/sumsub')).createSumsubKyb() }, // L4: Sumsub applicants + WebSDK links (stage E stub)
  LIVENESS: { real: async () => (await import('./real/identity/sumsub')).createSumsubLiveness() }, // L4: Sumsub liveness applicant (stage E stub)
  SANCTIONS: { real: async () => (await import('./real/identity/sumsub')).createSumsubSanctions() }, // L4: one AML-only applicant per subject, monitored (stage E stub)
  ESIGN: { first_party: async () => (await import('./real/esign')).createFirstPartyEsign() }, // L5: core.esign_* (0053), live-ready; `qualified` stays not built (F31)
  INVOICING: { real: async () => (await import('./real/invoicing')).createRealInvoicing() }, // L9: Stripe Invoicing (US) / Paraşüt e-Fatura·e-Arşiv (TR) request shapes (stage G stub, F23)
  // L10: the five connectors' request shapes (stage H stub, F24). The line answers the FACTORY, not the bundle member:
  // the connectors take the secret store the bundle chose (the admin keys are read through it) — `pickConnectors` below.
  PROVIDERS: { real: async () => (await import('./real/connectors')).createRealConnectors },
  ATTESTATION: { real: async () => (await import('./real/attestation')).createRealAttestation() }, // L10: Azure PTU / Bedrock PT reads (stage H stub, F24); weak instruments from the register's record + probe receipt
}


/* A STAND-IN THAT REFUSES ON USE. Every property is another stand-in and every call answers a promise rejected with
   the named error (every adapter method is async), so `await a.connectors.anthropic.probeScopes(…)` and
   `await a.payments.collect(…)` both fail with the adapter's own name — never `undefined is not a function` three
   layers down. It is not thenable (`then` is undefined), so `await` on a member never swallows it. */
export function refusingAdapter<T>(error: AdapterUnavailableError): T {
  const handler: ProxyHandler<() => Promise<never>> = {
    get(_t, prop) {
      if (prop === 'then' || typeof prop === 'symbol') return undefined
      if (prop === 'unavailable') return error
      return new Proxy(fail, handler)
    },
    apply() {
      return Promise.reject(error)
    },
  }
  function fail(): Promise<never> {
    return Promise.reject(error)
  }
  return new Proxy(fail, handler) as unknown as T
}

/** The `AdapterUnavailableError` behind a refusing stand-in, or null for a working adapter. */
export function unavailableOf(member: unknown): AdapterUnavailableError | null {
  if (typeof member !== 'function' && (typeof member !== 'object' || member === null)) return null
  const e = (member as { unavailable?: unknown }).unavailable
  return e instanceof AdapterUnavailableError ? e : null
}

/** Which adapters run on the mock, by their `MOCK_*` alias, plus the demo clock — Admin › Test tools renders this.
 *  An adapter flag is true when that adapter answers from the mock in this process (whatever chose it: the switch,
 *  the alias or the dev default); `MOCK_CLOCK` is true when the demo clock is on. */
export function mockFlagState(env: Readonly<Record<string, string | undefined>> = process.env): Record<MockFlag, boolean> {
  const sel = selectAll(env)
  // ADAPTER_NAMES is in MOCK_ADAPTER_FLAGS order (adapters/select.ts `MOCK_ALIAS`).
  const out = Object.fromEntries(
    MOCK_ADAPTER_FLAGS.map((flag, i) => {
      const s = sel[ADAPTER_NAMES[i]!]
      return [flag, !('refused' in s) && s.mode === 'mock']
    }),
  ) as Record<MockFlag, boolean>
  out.MOCK_CLOCK = demoClockOn(env)
  return out
}

let bundle: AppAdapters | undefined
let pending: Promise<AppAdapters> | undefined

async function build(): Promise<AppAdapters> {
  const sel = selectAll()

  /** The implementation for one adapter: the mock, the real one, or a refusing stand-in. */
  async function pick<T>(name: AdapterName, mock: () => Promise<T>): Promise<T> {
    const s: Selection = sel[name]
    if ('refused' in s) return refusingAdapter<T>(s.refused)
    if (s.mode === 'mock') return mock()
    const real = REAL_FACTORIES[name]?.[s.mode]
    if (!real) return refusingAdapter<T>(new AdapterNotBuiltError(adapterSwitch(name), s.mode))
    return (await real()) as T
  }

  /** The connectors need the chosen secret store: the mock's by fixture, the real ones for the admin keys (L10). */
  async function pickConnectors(name: 'PROVIDERS', secrets: AppAdapters['secrets']): Promise<AppAdapters['connectors']> {
    const s: Selection = sel[name]
    if ('refused' in s) return refusingAdapter(s.refused)
    if (s.mode === 'mock') return (await import('./mock/provider-connector')).createMockConnectors(secrets)
    const real = REAL_FACTORIES[name]?.[s.mode]
    if (!real) return refusingAdapter(new AdapterNotBuiltError(adapterSwitch(name), s.mode))
    const make = (await real()) as (secrets: AppAdapters['secrets']) => AppAdapters['connectors']
    return make(secrets)
  }

  // MOCK_CLOCK=1 → the override row / CLOCK_EPOCH; otherwise it returns `clock()` untouched.
  const { installMockClock, mockClock } = await import('./mock/clock')
  await installMockClock()

  const mailerIsMock = !('refused' in sel.MAILER) && sel.MAILER.mode === 'mock'
  if (mailerIsMock) {
    // Every package's mail renders its real body (messages/{en,tr}/mail.json, P5-J), not the mock's placeholder — whoever
    // builds the bundle first, a job or a Server Action. Imported lazily: the bodies are the message JSON. (The real
    // mailer renders through lib/mail/render.ts itself and needs none of this; lane L2.)
    const [{ setMailBundles }, { MAIL }] = await Promise.all([import('./mock/mailer'), import('@/lib/mail/render')])
    setMailBundles({ en: { mail: MAIL.en }, tr: { mail: MAIL.tr } })
  }

  const secrets = await pick('SECRETS', async () => (await import('./mock/secret-store')).createMockSecretStore())
  const payments = await pick('PAYMENTS', async () => (await import('./mock/payments-v2')).createMockPaymentsV2())
  return {
    clock: mockClock,
    connectors: await pickConnectors('PROVIDERS', secrets),
    // The six real CSV parsers (P4b): real parsing is never mocked, so they are in the bundle unconditionally.
    csv: CSV_ADAPTERS,
    attestation: await pick('ATTESTATION', async () => (await import('./mock/attestation')).createMockAttestation()),
    secrets,
    kyb: await pick('KYB', async () => (await import('./mock/kyb')).createMockKyb()),
    sanctions: await pick('SANCTIONS', async () => (await import('./mock/sanctions')).createMockSanctions()),
    domainProof: await pick('DOMAIN_PROOF', async () => (await import('./mock/identity')).createMockDomainProof()),
    liveness: await pick('LIVENESS', async () => (await import('./mock/identity')).createMockLiveness()),
    // E-sign has no mock (deviation 7; lane L5): `mock` in dev and staging answers with the first-party implementation,
    // which is DB-only and deterministic; production names `first_party` (a mock is refused there by select.ts).
    esign: await pick('ESIGN', async () => (await import('./real/esign')).createFirstPartyEsign()),
    payments,
    invoicing: await pick('INVOICING', async () => (await import('./mock/invoicing')).createMockInvoicing()),
    mailer: await pick('MAILER', async () => (await import('./mock/mailer')).createMockMailer()),
    pager: await pick('PAGER', async () => (await import('./mock/mailer')).createMockPager()),
    fx: await pick('FX', async () => (await import('./mock/reference')).createMockFx()),
    blobs: await pick('BLOBS', async () => (await import('./mock/reference')).createMockBlobs()),
    rateLimiter: createRateLimiter(),
  }
}

/** The bundle. Built once per process; concurrent callers share one construction. */
export async function adapters(): Promise<AppAdapters> {
  if (bundle) return bundle
  pending ??= build().then(
    (b) => {
      bundle = b
      return b
    },
    (e: unknown) => {
      pending = undefined
      throw e
    },
  )
  return pending
}

/** Drop the memoised bundle (tests, and the dev clock reset). */
export function resetAdapters(): void {
  bundle = undefined
  pending = undefined
}

export type { MockAdapterFlag, MockFlag }
export { MOCK_ADAPTER_FLAGS, MOCK_FLAGS }
export { MissingAdapterError } from '@/adapters/errors'
