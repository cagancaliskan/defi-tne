/* EVERY ADAPTER ERROR CLASS, IN ONE PLACE (Round 4 · Part 3 · Stage A, lane L1; plan "PART 3", "Adapter selection":
   "`adapters/errors.ts` holds every error class (mocks re-export)").

   Why one file. Product code catches an adapter's refusal by class (`e instanceof PayoutRefusedError`) and turns it into
   a sentence. When the class lived in `adapters/mock/payments.ts`, product code had to import the MOCK to catch a
   refusal the REAL processor raises too — which is how mock code leaked into lib/actions. A mock and a real adapter
   throw the same class from here; the mocks re-export what they always exported, so a test that imports a class from
   its old place still gets the very same constructor (`instanceof` holds across both paths).

   The rules every class here keeps:
     · a stable `code` (snake_case, never translated, the word an audit row and a refusal carry);
     · a message that names the variable, the vendor or the rule — never a value, a key, a token or a response body
       (lib/log.ts redacts credential shapes, and these messages are written so it never has to);
     · no I/O and no imports beyond types: anything may import this file, the browser bundle included. */

// ── the switchboard (adapters/select.ts, adapters/index.ts) ───────────────────────────────────────────────────────

/** Why an adapter cannot answer in this process. Thrown at CALL time, never at boot: `adapters()` always builds. */
export type AdapterUnavailableReason =
  | 'not_built' // `real` was chosen and adapters/real/<name> does not exist yet
  | 'switch_missing' // a hardened tier with no ADAPTER_<NAME> set: staging and production name every switch
  | 'switch_invalid' // ADAPTER_<NAME> holds a word that is not in its vocabulary
  | 'mock_in_production' // production drops the mock schema (1201/1203): a mock there has no state to read

export class AdapterUnavailableError extends Error {
  readonly code: string = 'adapter_unavailable'
  constructor(
    readonly adapter: string,
    readonly reason: AdapterUnavailableReason,
    detail?: string,
  ) {
    super(`${adapter} cannot answer: ${reason}${detail ? ` — ${detail}` : ''}`)
    this.name = 'AdapterUnavailableError'
  }
}

/** `ADAPTER_<NAME>=real` (or `ADAPTER_ESIGN=first_party|qualified`) chose an implementation this build does not have
 *  yet. Named so a staging boot with a vendor switched on early fails on the first call to it, loudly, and every
 *  other adapter keeps working. */
export class AdapterNotBuiltError extends AdapterUnavailableError {
  override readonly code = 'adapter_not_built'
  constructor(adapter: string, readonly mode: string) {
    super(adapter, 'not_built', `${adapter}=${mode} is chosen and adapters/real has no implementation for it in this build`)
    this.name = 'AdapterNotBuiltError'
  }
}

/** The switch is missing, unreadable, or a mock was chosen in production. */
export class AdapterSwitchError extends AdapterUnavailableError {
  override readonly code = 'adapter_switch_refused'
  constructor(adapter: string, reason: Exclude<AdapterUnavailableReason, 'not_built'>, detail?: string) {
    super(adapter, reason, detail)
    this.name = 'AdapterSwitchError'
  }
}

/** Kept for callers written before the switchboard: the old all-or-nothing factory's refusal. Nothing throws it now;
 *  `flag` is the `MOCK_*` name it was raised for. */
export class MissingAdapterError extends Error {
  readonly code = 'adapter_not_available'
  constructor(readonly flag: string) {
    super(`${flag} is not set and no ADAPTER_* switch replaces it`)
    this.name = 'MissingAdapterError'
  }
}

// ── the network path (adapters/shared/http.ts) and the key-mode guard (adapters/shared/key-mode.ts) ───────────────

/** A request the per-vendor allowlist does not admit: a host, a method or a path no vendor entry names. The request
 *  never leaves the process. */
export class EgressRefusedError extends Error {
  readonly code = 'egress_refused'
  constructor(
    readonly vendor: string,
    readonly reason: 'unknown_vendor' | 'host' | 'method' | 'path' | 'scheme',
    detail: string,
  ) {
    super(`egress refused for ${vendor}: ${reason} (${detail})`)
    this.name = 'EgressRefusedError'
  }
}

/** A vendor answered with a status the adapter does not treat as success. The body is NOT carried (it may hold
 *  personal data or a token); `requestId` is the vendor's own correlation header when it sent one. */
export class VendorHttpError extends Error {
  readonly code = 'vendor_http_error'
  constructor(
    readonly vendor: string,
    readonly status: number,
    readonly requestId: string | null,
    readonly retryable: boolean,
  ) {
    super(`${vendor} answered HTTP ${status}${requestId ? ` (request ${requestId})` : ''}`)
    this.name = 'VendorHttpError'
  }
}

/** The vendor did not answer in time, or the connection failed, after every retry the policy allowed. */
export class VendorUnreachableError extends Error {
  readonly code = 'vendor_unreachable'
  constructor(
    readonly vendor: string,
    readonly attempts: number,
    readonly why: 'timeout' | 'network',
  ) {
    super(`${vendor} unreachable after ${attempts} attempt(s): ${why}`)
    this.name = 'VendorUnreachableError'
  }
}

/** A key of the wrong mode for the tier: a live key in staging, a test key in production. Names the variable, never
 *  the value. */
export class KeyModeError extends Error {
  readonly code = 'key_mode_refused'
  constructor(
    readonly variable: string,
    readonly tier: string,
    readonly mode: 'live' | 'test' | 'unknown',
  ) {
    super(`${variable} holds a ${mode} key, which the ${tier} tier refuses`)
    this.name = 'KeyModeError'
  }
}

// ── the CB7 gate (08 §11; critic A9) ───────────────────────────────────────────────────────────────────────────────

/** A halt covering the scope is open: secret reads (CB7) and everything that needs a credential stop. */
export class HaltError extends Error {
  readonly code = 'halt_open'
  constructor(
    readonly scope: string,
    readonly haltId: string,
  ) {
    super(`refused: an ops.halt with scope '${scope}' is open (${haltId}) — CB7 gates secret reads (08 §11)`)
    this.name = 'HaltError'
  }
}

// ── payments (20 §3; Invariants 2 and 23) ──────────────────────────────────────────────────────────────────────────

export class PayoutRefusedError extends Error {
  readonly code: 'past_deadline' | 'hold_active' | 'unknown_payment' | 'already_paid' | 'refunded' | 'payee_payouts_disabled' | 'not_collected'
  constructor(code: PayoutRefusedError['code'], message: string) {
    super(message)
    this.code = code
    this.name = 'PayoutRefusedError'
  }
}

/** A v2 request the processor refuses before any money moves: an unknown payee or method, a method that is not
 *  verified, an amount that is not positive. */
export class PaymentRequestRefusedError extends Error {
  constructor(
    readonly code: 'unknown_payee' | 'unknown_method' | 'method_not_verified' | 'amount_not_positive' | 'unknown_payment' | 'refund_exceeds_payment',
    message: string,
  ) {
    super(message)
    this.name = 'PaymentRequestRefusedError'
  }
}

export class InvoiceCurrencyError extends Error {
  readonly code = 'invoice_currency_mismatch'
  constructor(message: string) {
    super(message)
    this.name = 'InvoiceCurrencyError'
  }
}

/** Round 4 · Part 3 (lane L9): an invoice the issuer cannot address — a TR party with no tax number, a company with no
 *  tax office, a customer named by an id instead of a name. The app holds such an invoice pending
 *  (`tax_identity_missing`) before it ever asks; this is the issuer's own refusal, mock and real alike. */
export class InvoiceCustomerError extends Error {
  readonly code = 'invoice_customer_incomplete'
  constructor(readonly missing: 'tax_id' | 'tax_office' | 'name', message?: string) {
    super(message ?? `invoice refused: the customer has no ${missing}`)
    this.name = 'InvoiceCustomerError'
  }
}

// ── identity (Sumsub in Part 3; the mock until then) ───────────────────────────────────────────────────────────────

/** A case, session or screen the vendor does not know. */
export class UnknownCaseError extends Error {
  readonly code = 'unknown_case'
  constructor(
    readonly kind: 'kyb' | 'liveness' | 'sanctions',
    readonly ref: string,
  ) {
    super(`no ${kind} case ${JSON.stringify(ref)} at the vendor`)
    this.name = 'UnknownCaseError'
  }
}

/** A screen answered `pending` where the caller can only use a complete one (a nightly job reading hits). The job
 *  throws, as a job that cannot do its work must (P3-CONTRACTS, L0 "JOB BODIES"), and the next run asks again. */
export class ScreenPendingError extends Error {
  readonly code = 'screen_pending'
  constructor(readonly caseRef: string) {
    super(`the sanctions screen ${caseRef} is still pending at the vendor`)
    this.name = 'ScreenPendingError'
  }
}

// ── reference data, secrets, connectors ────────────────────────────────────────────────────────────────────────────

export class NoFxRateError extends Error {
  readonly code = 'fx_rate_missing'
  constructor(base: string, quote: string, on: string) {
    super(`no ${base}/${quote} rate on or before ${on} in register.fx_rate — seed the pair (P1) before pricing in ${quote}`)
    this.name = 'NoFxRateError'
  }
}

export class UnknownSecretError extends Error {
  readonly code = 'secret_not_found'
  constructor(readonly name: string) {
    super(`secret ${JSON.stringify(name)} is not in the store (or has been revoked)`)
    this.name = 'UnknownSecretError'
  }
}

export class ConnectorRefusedError extends Error {
  readonly code: 'write_capable_key' | 'request_path_key'
  constructor(
    reason: 'write_capable_key' | 'request_path_key',
    readonly secretName: string,
  ) {
    super(
      reason === 'write_capable_key'
        ? `refused: the credential behind ${JSON.stringify(secretName)} can write — T&E holds read-only scopes only (Invariant 16; 16 §10.3)`
        : `refused: ${JSON.stringify(secretName)} is a request-path (inference) key — pasting one is a fraud signal; the prefix is logged and the value discarded (Invariant 1; 08 §2.2)`,
    )
    this.code = reason
    this.name = 'ConnectorRefusedError'
  }
}

export class UnknownSecretNameError extends Error {
  readonly code = 'secret_name_malformed'
  constructor(readonly secretName: string) {
    super(`secret name ${JSON.stringify(secretName)} is not of the form te/<tenantSlug>/<adapter>`)
    this.name = 'UnknownSecretNameError'
  }
}

// ── mail ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export class MailVarMissingError extends Error {
  readonly code = 'mail_var_missing'
  constructor(
    readonly template: string | null,
    readonly missing: readonly string[],
  ) {
    super(`mail_var_missing: ${template ?? 'template'} has no value for ${missing.map((m) => `{${m}}`).join(', ')}`)
    this.name = 'MailVarMissingError'
  }
}

export class UnknownTemplateError extends Error {
  readonly code = 'unknown_mail_template'
  constructor(readonly template: string) {
    super(`mailer: ${JSON.stringify(template)} is not in the catalogue (lib/mail/catalogue.ts) — add it there and write both locales in messages/{en,tr}/mail.json`)
    this.name = 'UnknownTemplateError'
  }
}

// ── e-signature (lane L5; migration 0053) ─────────────────────────────────────────────────────────────────────────────

/** Why core.esign_sign / esign_create / esign_decline refused (the `esign_<code>:` prefix of the database error), or
 *  `impersonation_refused` from lib/auth/signing-act.ts — a signature is the person's own act. */
export type EsignRefusalCode =
  | 'envelope_unknown'
  | 'envelope_conflict'
  | 'declined'
  | 'complete'
  | 'not_named'
  | 'not_the_signer'
  | 'hash_mismatch'
  | 'audit_missing'
  | 'invalid'
  | 'impersonation_refused'

export class EsignRefusedError extends Error {
  readonly code = 'esign_refused'
  constructor(
    readonly reason: EsignRefusalCode,
    detail?: string,
  ) {
    super(`esign_refused: ${reason}${detail ? ` — ${detail}` : ''}`)
    this.name = 'EsignRefusedError'
  }
}
