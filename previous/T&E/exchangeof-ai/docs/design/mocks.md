# The mock adapters — every deterministic trigger

Owner: **P4a**. Code: `adapters/index.ts`, `adapters/mock/**`, `adapters/fixtures/**`,
`scripts/gen-fixtures.ts`, `db/migrations/1201_mock_state.sql`, `lib/db/schema/mock.ts`.
Interfaces: `adapters/types.ts` (P0's, single owner).

Every integration in this build is mocked (founder decision "Integrations"). Two rules hold
without exception, and everything below is a consequence of them:

1. **DB-backed.** State lives in schema `mock` (and, where the table is the product's own,
   in `ops.*` / `register.*`). A Server Action in one request, a job in another process and
   a Playwright click in a third see the same envelope, the same payment, the same outbox
   row. Nothing is held in memory.
2. **Input-keyed, never random.** An outcome is a function of the string that was passed in.
   The trigger strings below are the whole vocabulary; `adapters/mock/rules.ts` is where each
   one is decided, as a pure function, and `tests/unit/adapters/mock/rules.test.ts` has a
   line for each.

A production build has no mock state: migration 1201 drops schema `mock` when it runs with
`app.env = 'production'`, and `adapters()` refuses to construct a mock bundle when
`APP_ENV`/`NODE_ENV` is `production`.

---

## The table

| Adapter | Trigger input | Resulting state | Where to see it |
|---|---|---|---|
| `ProviderConnector.probeScopes` | secret value starts `sk-write-` | `writeCapable: true` → connect flow refuses, logs the prefix to `register.connector_refusal` | `/register/sources/new` · `/admin/mocks` |
| | starts `sk-ant-api03-` or `sk-proj-` | `requestPathKey: true` → refused as a **fraud signal** (Invariant 1); prefix logged, value discarded | `/register/sources/new` · `/compliance/tm` |
| | anything else (`sk-ant-admin-`, `sk-admin-`, …) | the PRD §2.2.1 read-only scopes for that provider, and nothing a `read_only_scopes` CHECK would refuse | `register.provider_account.granted_scopes` |
| `ProviderConnector.fetchWindow` | `te/<tenantSlug>/<adapter>` + window | rows from `adapters/fixtures/<provider>/<tenantSlug>.csv` inside the window | `/register/sources` · `/register` |
| | window touches **2026-07** on `azure_foundry/northwind` | `statementVersion: 2` (PRD §2.2.2 restatement — a new version, never an UPDATE) | `register.ingest_run` |
| | `google_vertex` on `seller-02` | `earliestAvailable` = the enable date; nothing before it exists | GCP-not-backfilled card, `/register/sources` |
| | Northwind + `azure_foundry`, 2026-06-11 → 06-16 | six days simply absent → completeness < 100% | `/register` completeness, the report |
| `ProviderConnector.statedInvoiceTotal` | `YYYY-MM` | the provider's stated total from `<tenant>.invoices.json` | `/desk/reconciliation`, the report |
| `Attestation.poll` | commitment ref contains `FAIL-ATTEST` | `result: 'fail'` always | `/market/listings/[id]` · `/compliance/reverification` |
| | `mock.attestation.fail_after` in the past | `result: 'fail'` → the 24h re-poll job suspends listings within one cycle | `/admin/clock` then `/market/listings` |
| | instrument `openai_gc` / `anthropic_pt`, no probe receipt | `strength: 'weak'` (08 §2.2 — no read-only capacity surface) | listing wizard, attestation card |
| | a `register.probe_receipt` row for that ref (0212, the application's record since lane L5; read through `register.probe_receipt_on_file`) | `strength: 'strong'` — the seller's own local probe, uploaded as a document; the app never sees a key | `/signatures`, `market.seller_probe_receipt` |
| | a commitment id with no `mock.attestation` row | the register's own record (`mock.provider_commitment`, 1203): `active`, remaining = the amount (dollar instruments) or floor(amount / committed rate) (unit instruments), default strength; `expired` once `ends_on` is past | a commitment entered through the UI, then the listing wizard |
| | a ref that is no commitment id | `status: 'not_found'`, `result: 'fail'` (a refusal, not an exception) | listing guard REF state |
| `SecretStore.withSecret` | an open `ops.halt` with scope `secret_reads` or `all` | **refuses** every read (CB7 kill switch, 08 §11) | `/compliance/halts` |
| | a revoked name | behaves as if it never existed; the stored material is emptied | `/register/sources/[id]` |
| | any name | the value reaches the callback only; never returned, never logged (`lib/log.ts` redaction) | — |
| `KybVendor.startCase/poll` | legal name contains `FAIL-KYB` | `status: 'failed'` + findings `identity_document_mismatch`, `registry_record_not_found` | `/compliance/kyb/[orgId]` |
| | payout-account name ≠ entity name | `bankAccountInOwnName: false` → four-eyes + re-KYB (08 §6) | `/compliance/payouts` |
| | tier `T2` / `T3` | findings `ubo_register_checked` / `+ adverse_media_screened` | `/compliance/kyb/[orgId]` |
| | anything else | `cleared`, UBOs returned **from the submitted input** | `/onboarding/kyb` |
| `SanctionsScreen.screen` | subject name contains `SANCTIONED` | `hit`, score `1.0000`, list + `listVersion` stamped → halts settlement | `/compliance/sanctions` |
| | contains `SANCTION-NEAR` | `near_miss`, deterministic score in `0.72–0.94` | `/compliance/sanctions` disposition queue |
| `DomainProof.challenge/verify` | any domain | TXT value `te-verify=<hash of the domain>` — same value on every reset | `/onboarding/profile` |
| | record ≠ the issued one, or the challenge has expired (14 days) | `verified: false` | `/onboarding/profile` |
| | a free-mail domain (`gmail.com`, …) | `verified: false` | signup + onboarding |
| `Liveness.start/result` | subject name contains `FAIL-LIVENESS` | `failed` | `/onboarding/kyb` (T2) |
| `Esign` — **no mock since lane L5** (deviation 7): `ADAPTER_ESIGN=mock` answers with the first-party implementation (adapters/real/esign.ts, `core.esign_*`, 0053) | | | |
| `Esign.createEnvelope` | same document sha256 + same signers | the same envelope id (a retried action makes one envelope) | `/signatures` |
| `Esign.sign` | every `signer` has signed | `signed` | `/signatures` |
| | every `signer` **and** every `countersigner` has signed | `countersigned`; `countersignatureRef` = **the document's sha256**; `completionSha256` stamped | `/signatures`, `market.evidence_pack` |
| | a person not named in that role · a declined envelope · another document sha256 | refused (`EsignRefusedError` `not_named` · `declined` · `hash_mismatch`) | `/signatures` |
| `Payments.collect` | same `idempotencyKey` | one payment, the same `paymentId` (Invariant 23) | `/market/matches/[id]` |
| `Payments.payout` | `deadline < clock.now()` | **refused**, code `past_deadline` — the live 28-day demonstration (03 §5; Invariant 2) | `/admin/clock` +28d, then `/market/settlements` |
| | an active `hold_until` | refused, code `hold_active` (first-payout 24h hold, 08 §6) | `/compliance/payouts` |
| | same key again after paying | the same `payoutId` and `paidAt` | `/market/settlements` |
| `Payments.refund` | reason `expired \| refused \| failed_execution \| withdrawn` | state `refunded`, reason recorded, one `balance_tx` | `/market/matches/[id]` |
| `Payments.balanceTransactions` | a window | every collect / payout / refund, keyed on the slice's business ref — the processor leg of the three-way recon (05 §4.4) | `/desk/reconciliation` |
| buyer payment method (`instrumentVerifies`) | last four digits `0000` | added, never verified — `verified_at` stays null and the eligibility gate still asks for a verified method; any other digits verify in the same request as the add (round 3, Part 4c) | `/settings` payment-method sheet · the Buy sheet |
| `Payments` v2 `onboardPayee` / `payeeStatus` (1204) | a new idempotency key | an account `acct_…`, payouts **disabled**, a hosted onboarding URL (the mock hosted page `payout-account`) | `/dev/mock-hosted/payout-account` |
| | the person finishes the hosted page | payouts enabled, the verified payout account (holder, last four, country, bank) returned by `payeeStatus` | `payeeStatus` · `mock.payee_account` |
| `Payments` v2 `addPaymentMethod` / `setupSessionStatus` | the person types four digits on the hosted page | a method `pm_…`; ending `0000` it never verifies (state `failed`) | `/dev/mock-hosted/payment-method` |
| `Payments` v2 `collect` | method ending `3155` | `pending` / `requires_action` until the payer finishes `actionLink` (the hosted page `payment-action`); failing it there → `failed` / `authentication_required` | `/dev/mock-hosted/payment-action` |
| | method ending `9995` / `0002` | `failed` / `insufficient_funds` · `failed` / `card_declined` (answered, not thrown) | — |
| | any other verified method; the same key again | `collected`, one `balance_tx` with the payee's account; the same answer on a replay | `mock.payment` |
| `Payments` v2 `release` | the payee's payouts disabled · a payment not collected · `deadline < now` | refused: `payee_payouts_disabled` · `not_collected` · `past_deadline` (Invariant 2) | — |
| `Payments` v2 `adoptParty` (mock only; lane L3a) | money moves for a payment method or payout account recorded before Part 3 (the typed-card flow, the seeds, a test's world) | the mock processor adopts it under the app's own reference: the method verified unless it ends `0000`, the payee account with payouts enabled and the payout account as its external account; the app's `market.processor_party` row says `origin = 'adopted'`. A real processor never adopts — such a party is refused (`payer_payment_method_missing` / `payee_account_missing`) | `market.processor_party` · `mock.payment_method` · `mock.payee_account` |
| `KybVendor.startCase` v2 (1205) | opened with `{ hosted: true }` | `pending` until the person finishes the hosted page `verify`; then the verdict decided at start (`FAIL-KYB` still fails) | `/dev/mock-hosted/verify` |
| `Liveness.start` v2 (1205) | started with `{ hosted: true }` | `pending` until the hosted page `liveness` is finished; then `passed`, or `failed` for `FAIL-LIVENESS` | `/dev/mock-hosted/liveness` |
| `SanctionsScreen.screen` v2 (1205) | a subject name contains `SCREEN-PENDING` | `pending` with a `caseRef`; the next `result(caseRef)` completes it, hits included | `mock.sanctions_case` |
| `Invoicing.issue` | `issuer: 'TR'` with `currency: 'TRY'` + `usdRef` | invoice `TE-TR-nnnnnn`, stable in the idempotency key | `/market/invoices` |
| | any other issuer/currency pairing, or TRY without `usdRef` | **refused** (Invariant 7; 03 §4) | — |
| `Invoicing.issue` (Round 4 · Part 3, L9) | a TR customer with no VKN/TCKN, a VKN with no tax office, or a name that is a UUID | `InvoiceCustomerError` (the app holds such an invoice `tax_identity_missing` before it asks) | Settings › Company › Invoice details, Home's `invoice` row |
| `Invoicing.issue` (L9) | `issuer: 'TR'` and the customer's `einvoiceAlias` set / unset | GİB document `e_fatura` / `e_arsiv`, ETTN = uuid v5 of the key | the invoice row (0611) |
| `Invoicing.document` (L9) | any issued mock invoice | a one-page PDF saying "MOCK INVOICE - NOT A TAX DOCUMENT", stored as `core.document` kind `fee_invoice_pdf` | the invoice row's `pdf_document_id` |
| `Mailer.send` | a template id in `adapters/mock/templates.ts` | one `ops.outbox_message` row, channel `email`, idempotent by key | `/admin/mocks` outbox |
| | a template id **not** in the catalogue | refused, `unknown_mail_template` | — |
| | no `messages/<locale>/mail.json` entry yet (P5-J) | a placeholder body naming the template and its variables — visible, never silent | `/admin/mocks` outbox |
| `Mailer.sendSlack` | any catalogued template | the same outbox, channel `slack` | `/admin/mocks` outbox |
| `InternalPager.page` | `sev1 \| sev2 \| sev3` + code | one `ops.internal_alert` row | `/desk/register-ops` |
| `FxSource.rate` | a date with no row (weekend, holiday) | the nearest **prior** date's rate, and `rateDate` says which | TRY invoices, `usage_line.cost_usd_ref` |
| | an unseeded pair | throws `fx_rate_missing` — a missing rate is never silently zero | — |
| `BlobStore.put` | the same bytes under the same key | one blob; `sha256` is what `core.document` stores | `/market/evidence/[packId]` |
| `ProviderBillingObs.record` (retired) | retired (Round 4 · Part 3, lane L10): it copied the transfer amount, so the leg reconciled the ledger with itself | the third leg is now the provider's own statement on the execution form (`market.provider_billing_observation`, 0612) against the buyer's connector rows (`lib/jobs/recon.ts`); `mock.provider_billing_obs` is no longer written | `/desk/reconciliation` |
| `RateLimiter.take` | bucket over its ceiling in the window | `allowed: false` with `resetAt` | `/r/[id]`, sign-in |
| `Clock` | `MOCK_CLOCK=1` + a row in `ops.clock_override` | that instant, in TypeScript AND in `ops.now()` | `/admin/clock` |
| | `MOCK_CLOCK=1`, no override row | `CLOCK_EPOCH` | — |

---

## State tables (`db/migrations/1201_mock_state.sql`, schema `mock`)

`secret` · `kyb_case` · `sanctions_list` (fixture entries, including the `SANCTIONED*` and
`SANCTION-NEAR*` names) · `payment` · `balance_tx` · `invoice` · `attestation` · `domain_proof` ·
`liveness` · `blob`. (`esign_envelope`, `esign_signature` and `probe_receipt` left in 1206,
lane L5: copied to `core.esign_*` (0053) and `register.probe_receipt` (0212), then dropped; `provider_billing_obs` left in 1207
(SEAMS lane): the third leg is now market.provider_billing_observation (0612).)

Three things the mocks deliberately do **not** own, because the product does:

- **FX** reads `register.fx_rate` (P1's table, seeded daily USD/TRY). An FX rate on a TRY
  invoice is a cited observation with a source and a date, not a stand-in.
- **The outbox and the pager** write `ops.outbox_message` and `ops.internal_alert`. The
  outbox is a product surface (`/admin/mocks`, `register.alert_delivery`); a mock that
  swallowed mail would delete the evidence that the alert fired.
- **The rate limiter** uses `ops.rate_limit_bucket`. Serverless has no in-memory state, so
  the bucket must be in the database or the limit does not exist (critic C25).

**Blobs are `bytea` in `mock.blob`, not a local `.blobs/` directory.** A directory is not
shared by the Playwright process, the job runner and the dev server, and `pnpm db:reset`
would leave orphans behind; bytea keeps the evidence pack and the database in one lifecycle.

---

## The secret-name convention

The application stores only a NAME (`register.provider_account.secret_name`). The mock
vault needs a tenant to choose a fixture, so the name carries it:

```
te/<tenantSlug>/<adapter>        e.g.  te/northwind/azure_cm_export
```

`secretNameFor(slug, adapter)` / `parseSecretName(name)` in `adapters/mock/rules.ts`.
Adapters: `anthropic_admin_api` · `openai_admin_api` · `azure_cm_export` · `aws_cur_v2` ·
`gcp_billing_export`.

---

## Fixtures

`adapters/fixtures/<provider>/<tenantSlug>.csv` (CanonicalRow lines) and
`<tenantSlug>.invoices.json` (the provider's stated monthly totals, the GCP enable date, the
restated month). **Committed**, because they are deterministic output of a seeded PRNG and a
clean clone must produce byte-identical numbers — otherwise the walkthrough narrates a figure
that is true only on one machine.

Regenerate: `pnpm tsx scripts/gen-fixtures.ts` (reads `SEED_RNG` and `CLOCK_EPOCH`; running it
twice is byte-identical). `adapters/fixtures/index.ts` carries `FIXTURE_TENANTS` — the slug,
the connectors, the history length and the reconciliation outcome for every seeded tenant.
`db/seed/tenants.ts` should import it rather than repeat the slugs.

The shaped exhibits, and the page each one exists for:

| Exhibit | Where | Why |
|---|---|---|
| weekly seasonality, one 5-day launch spike, a growing book | every pair | the usage charts and `strand-v0`'s forecast have a shape to fit |
| six missing Azure days, 2026-06-11 → 06-16 | `azure_foundry/northwind` | completeness < 100%, and the report says so |
| a restated month (2026-07, `statement_version 2`) | `azure_foundry/northwind` | the ingest's idempotency key changes with the version; the chaos replay stays at 0 new rows |
| GCP not backfilled (export enabled ~118 days before the epoch) | `google_vertex/seller-02` | the connect flow must say so immediately (PRD §2.2.2) |
| 20 days of history | `anthropic/greenfield-ai` | the stranding forecast must **refuse** (< 28 days) |
| closed month reconciles **+0.21 %** | `northwind` (all connectors) | pass band (≤ 0.5 %) |
| closed month reconciles **+1.30 %** | `seller-03` | warn band (0.5 %–2 %) |
| closed month reconciles **+2.40 %** | `seller-04` | block band (> 2 %) — the report refuses a dollar headline |
| a served-provider column | `aws_bedrock/seller-01` | routing substitution is visible (PRD §2.2.1) |
| a reference quantity beside every token quantity | `azure_foundry/*` | `usage_line.qty_reference` → `tokenizer_delta_pct` |
| five customer tenants with an Azure connector | `seller-01…05` + others | the provider briefing and the digest decile refuse below five (critic D29) |

The per-class unit rates in `scripts/gen-fixtures.ts` are **synthetic fixture inputs**, not
corpus prices. The only cited ratios are PRD §2.3.1's cache-read 0.1× and the 5m/1h cache
write relation. Real posted prices enter the system as seeded `price_point` rows from the
website's cited captures (critic G49), never from here.

---

## Tests

- `tests/unit/adapters/mock/rules.test.ts` — every trigger string, determinism, the scope
  matrix, the payout-deadline boundary, date arithmetic with no `Date`.
- `tests/unit/adapters/mock/fixtures.test.ts` — the reconciliation targets hold exactly, all
  eleven billing classes appear, the six missing days, the one restated month, the GCP start.
- `tests/unit/adapters/mock/templates.test.ts` — the catalogue covers all eight `ALERT_TYPE`
  values and every letter a lifecycle rule sends; no body text in the adapter.
- `tests/db/mock-adapters.test.ts` — the state machines against a real Postgres (its own
  clone of the migrated template): CB7 refusal, revocation, the restatement version, the
  payout refusal past the deadline, the hold, idempotent collect / refund / invoice / mail,
  the countersign sequence, FX fallback, the token bucket, the third recon leg.
