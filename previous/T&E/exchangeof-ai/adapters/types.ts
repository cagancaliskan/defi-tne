/* Every integration boundary, as an interface. Plan "Adapters"; delivery.md §3. Single
   owner: P0 authors, P4a implements the mocks, P4b the real CSV parsers. Rules:

   - Money is `Decimal`, never a JS number. Time is an ISO 8601 `Z` string, never a Date.
   - Nothing under adapters/ may read the ambient clock; `Clock` is injected.
   - Every mock is a DB-backed state machine with input-keyed outcomes, never random.
   - `SecretStore.withSecret` never returns the value to the caller's scope, and refuses
     while a CB7 (`secret_reads`) halt is open.

   Round 4 · Part 3 · Stage A (lane L1): the payments interface is v2 (PART3-PLAN "Payments interface v2"; the old one,
   `PaymentsV1`, was retired by lane L3a with its last caller) and identity is v2 (async cases, hosted links, a screen that may
   answer `pending`). Each adapter is chosen per tier by `ADAPTER_<NAME>` (adapters/select.ts); a real adapter calls
   the network only through adapters/shared/http.ts; every error class is in adapters/errors.ts. */
import type { Decimal } from '@/domain/decimal'
import type {
  BillingClass, KybTier, ProviderKind, SanctionsList, SettlementCurrency,
} from '@/domain/enums'
import type { Clock } from '@/lib/clock'

export type { Clock }

/** ISO 8601 ending in Z. Branded only by convention; fmt-v0 `parseZ` validates it. */
export type IsoZ = string
/** `YYYY-MM-DD`. */
export type IsoDate = string
/** `YYYY-MM`. */
export type IsoMonth = string

// ── ingest contract: connector → domain/ingest ────────────────────────────
/** One billable line as every connector and CSV adapter hands it to `domain/ingest`.
 *  16 §7 `usage_line` minus the columns the ingest derives (dTok, tokenizer delta, FX). */
export interface CanonicalRow {
  provider: ProviderKind
  /** Provider that actually served the request when it differs (Bedrock → Anthropic). */
  servedProvider?: ProviderKind
  model: string
  /** Nullable and load-bearing (05 §2.2.3): an Azure/AWS/GCP cost line with no token classification is an honest unclassified row, never dropped or guessed. */
  billingClass: BillingClass | null
  /** Quantity in the provider's own unit for this class (tokens, seconds, hours…). */
  quantity: Decimal
  quantityUnit: string
  /** Reference quantity when the provider bills on a different tokenizer (`qty_reference`). */
  quantityReference?: Decimal
  cost: Decimal
  currency: SettlementCurrency | (string & {})
  region?: string
  /** Start of the billing interval this line covers. */
  occurredAt: IsoZ
  /** Provider-side identifiers for idempotency: (source, source_line_id, statement_version). Optional — the corpus row (16 §5.2) has neither; restatement is `domain/ingest` naturalKey + compareReload. Connectors that have them set them. */
  sourceLineId?: string
  statementVersion?: number
  /** Free-form dimensions the attribution rules read (project, workload, api key label). */
  dimensions?: Record<string, string>
}

export interface FetchWindow {
  rows: CanonicalRow[]
  statementVersion: number
  earliestAvailable: IsoDate | null
}

/** What a connector's probe can honestly say about a credential or a grant (Invariant 16; 16 §10.3; Round 4 · Part 3,
 *  lane L10: "honest probes (`writeCapable: boolean|'unknown'`, `scopesVerified`)").
 *
 *  A real probe never TRIES a write to find out — it reads. So it can say "this key can write" when the vendor's own
 *  documentation makes every key of that shape able to (an Anthropic admin key), "it cannot" only when a read surface
 *  tells it so, and otherwise `'unknown'`. The connect flow (lib/actions/register/connect-core.ts) treats anything but
 *  `false` as write-capable unless `egressGuard` says the vendor is reachable only through a GET-only allowlist (F5). */
export interface ProbeResult {
  scopes: string[]
  /** `sk-write-*` in the mock. A write-capable key is refused (Invariant 16) unless `egressGuard` holds (F5). */
  writeCapable: boolean | 'unknown'
  /** `sk-ant-api03-*` / `sk-proj-*` in the mock: a request-path key is refused. */
  requestPathKey: boolean
  /** True when `scopes` is the vendor's (or the mock's) own statement of the whole grant; false when it lists only the
   *  reads the probe exercised and saw succeed — what else the credential may do is then not known. */
  scopesVerified: boolean
  /** `'get_only_allowlist'`: the connector reaches this vendor only through adapters/shared/http.ts's GET-only routes,
   *  so a write capability the key has cannot be exercised from T&E (founder F5, pending). Set by the real
   *  Anthropic/OpenAI probes only, after checking the allowlist entry is GET-only. */
  egressGuard?: 'get_only_allowlist'
}

/** The non-secret facts of a keyless grant (`register.provider_account.connection`, migration 0211; deviation 3). The
 *  credential, when there is one, is never here: an admin key lives in the secret store under `secret_name`. */
export type ProviderConnection =
  | { mode: 'admin_key' }
  | { mode: 'entra_consent'; tenantId: string; subscriptionIds: string[] }
  | { mode: 'aws_role'; roleArn: string; externalId: string; regions?: string[] }
  | { mode: 'gcp_wif'; projectId: string; datasetId: string; tableId: string }

export interface ProviderConnector {
  readonly provider: ProviderKind
  /** 'anthropic_admin_api' | 'openai_usage_api' | 'azure_cm_export' | 'aws_cur' | 'gcp_billing' | … */
  readonly adapter: string
  /** `connection` is the account's 0211 grant: the keyless connectors (Azure, AWS, GCP) read it and no secret; the
   *  admin-key connectors and the mock read the secret named `secretName` and ignore it. */
  probeScopes(secretName: string, connection?: ProviderConnection | null): Promise<ProbeResult>
  fetchWindow(secretName: string, from: IsoDate, to: IsoDate, connection?: ProviderConnection | null): Promise<FetchWindow>
  statedInvoiceTotal(secretName: string, month: IsoMonth, connection?: ProviderConnection | null): Promise<{ total: Decimal; currency: string } | null>
}

export interface CsvAdapter {
  readonly adapter: string
  parse(file: Uint8Array, opts: { timezone: string }): { rows: CanonicalRow[]; header: string[]; warnings: string[] }
}

// ── attestation (08 §2.2, §2.5) ───────────────────────────────────────────
export interface AttestationSnapshot {
  commitmentRef: string
  /** What the provider's read-only surface says the commitment is. */
  status: 'active' | 'exhausted' | 'expired' | 'not_found' | 'promotional'
  remaining?: Decimal
  remainingUnit?: string
  polledAt: IsoZ
  /** The mock's hard-fail knob: a commitment ref containing `FAIL-ATTEST` fails. */
  hardFail: boolean
}

/** What the bundle's attestation answers (`market.attestation_poll` stores `strength`, `result` and `raw`): the snapshot
 *  plus the strength the answer earns (a read-only surface = strong; no surface = weak, a probe receipt upgrades the two
 *  instruments critic A1 names) and the pass/fail the listing guards read. The mock and the real adapter both answer it. */
export interface AttestationReadingSnapshot extends AttestationSnapshot {
  strength: 'strong' | 'weak'
  result: 'ok' | 'fail'
  raw: Record<string, unknown>
}

export interface Attestation {
  poll(commitmentRef: string, secretName: string | null): Promise<AttestationSnapshot>
}

// ── secrets (16 §10.1) ────────────────────────────────────────────────────
export interface SecretStore {
  put(name: string, value: string): Promise<void>
  exists(name: string): Promise<boolean>
  revoke(name: string): Promise<void>
  /** Runs `fn` with the value; the value never leaves. Refuses while CB7 halt is open. */
  withSecret<T>(name: string, fn: (value: string) => Promise<T>): Promise<T>
}

// ── KYB / sanctions / proofs ──────────────────────────────────────────────
/** A company's case (08 §2.1). `subject` is optional so every caller written before the person
 *  case (DECISIONS-SPEC D10) still compiles: an input without it is an entity. */
export interface EntityKybInput {
  subject?: 'entity'
  legalName: string
  registrationNumber: string
  jurisdiction: string
  registeredAddress: Record<string, string>
  incorporatedOn?: IsoDate
  officers: { name: string; role: string; dob?: IsoDate }[]
}

/** A person's identity check — KYC-light for a personal account (DECISIONS-SPEC D10;
 *  decisions/solo.md §3.5): the ID document matched to the person. */
export interface PersonKycInput {
  subject: 'person'
  legalName: string
  dateOfBirth: IsoDate
  nationality: string
  residence: string
  residentialAddress: Record<string, string>
  idDocument: { kind: 'national_id' | 'passport' | 'residence_permit'; country: string }
}

export type KybInput = EntityKybInput | PersonKycInput

/** The ID document a person shows the vendor (D10), the same shape for a person's own check and
 *  for the registry path's representative (SECURITY-R2 SEC2-001). */
export type IdDocument = PersonKycInput['idDocument']

/** The person the registry path checks (SEC2-001): not a typed name alone — the vendor matches the
 *  ID document and the date of birth to the officer the registry names. */
export interface RepresentativePerson {
  name: string
  dateOfBirth: IsoDate
  idDocument: IdDocument
}

export interface Ubo {
  name: string
  /** Screening threshold is ≥25%; the app never stores a ≥25% flag, only the screen. */
  sharePct: Decimal
  country: string
}

export interface KybPoll {
  status: 'pending' | 'cleared' | 'failed'
  ubos: Ubo[]
  bankAccountInOwnName: boolean
  incorporatedOn: IsoDate | null
  findings: string[]
  /** A person's case: the ID document matched the person (mock: `FAIL-ID` in the name fails). */
  identityMatched?: boolean
  /** A representative case: the registry names the person as a director or an authorised
   *  signatory of the company (mock: `NOT-OFFICER` in the person's name fails). */
  officerMatch?: boolean
  /** A representative case (SEC2-001): the person's ID document and date of birth match the
   *  officer the registry names — the applicant IS that officer, not someone who typed their name
   *  (mock: `FAIL-ID` in the person's name fails, as does a missing document). */
  officerIdentityMatched?: boolean
  /** A representative case (SEC2-001): the company's legal name as the registry holds it; the
   *  tenant takes this name (mock: `REGISTRY-DIFFERS` in the typed name makes it differ). */
  registryLegalName?: string | null
  /** Identity v2 (lane L4, migration 0916): where the vendor's review stands and what it answered, in the vendor's
   *  own terms — `init` until the person finishes the hosted page, `pending`/`on_hold` while it reviews, `completed`
   *  with GREEN or RED. `status` above is the same answer folded to three words. Absent from a vendor that cannot
   *  say; lib/identity/verdict.ts then derives it from `status`. */
  review?: KybReview
}

/** The vendor's review of one case (Sumsub: `review.reviewStatus` and `review.reviewResult`). `labels` are the vendor's
 *  own reject or risk codes, kept verbatim for compliance (never shown to the applicant). */
export interface KybReview {
  state: 'init' | 'pending' | 'on_hold' | 'completed'
  answer?: 'green' | 'red'
  rejectType?: 'final' | 'retry'
  labels: string[]
}

/** How a case is opened (identity v2). `externalRef` is the app's own id for the subject (the KYB check id), which the
 *  vendor echoes on its webhook; `hosted: true` means the person completes the check on the vendor's own page (reached
 *  by `/go/verify/<checkId>`), so the case stays `pending` until they do. Without `hosted` the mock decides at once,
 *  as it always has. */
export interface CaseOptions {
  externalRef?: string
  hosted?: boolean
}

/** A link to the vendor's hosted page for one case (Sumsub WebSDK link; the mock hosted page in dev). */
export interface HostedLink {
  url: string
  expiresAt: IsoZ
}

export interface KybVendor {
  /** Opens a case. v2: the answer is always `pending` — the verdict arrives by `poll` (or the vendor's webhook,
   *  which re-fetches by `poll`). Mock: decides at once unless `hosted`; clears any entity whose name does not
   *  contain `FAIL-KYB`, a person whose name does not contain `FAIL-KYB` or `FAIL-ID`. */
  startCase(input: KybInput, tier: KybTier, opts?: CaseOptions): Promise<{ caseId: string; status: 'pending' }>
  /** The vendor's hosted page for this case, for a top-level navigation (`/go/verify/<checkId>`), never an embed. */
  hostedLink(caseId: string, opts: { locale: 'en' | 'tr'; ttlSec: number; returnUrl?: string }): Promise<HostedLink>
  poll(caseId: string): Promise<KybPoll>
  /** The registry path for a company without its own email domain (DECISIONS-SPEC D9): does
   *  the company's registry record name this person as a director or authorised signatory, and
   *  is the applicant that person (their ID document matched to the officer, SEC2-001)? */
  representative(input: { company: EntityKybInput; person: RepresentativePerson }, opts?: CaseOptions): Promise<{ caseId: string; status: 'pending' }>
}

export interface ScreenSubject {
  name: string
  country: string
  dob?: IsoDate
  /** A person or an organisation (lane L4): the vendor screens them against different lists. Absent = a person. */
  kind?: 'person' | 'entity'
}

export interface ScreenHit {
  subject: ScreenSubject
  list: SanctionsList
  matchScore: Decimal
  result: 'near_miss' | 'hit'
}

/** A screen the vendor finished. */
export interface ScreenComplete {
  status: 'complete'
  hits: ScreenHit[]
  screenedAt: IsoZ
  listVersion: string
  /** The vendor's case for the subject when it keeps one (Sumsub: the AML-only applicant, under ongoing monitoring), so
   *  the screen row can name it (`sanctions_screen.vendor_ref`, 0916). Absent from the mock. */
  caseRef?: string
}

/** A screen the vendor is still working on (an AML-only applicant under review); ask `result(caseRef)` again, or wait
 *  for the webhook. */
export interface ScreenPending {
  status: 'pending'
  caseRef: string
}

export type ScreenOutcome = ScreenComplete | ScreenPending

export interface SanctionsScreen {
  /** v2: `complete` or `pending`. Mock: `SANCTIONED` in a name hits; `SANCTION-NEAR` near-misses; `SCREEN-PENDING` in
   *  a name answers `pending`, and the case completes on the next `result`. A caller that can only use a complete
   *  screen narrows with `completeScreen` (adapters/shared/screen.ts), which throws `ScreenPendingError`. */
  screen(subjects: ScreenSubject[], opts?: { reason?: 'onboarding' | 'delta' | 'monthly' | 'manual' }): Promise<ScreenOutcome>
  /** The current answer for a pending screen. */
  result(caseRef: string): Promise<ScreenOutcome>
}

export interface DomainProof {
  /** Issue the TXT record value the tenant must publish. */
  challenge(domain: string): Promise<{ record: string; expiresAt: IsoZ }>
  /** Mock: verified when the record was issued by `challenge` and the domain is not free-mail. */
  verify(domain: string, record: string): Promise<{ verified: boolean; checkedAt: IsoZ }>
}

export interface Liveness {
  /** T2 video liveness for the signing officer, and the registry path's video check. Mock:
   *  `FAIL-LIVENESS` in the name fails. v2: `hostedUrl` is the vendor's page for a top-level navigation (mailable to
   *  a phone; J32's consent tick comes first); with `hosted: true` the session stays `pending` until the person
   *  finishes there — without it the mock decides at once, as it always has.
   *
   *  `referenceCaseId` binds the video to the case it is evidence for (SECURITY-R2 SEC2-001,
   *  SEC2-033): the registry path's representative case, or the KYB check it stamps. Every caller
   *  in the application passes it; it is optional in the type only so the adapter's own test
   *  (tests/db/mock-adapters.test.ts, another lane's file) still compiles until it passes one. */
  start(
    subject: { userId: string; name: string; referenceCaseId?: string },
    opts?: { hosted?: boolean; locale?: 'en' | 'tr'; returnUrl?: string },
  ): Promise<{ sessionId: string; hostedUrl: string }>
  result(sessionId: string): Promise<{ status: 'pending' | 'passed' | 'failed'; at: IsoZ }>
}

// ── e-signature ───────────────────────────────────────────────────────────
/* FIRST-PARTY (Round 4 · Part 3 · Stage A, lane L5; plan "PART 3", "First-party e-signature", deviation 7 "E-sign has
   no mock"; ADR-0017 §3 decision 8). The envelope, its signers and every signature are the application's own rows
   (migration 0053, core.esign_*), written only through SECURITY DEFINER doors; adapters/real/esign.ts is the one
   implementation (`ADAPTER_ESIGN=first_party`, and `mock` reads the same in dev and staging). A qualified signature
   (`ADAPTER_ESIGN=qualified`, or an envelope whose kind is in ESIGN_QUALIFIED_KINDS) is AdapterNotBuiltError until
   counsel names the kinds (F31). */
export type SigningRole = 'signer' | 'countersigner'

export interface Signer {
  userId: string
  name: string
  email: string
  role: SigningRole
}

/** One recorded signature: the person, in the role they signed as (SEC2-005: the evidence pack checks these, never the
 *  state alone). */
export interface EsignSignature {
  userId: string
  role: SigningRole
}

/** The signing act — what a person's signature records besides the click (lib/auth/signing-act.ts `signingActOf`
 *  builds it from the session; core.esign_sign stores it). */
export interface SigningAct {
  /** The person signing: the session's own person, never someone on whose behalf. */
  userId: string
  role: SigningRole
  /** The organisation the person signs for (the session's active organisation); null with no seat. */
  tenantId: string | null
  /** The NETWORK the act came from (IPv4 /24, IPv6 /48 — the audit chain's rule), or null. */
  ip: string | null
  userAgent: string | null
  /** sha256 of the session id (never the id). Null when no session stands behind the act (the seed). */
  sessionSha256: string | null
  /** When the session last confirmed the person (password and, with two-step on, the code). */
  mfaAt: IsoZ | null
  /** The words the person agreed to sign by, by message key, and their sha256. */
  consentTextKey: string
  consentTextSha256: string
  /** The document sha256 the person was shown. Absent: the envelope's own (the act is still refused on a mismatch the
   *  caller states). */
  documentSha256?: string
}

export type EnvelopeState = 'sent' | 'signed' | 'countersigned' | 'declined'

export interface Esign {
  /** Deterministic in the document and its signers: the same document to the same people is the same envelope. */
  createEnvelope(doc: { title: string; sha256: string; signers: Signer[]; kind?: string }): Promise<{ envelopeId: string }>
  /** The state, plus the signatures themselves (who, in which role). An unknown envelope reads `sent` with none. */
  status(envelopeId: string): Promise<{
    state: EnvelopeState
    signedAt?: IsoZ
    /** Invariant 11 / critic C28: the DOCUMENT's sha256 once countersigned. */
    countersignatureRef?: string
    /** sha256 over the document and every signature, once every named person signed (0053 §3). */
    completionSha256?: string
    signatures: EsignSignature[]
  }>
  /** A person signs, as themselves (`act`), in the role the envelope names them in. Idempotent per person. Refused
   *  (EsignRefusedError) when the envelope is unknown or declined, the person is not named in that role, or the
   *  document sha256 is not the envelope's. Replaces the mock's `countersign` (lane L5). */
  sign(envelopeId: string, act: SigningAct): Promise<{ state: 'sent' | 'signed' | 'countersigned'; completionSha256?: string }>
  decline(envelopeId: string, reason: string): Promise<void>
}

// ── payments / invoicing (T&E never holds a balance) ──────────────────────
export interface BalanceTx {
  id: string
  /** `payout` is a release: money leaving to the payee (a pre-Part-3 payout reads the same). */
  kind: 'collect' | 'payout' | 'refund' | 'fee'
  amount: Decimal
  currency: string
  at: IsoZ
  ref: string
  /** The connected account / sub-merchant the movement belongs to (v2); absent on a v1 row. */
  accountRef?: string
  /** The processor that reported it (a real adapter pages Stripe and iyzico both; lane L3a's processor_sync caches the
   *  movement under it, `ops.processor_balance_tx`). Absent from the mock, whose movements are all its own. */
  processor?: Processor
}

// ── payments v2 (Round 4 · Part 3; PART3-PLAN "Payments interface v2"; deviation 1 routing, deviation 4 intents) ──
/** The processor a party is on: Stripe (USD, a non-TR payee), iyzico (TRY, and USD only if iyzico settles FX, F4),
 *  or the mock. `lib/transfers/processor-route.ts` (L3a) chooses; the adapter is told. */
export type Processor = 'stripe' | 'iyzico' | 'mock'

/** The paying side: a customer at the processor and one stored method (card or US bank debit). */
export interface PayerRef {
  processor: Processor
  customerRef: string
  methodRef: string
}

/** The receiving side: a connected account (Stripe Express) or a sub-merchant (iyzico). */
export interface PayeeRef {
  processor: Processor
  accountRef: string
}

export type PaymentMethodKind = 'card' | 'bank_debit'

export type RefundReason = 'expired' | 'refused' | 'failed_execution' | 'withdrawn'

export type CollectResult =
  | { state: 'collected'; paymentId: string; collectedAt: IsoZ }
  /** `requires_action`: 3-D Secure or a bank's own step — `actionLink` gives the payer the page. */
  | { state: 'pending'; paymentId: string; why: 'processing' | 'requires_action' }
  | { state: 'failed'; code: 'card_declined' | 'insufficient_funds' | 'authentication_required' | 'processor_error' }

export interface PayeeStatus {
  payoutsEnabled: boolean
  requirementsDue: string[]
  /** The processor-verified payout account; the app writes `trusted_payout_account` from this, never from a form. */
  externalAccount: { ref: string; last4: string; holderName: string; country: string; bankName: string } | null
}

export interface Payments {
  /** Create (or find, by the idempotency key) the payee's account and return the processor's hosted onboarding page,
   *  or null when nothing is due. */
  onboardPayee(r: {
    tenantId: string
    processor: Processor
    country: string
    returnUrl: string
    refreshUrl: string
    idempotencyKey: string
    /** Lane L3b: the account this tenant already has at the processor (`market.processor_party.account_ref`). A real
     *  processor then issues a fresh hosted link for THAT account instead of creating a second one (Stripe's
     *  idempotency keys live 24 hours; a person may come back a week later). */
    accountRef?: string
    /** `iban` (lane L3b): iyzico has no hosted onboarding page — its sub-merchant is created through the API from an
     *  IBAN the payee gives on the app's own form, passed through and never stored (rule 14, 08 §6). */
    prefill?: { legalName?: string; email?: string; iban?: string }
  }): Promise<{ accountRef: string; hostedUrl: string | null; expiresAt: IsoZ | null }>
  payeeStatus(accountRef: string): Promise<PayeeStatus>
  /** A hosted page where the payer adds a method (Checkout `mode=setup`; iyzico's card-storage form). */
  addPaymentMethod(r: {
    tenantId: string
    processor: Processor
    customerRef?: string
    methods: PaymentMethodKind[]
    returnUrl: string
    cancelUrl: string
    idempotencyKey: string
  }): Promise<{ customerRef: string; hostedUrl: string; sessionRef: string }>
  /** What became of a hosted add-method session: the method it produced, once complete. */
  setupSessionStatus(sessionRef: string): Promise<{ state: 'open' | 'complete' | 'expired'; customerRef: string; methodRef: string | null }>
  paymentMethodStatus(methodRef: string): Promise<{ state: 'verified' | 'pending' | 'failed'; kind: PaymentMethodKind; brand?: string; last4?: string }>
  /** Off-session collection on the payer's stored method, for the payee. Idempotent by key. */
  collect(r: { idempotencyKey: string; payer: PayerRef; payee: PayeeRef; amount: Decimal; currency: string; ref: string; offSession: true }): Promise<CollectResult>
  /** Re-fetch a payment (a webhook handler re-fetches the object; `processor_sync` re-fetches a stale intent). */
  paymentStatus(paymentId: string): Promise<CollectResult>
  /** The payer's page for a `requires_action` payment (mailed, and a Home row). */
  actionLink(r: { paymentId: string; returnUrl: string }): Promise<{ url: string; expiresAt: IsoZ }>
  /** Pay the payee (Stripe: a manual Payout on the connected account; iyzico: approve the item). Refuses past
   *  `deadline` (Invariant 2) and while the payee's payouts are disabled. Replaces `payout`; `hold` is gone — a
   *  hold is not releasing. */
  release(r: { idempotencyKey: string; paymentId: string; payee: PayeeRef; amount: Decimal; currency: string; deadline: IsoZ }): Promise<{ releaseId: string; at: IsoZ; state: 'released' | 'pending' }>
  refund(r: { idempotencyKey: string; paymentId: string; amount?: Decimal; reason: RefundReason }): Promise<{ refundId: string; state: 'refunded' | 'pending' }>
  /** The processor's ledger, a page at a time (`ops.processor_balance_tx` is filled from it, L3a). */
  balanceTransactions(r: { accountRef?: string; from: IsoZ; to: IsoZ; cursor?: string }): Promise<{ txns: BalanceTx[]; nextCursor: string | null }>
}

export interface InvoiceLine {
  label: string
  /** The NET of the line, in the invoice currency. */
  amount: Decimal
  /** Round 4 · Part 3 (lane L9; domain/fees/tax.ts): the tax the line carries, as T&E computed it — a ratio and the
   *  amount, to the cent. Absent under Stripe Tax (`taxRegime: 'us_stripe_tax'`), where Stripe computes it. */
  taxRate?: Decimal
  taxAmount?: Decimal
  /** GİB's exemption code on a zero-rated TR line (`302`, a service export). */
  exemptionCode?: string | null
}

/** Who an invoice is addressed to (Round 4 · Part 3, lane L9; `invoiceCustomerOf`, lib/invoicing/customer.ts) — a
 *  legal name and the tax facts, never a tenant UUID. A TR invoice needs `taxId` (+ `taxOffice` for a VKN); the issuer
 *  decides e-Fatura vs e-Arşiv from GİB's registry, `einvoiceAlias` is the party's own hint. */
export interface InvoiceCustomer {
  tenantId: string
  name: string
  kind: 'company' | 'person'
  /** ISO 3166-1 alpha-2 tax residency. */
  country: string
  taxIdKind: 'vkn' | 'tckn' | 'ein' | 'other' | null
  taxId: string | null
  taxOffice: string | null
  einvoiceAlias: string | null
  email: string | null
  address: { line1: string | null; line2: string | null; city: string | null; postalCode: string | null; country: string | null } | null
}

/** GİB's document for a TR invoice: e-Fatura to a registered taxpayer, else e-Arşiv; `ettn` is its UUID. */
export interface EInvoiceRef {
  kind: 'e_fatura' | 'e_arsiv'
  ettn: string
}

/** What the issuer answered. `issued`: the invoice exists with its number (and for TR its GİB document); `pending`:
 *  the issuer took it and is still filing (Paraşüt's e-document) — ask `document(invoiceId)` later. */
export interface InvoiceIssued {
  invoiceId: string
  number: string
  state: 'issued' | 'pending'
  /** The issuer's own id (Stripe `in_…`, Paraşüt's sales invoice id); the mock's is its invoice id. */
  providerRef: string
  einvoice: EInvoiceRef | null
  /** Stripe Tax only: what Stripe charged in tax, in the invoice currency. */
  taxCharged?: Decimal
}

/** The issued document, when the issuer has it: the number, GİB's reference, the PDF bytes. */
export interface InvoiceDocument {
  state: 'issued' | 'pending' | 'failed'
  number: string | null
  einvoice: EInvoiceRef | null
  pdf: { bytes: Uint8Array; mime: 'application/pdf' } | null
  /** Set when `state` is failed: a short code (/^[a-z][a-z0-9_.]{0,63}$/). */
  failureCode?: string
  taxCharged?: Decimal
}

export interface Invoicing {
  /** Fee invoiced separately, never netted. TR-resident party ⇒ TRY with `usdRef` (Invariant 7). Called OUTSIDE any
   *  transaction, after the pending row (0611) is written, under the row's key `fee:<assessment>:<side>` /
   *  `desk.fee_invoice:<deal>:<recovered>`: the same key is the same invoice at the issuer. */
  issue(req: {
    idempotencyKey: string
    customer: InvoiceCustomer
    lines: InvoiceLine[]
    currency: SettlementCurrency
    issuer: 'US' | 'TR'
    usdRef?: Decimal
    /** domain/fees/tax.ts TaxRegime — `us_stripe_tax` asks Stripe to compute the tax. */
    taxRegime?: 'tr_kdv_standard' | 'tr_export_exempt' | 'us_none' | 'us_stripe_tax'
  }): Promise<InvoiceIssued>
  /** The document behind an issued (or still-filing) invoice: number, GİB reference, PDF. */
  document(invoiceId: string): Promise<InvoiceDocument>
  status(invoiceId: string): Promise<'draft' | 'open' | 'paid' | 'void'>
}

// ── messaging ─────────────────────────────────────────────────────────────
/** One message to queue. `vars` carry the TRUE values. */
export interface MailMessage {
  to: string
  template: string
  locale: 'en' | 'tr'
  vars: Record<string, string>
  idempotencyKey: string
}

/** The Postmark stream a mail leaves on: transactional mail, or the broadcast stream a commercial mail must use. */
export type MailStream = 'transactional' | 'broadcast'

/** One mail as the dispatcher hands it to the transport: TRUE text (the sealed values opened), never stored again. */
export interface OutgoingMail {
  outboxId: string
  channel: 'email' | 'slack'
  /** An address, or for the chat leg the plan's recipient (`slack:<tenant slug>-alerts`, lib/report/alert-plan.ts). */
  to: string
  subject: string
  body: string
  stream: MailStream
  /** The catalogue id (a Postmark tag), or null for an internal operator mail (the pager's email fallback). */
  template: string | null
  /** Extra headers: List-Unsubscribe and List-Unsubscribe-Post on a commercial mail (RFC 2369, RFC 8058). */
  headers: Readonly<Record<string, string>>
}

/**
 * The mailer (Round 4 · Part 3 · Stage A, lane L2; ADR-0017 §3 decision 4; debt register #79). Two halves:
 *
 *   · QUEUE — `send` / `sendSlack` write one `ops.outbox_message` row (lib/mail/outbox.ts, the same for the mock and the
 *     real mailer): the body rendered with every bearer secret MASKED, and the true variables sealed in `sealed_vars`
 *     (lib/crypto/envelope.ts). Idempotent by the caller's key. `vars` carry the TRUE values — a real mailer delivers
 *     what it is given.
 *   · TRANSPORT — `deliver` is called by lib/mail/dispatch.ts only, after it opened the sealed values: the mock delivers
 *     nowhere (the row is the evidence), the real one posts to Postmark (email) or the tenant's Slack webhook (chat).
 *     `suppressionOf` re-fetches the provider's own suppression state for an address (null: this transport cannot tell).
 */
export interface Mailer {
  send(msg: MailMessage): Promise<{ outboxId: string }>
  /** `alert_channel = 'slack'`: the same outbox, channel 'slack'; the transport posts it to the tenant's webhook. */
  sendSlack(msg: MailMessage): Promise<{ outboxId: string }>
  deliver(mail: OutgoingMail): Promise<{ providerMessageId: string | null }>
  suppressionOf(q: { stream: MailStream; address: string }): Promise<boolean | null>
}

export interface InternalPager {
  /** `ops.internal_alert`: the "internal pager" (ingest_stale, Sev-2 recon breaks). The row is ALWAYS written; the real
   *  pager also sends Sev-1 and Sev-2 to PagerDuty Events v2, with an email to OPS_ALERT_TO when that fails (lane L2). */
  page(alert: { severity: 'sev1' | 'sev2' | 'sev3'; code: string; summary: string; ref?: string }): Promise<{ alertId: string }>
}

// ── reference data ────────────────────────────────────────────────────────
export interface FxSource {
  rate(base: string, quote: string, on: IsoDate): Promise<{ rate: Decimal; source: string; rateDate: IsoDate }>
}

// ── storage ───────────────────────────────────────────────────────────────
export interface BlobStore {
  /** Local directory in this build. Returns the sha256 the `core.document` row stores. */
  put(key: string, bytes: Uint8Array, mime: string): Promise<{ storageKey: string; sha256: string; byteSize: number }>
  get(storageKey: string): Promise<Uint8Array | null>
  exists(storageKey: string): Promise<boolean>
  /** The object's bytes as a stream, for a download that should reach the person as it arrives (Round 4 · Part 3,
   *  lane L7: "downloads streamed"; the real store is adapters/real/aws/s3.ts). Null when there is no such key. A
   *  caller that must verify the bytes before serving them (a hash it was saved against) uses `get` instead. */
  stream(storageKey: string): Promise<{ body: ReadableStream<Uint8Array>; byteSize: number | null } | null>
}

// ── third reconciliation leg ──────────────────────────────────────────────────────────
/* Not an adapter since Round 4 · Part 3 (lane L10). The provider's execution statement is the application's own record
   (`market.provider_billing_observation`, 0612, written by lib/actions/transfers/core/execution.ts) and the other side
   is the buyer's connector rows (`register.usage_line`, Layer 0) — both read by lib/jobs/recon.ts. The mock's copy of
   the settlement amount (`ProviderBillingObs`, mock.provider_billing_obs) was the tautology the plan removes. */

// ── rate limiting (`/r/[id]`, sign-in) ────────────────────────────────────
export interface RateLimiter {
  /** DB token bucket (`ops.rate_limit_bucket`). */
  take(bucket: string, key: string, cost?: number): Promise<{ allowed: boolean; remaining: number; resetAt: IsoZ }>
}

// ── the bundle ────────────────────────────────────────────────────────────
export interface Adapters {
  clock: Clock
  connectors: Partial<Record<ProviderKind, ProviderConnector>>
  csv: Record<string, CsvAdapter>
  attestation: Attestation
  secrets: SecretStore
  kyb: KybVendor
  sanctions: SanctionsScreen
  domainProof: DomainProof
  liveness: Liveness
  esign: Esign
  payments: Payments
  invoicing: Invoicing
  mailer: Mailer
  pager: InternalPager
  fx: FxSource
  blobs: BlobStore
  rateLimiter: RateLimiter
}

/* THE `MOCK_*` NAMES (round 3, plan "make it real" Part 4a; Round 4 · Part 3). Since Part 3 each adapter is chosen by
   `ADAPTER_<NAME>` (adapters/select.ts); the fourteen `MOCK_*` names below are the dev-only alias each switch still
   honours (`MOCK_X=1` reads as `ADAPTER_X=mock` in the dev tier, and is ignored in staging and production). `MOCK_CLOCK`
   is not an integration at all — it says whether the business clock is the pinned demo clock — and stays in
   `MOCK_FLAGS` because Admin › Test tools lists every switch the test world reads. */

/** The dev-only alias of each adapter switch, in adapters/select.ts `ADAPTER_NAMES` order. */
export const MOCK_ADAPTER_FLAGS = [
  'MOCK_PROVIDERS', 'MOCK_SECRET_STORE', 'MOCK_KYB', 'MOCK_SANCTIONS', 'MOCK_DOMAIN_PROOF', 'MOCK_LIVENESS',
  'MOCK_ESIGN', 'MOCK_PAYMENTS', 'MOCK_INVOICING', 'MOCK_MAILER', 'MOCK_PAGER', 'MOCK_FX', 'MOCK_BLOBS',
  'MOCK_ATTESTATION',
] as const
export type MockAdapterFlag = (typeof MOCK_ADAPTER_FLAGS)[number]

/** Every MOCK_* switch: the fourteen adapters, then the demo clock (Test tools lists them all). */
export const MOCK_FLAGS = [...MOCK_ADAPTER_FLAGS, 'MOCK_CLOCK'] as const
export type MockFlag = (typeof MOCK_FLAGS)[number]
