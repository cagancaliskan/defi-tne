# Round 4 · Part 3 — The real platform (planner's detail; the plan file "PART 3" is the approved condensed version)

## Payments interface v2 (adapters/types.ts)
type Processor = 'stripe' | 'iyzico' | 'mock'
interface PayerRef { processor: Processor; customerRef: string; methodRef: string }
interface PayeeRef { processor: Processor; accountRef: string }
type CollectResult =
  | { state: 'collected'; paymentId: string; collectedAt: IsoZ }
  | { state: 'pending'; paymentId: string; why: 'processing' | 'requires_action' }
  | { state: 'failed'; code: 'card_declined' | 'insufficient_funds' | 'authentication_required' | 'processor_error' }
interface Payments {
  onboardPayee(r: { tenantId; processor; country; returnUrl; refreshUrl; idempotencyKey; prefill? }): Promise<{ accountRef; hostedUrl: string | null; expiresAt: IsoZ | null }>
  payeeStatus(accountRef: string): Promise<{ payoutsEnabled: boolean; requirementsDue: string[]; externalAccount: { ref; last4; holderName; country; bankName } | null }>
  addPaymentMethod(r: { tenantId; processor; customerRef?; methods: ('card'|'bank_debit')[]; returnUrl; cancelUrl; idempotencyKey }): Promise<{ customerRef; hostedUrl; sessionRef }>
  paymentMethodStatus(methodRef: string): Promise<{ state: 'verified'|'pending'|'failed'; kind; brand?; last4? }>
  collect(r: { idempotencyKey; payer: PayerRef; payee: PayeeRef; amount: Decimal; currency; ref; offSession: true }): Promise<CollectResult>
  actionLink(r: { paymentId; returnUrl }): Promise<{ url; expiresAt }>
  release(r: { idempotencyKey; paymentId; payee: PayeeRef; amount; currency; deadline: IsoZ }): Promise<{ releaseId; at: IsoZ; state: 'released'|'pending' }>
  refund(r: { idempotencyKey; paymentId; amount?; reason }): Promise<{ refundId; state: 'refunded'|'pending' }>
  balanceTransactions(r: { accountRef?; from: IsoZ; to: IsoZ; cursor?: string }): Promise<{ txns: BalanceTx[]; nextCursor: string | null }>
}
`hold` is gone (Stripe: not releasing, manual payouts; iyzico: not approving the item).

## Other interfaces v2
KYB: startCase(input, tier, {externalRef}) → {caseId, status:'pending'}; hostedLink(caseId, {locale, ttlSec}) → {url, expiresAt}; poll(caseId). Liveness: start → {sessionId, hostedUrl}. Sanctions: screen(subjects, {reason}) → {status:'complete', hits…} | {status:'pending', caseRef}. Esign: sign(envelopeId, act: SigningAct) replaces mock countersign; lib/auth/signing-act.ts signingActOf(session, role) = user id, name, email, IP (lib/auth/client-ip.ts), user agent, session hash, MFA time; seeds use seedSigningAct(). Connectors: ProbeResult.writeCapable boolean|'unknown' + scopesVerified. Mailer: send receives true vars; catalogue class + sealedVars. Chat: post(secretName, text). Attestation: real for azure_ptu, bedrock_pt; weak otherwise.

## Mock code leaving product code
instrumentVerifies (market-buyer/{payment-method,steps}.ts) → payments.paymentMethodStatus or the webhook · PayoutRefusedError/InvoiceCurrencyError (transfers/run.ts) → @/adapters/errors · MOCK_ADAPTERS/READ_ONLY_SCOPES/secretNameFor/secretPrefix (register/sources.ts, settings/_sheets/connect.tsx, db/seed/register.ts, scripts/gen-fixtures.ts, market-seller/wizard.ts) → @/adapters/shared/providers · template list (adapters/mock/templates.ts, interpolate.ts via lib/report/mail.ts) → lib/mail/catalogue.ts + lib/mail/render.ts · RATE_LIMIT_BUCKETS (lib/report/link.ts) → @/adapters/shared/rate-limit · mockSql (lib/queries/admin/mocks.ts) → adapters/mock/panel.ts (allowed) · fixtureSlugFor → seed/mock only; real secret names te/<tenantId>/<adapter>/<attempt>. Allowed importers of adapters/mock/**: db/seed/**, scripts/gen-fixtures.ts, tests/**, adapters/mock/panel.ts via lib/queries/admin/mocks.ts.

## Lane ownership (opus unless noted)
L0 governance (sonnet): CLAUDE.md, docs/adr/0017 §3, docs/connect-list.md, docs/ownership.json (new Q-platform package + 13xx range), docs/debt-register.md, .env.example, job-kind files, domain/enums.ts JOB_KIND, lib/jobs/registry.ts DEFERRED rows, vercel.json cron rows.
L1 adapter core: adapters/{types,index,select,errors}.ts, adapters/shared/**, adapters/mock/**, mock payments v2 + mock identity async migrations, app/[locale]/dev/mock-hosted/**, lib/env/**, the 10 tier call sites (lib/clock.ts, lib/db/withSession.ts, lib/db/client.ts, lib/auth/{server,mfa}.ts, components/app/shell-data.ts, admin tools page, lib/env/secret.ts, lib/jobs/audit.ts), mock-import swaps in lib/report/link.ts, lib/queries/admin/mocks.ts, db/seed/register.ts, scripts/gen-fixtures.ts, tests/unit/adapters/**, tests/contract/_harness/**, scripts/record-vendor.ts, perimeter tests no-mock-imports, egress, no-third-party-browser, csp-exact, webhook-verifiers.
L2 webhooks/mail/chat/pager: webhook inbox + outbox dispatch migrations, app/api/webhooks/**, lib/webhooks/**, lib/mail/**, lib/queries/auth/{outbox,redact-links}.ts (carve-out), lib/report/mail.ts imports, lib/jobs/alerts.ts, adapters/real/{postmark,pagerduty,slack}/**, contract tests, mail-dns runbook.
L3a transfers money path: lib/actions/transfers/** (incl. e-sign call sites + run.ts errors), lib/jobs/{transfers,recon}.ts, lib/transfers/processor-route.ts, lib/ledger/**, processor operations + balance cache migrations.
L3b onboarding + payment method: lib/actions/market-buyer/{payment-method,steps,buy}.ts, lib/actions/onboarding/payout*.ts, app/[locale]/{go,back}/**, settings/{billing,payout}/**, payment-method + payout-account migrations, payment/payout webhook handlers, messages.
L3c processor adapters (stage F): adapters/real/{stripe,iyzico}/**, tests/contract/{stripe,iyzico}/**, fixtures.
L4 identity: adapters/real/sumsub/**, lib/actions/onboarding/kyb.ts, lib/actions/auth/{representative,waitlist}.ts, lib/actions/compliance/{kyb,vendor-verdict}.ts, lib/jobs/compliance.ts, representative async + kyb vendor verdict (+ sanctions fallback) migrations, pending-state UI, contract tests.
L5 e-sign + probe receipt: esign app tables, probe receipt, mock drop migrations; adapters/real/esign.ts, lib/auth/signing-act.ts, market-seller/{listing,signatures,wizard}.ts, desk/{deals,standing-statement}.ts (e-sign lines only), db/seed/market-seller.ts.
L6 FX (sonnet): fx observation migration, adapters/real/fx/**, lib/jobs/fx.ts, scripts/fx.ts, TCMB + ECB XML fixtures.
L7 storage + secrets: secret envelope + upload sessions migrations, adapters/real/aws/**, lib/crypto/**, app/api/uploads/**, components/app/chunked-upload.tsx, lib/actions/register/{csv,order-form-handler}.ts + forms, next.config.ts body limits, lib/jobs/audit.ts shipTarget, docker-compose.yml (MinIO), scripts/blobs-migrate.ts, kms-kill-switch runbook.
L8 platform: db/roles.sql, lib/db/{client,migrate,urls}.ts, scripts/{migrate,db-bootstrap,smoke,env-check,migration-lint}.ts, runtime-without-migrator migration, lib/jobs/{retention,register}.ts (migrator lines), .github/workflows/**, vercel.json (non-cron parts), app/api/health/**, instrumentation.ts, lib/log.ts, db/seed/{scenario,reference,index}.ts (production scenario), operations runbooks.
L9 invoicing + tax (opus adapters / sonnet UI): tenant tax identity + fee invoice tax migrations, domain/fees/tax.ts, lib/jobs/invoice.ts, adapters/real/{stripe-invoicing,parasut}/**, the Settings tax-details sheet, lib/actions/desk/deals.ts invoice block, invoiceCustomerOf.
L10 connectors/attestation/third leg: provider account connection + commitment provider ref + provider billing observation migrations, adapters/real/{connectors,attestation}/**, settings/_sheets/connect.tsx, lib/actions/register/{sources,connect-core}.ts, the provider execution form, domain/reconcile/** obligation check, the five P4b runbooks (stage H edits execution.ts/recon.ts after L3a).
L11 legal + public pages (sonnet): app/[locale]/legal/**, messages/*/legal.json, site-footer.tsx, legal-keys.ts, budget/census/route rows.
Gate: opus; fable only on cross-lane failures. Shared-file order: L3a owns the transfers e-sign sites; L10 edits execution.ts/recon.ts only in stage H; L9 plugs domain/fees/tax.ts into L3a's pending invoice rows (interface agreed day 1 of stage A); L7 lands lib/crypto/envelope.ts first (local-key mode) for L2.

## Stages A–J, env names, tests, CONNECT LIST rows, ADR-0017 outline, risks — in the plan file "PART 3".
