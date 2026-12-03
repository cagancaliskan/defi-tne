# Founder stop 3 — Round 4 · Part 3 · stage A (draft; grows per batch; final after batch 6 + the gate)

## What stage A built without a single key (every vendor call is a named "not built" refusal until its stage)
- L0 governance: migration numbers settled, 7 platform job kinds + crons, Q-platform ownership, ADR-0017 §3 draft with F1–F31, CONNECT LIST rows 1–38, `.env.example` names, `pnpm env:check` (names only, never values).
- L1 adapter core: one switch per adapter (`ADAPTER_<NAME>=mock|real`; e-sign `first_party|qualified`), tiers dev/staging/production, the ONE outbound HTTP path with a per-vendor allowlist, hosted-page hops (`/go`, `/back`) with mock pages, payments v2 + identity v2 interfaces, the contract-test harness, perimeter tests (no mock imports, egress, CSP exact, webhook verifiers).
- Batch 1: envelope encryption (local key in dev, KMS in hardened tiers), secret store + upload sessions, chunked uploads, S3/KMS adapters, FX live-ready (TCMB + ECB on recorded fixtures).
- Batch 2: webhook inbox + route + verifiers (Stripe, Sumsub, iyzico, Postmark), outbox dispatcher with sealed variables, suppression list, İYS hold, one-click unsubscribe, pager + Slack stubs, mail DNS runbook; the four legal pages (counsel's sections marked pending).
- Batch 3: the money path (every processor call writes an intent row first and runs after commit; routing by book and payee residency; the day-28 refund clock with a two-person 'Refund now' sheet under a halt; Stripe/iyzico webhook handlers); identity on Sumsub's hosted pages (applicant doors, T1 auto-clear on GREEN, the video check door, kyb_poll).
- Batch 4: the payout-account and payment-method hosted hops (the Buy sheet's card step hops out and back; the processor-verified account becomes the trusted payout account with four-eyes, re-KYB and the 24 h hold); first-party e-signature LIVE-READY (every signature written only through one database function that refuses an unnamed signer, a hash mismatch and an empty group).
- Batch 5: platform (Neon URLs pooled/direct, roles without passwords, `db:bootstrap` per tier, the runtime never needs the migrator, the deploy workflow with your approval gate, migration lint, the production reference seed, health endpoint, Sentry server-only, eight runbooks) + invoicing/tax (KDV and export rules, tenant tax identity in Settings › Company, Stripe Invoicing and Paraşüt stubs, the issue job; the provider share is no longer planned as a sales invoice — your line).
- Batch 6: the five provider connectors (Anthropic/OpenAI under a GET-only allowlist with action pins; Azure, AWS and GCP keyless by grant), honest probes, strong attestation for Azure PTU and Bedrock, the provider's execution statement as the third reconciliation leg (one-sided until connector rows carry the provider's reference — your pilot decides).
- The seams lane (running): sixteen cross-lane leftovers (signing with the document hash, the two mails, the Ask sheet's way back, offer-aware eligibility, the hosted-hop journeys, the dispute close, Slack webhook settings, the Vercel pool, key rotation, the Sentry transport, scopes, a mock table drop, the provider reference fields).

## Decisions taken (reversible)
- Sealing never fails an enqueue: a row that cannot be sealed stores the masked body and is never sent on a real transport.
- Webhook payloads from Sumsub and Postmark are nulled once processed (personal data never lingers).
- The MinIO round trip could not run on this machine (image not pullable); the S3 proof moves to stage C on real S3.
- The prices subscriber unsubscribe is a POST endpoint (RFC 8058 one-click) built now, not with the real mailer.
- A closed Stripe dispute is not lifted automatically: it pages Sev-2 and a person clears it (your F8 decides whether that becomes automatic).
- The two-step recovery table stays unreadable to the regulator (no tenant data in it); say the word and it becomes a grant.

## Lines only you can give (nothing waits on them until stage B)
F1–F10 defaults stand as the plan proposes; F11–F16 (GitHub Environments, Vercel Pro, Neon ×2, DNS, Sentry, Better Stack) unblock stage B; the rest as they come. Keys only into Vercel/GitHub Environments or the local `.env`.
