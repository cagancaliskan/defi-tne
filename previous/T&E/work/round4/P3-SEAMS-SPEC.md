# Round 4 · Part 3 · Stage A — the SEAMS lane (after batch 6; one opus lane, alone)

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. Rules as `P3-STAGE-A-SPEC.md` (dbtest.sh; no Playwright — end with
PLAYWRIGHT_FOR_ORCHESTRATOR; EN+TR; no install; no keys). READ `P3-CONTRACTS.md` (every batch) first. These are the
cross-lane items the batches handed up; each names its owner area. Do them all, smallest correct change each:

1. **signing.ts 4th argument (E-transfers, from L5):** `lib/actions/transfers/core/signing.ts signEnvelope(envelopeId, actor,
   role)` gains an optional `{ documentSha256?, consent? }` so the three transfers sites (match.ts signBuyerOrder,
   buyer-confirmation.ts, evidence.ts signSettledPrice) sign with the document hash and the consent key they show, not the
   default ESIGN_CONSENT; unit tests beside them.
2. **The `payment.action_required` mail (E-transfers + mail catalogue, from L3b):** catalogue id `payment.action_required`
   (class transactional; vars name, instrument, url = `/go/payment-action?id=<sliceId>`; NO sealed var), bodies EN+TR in
   messages/*/mail.json, queued once per operation (idempotency key `payment_action:<processor_operation id>`) to the payer
   organisation's buying seats when a collect records `pending` with `requires_action`; the mail golden pin moves 69 → 70
   and `tests/golden/report/mail.test.ts` goldens are regenerated with its documented flag (this lane MAY run that one golden).
3. **The liveness mail (from L4):** `identity.liveness_link` (transactional; vars name, url = `/go/liveness?id=<checkId>`),
   'Send the link to my phone' button on the verify sheet (plain anchor/POST, no coloured edge); pin 70 → 71 in the same
   golden regeneration as item 2.
4. **The Ask sheet's way back (D-market-buyer, from L3b):** `/go/payment-method` returns to the Ask-for-prices sheet keyed by
   instrument — carry the instrument (or the listing's instrument) in the return hint so `/back/payment-method` lands on
   `routes.market.ask(instrument)` when the hop started there.
5. **Offer-aware eligibility (D-market-buyer + E-transfers, from L3b):** a buyer whose only verified method sits at the OTHER
   processor must not pass the Buy sheet nor the match for this trade: `eligibility.ts` and `match.ts buyerEligibility` check
   a verified method at `processorFor(trade)`; refusal `payment_method_processor_mismatch` (EN+TR sentence, ≤ 15 words).
6. **match.ts:205 same-instrument check (from L3b):** compares `buyer_payment_method.processor_ref` to
   `trusted_payout_account.processor_external_account_ref` — never equal across processors; compare a processor
   fingerprint when both carry one, else skip with a Sev-3 note; unit test.
7. **The e2e journeys for the hosted hops (the orchestrator's files — you may edit e2e/** for THIS item):**
   `e2e/journeys/full-lifecycle.spec.ts` ~304 fills `buy-last4`, which no longer exists: press `a[data-go="payment-method"]`,
   complete the mock hosted page, return; Settings › Payments 'Change…' on the door; keep every other journey as is.
8. **The dispute close (B-desk/H-compliance, founder F8 pending — build the manual path only):** a compliance sheet act
   'Dispute settled: won | lost' that sets `settlement.dispute_state` and clears the release blocker; audit row; EN+TR.
9. **The Slack webhook URL (settings, from L2, row 9):** Settings › Connections row 'Slack notifications' storing the
   tenant's incoming-webhook URL in the secret store under `te/<tenant slug>/slack_webhook` via withSecret; a test
   message button that only queues (no network in stage A).
10. **attachDatabasePool (Q-platform, from L8):** decide and do: add `@vercel/functions` (ONE pnpm install — this lane may)
    and call `attachDatabasePool(runtimeSql())` in lib/db/client.ts under VERCEL=1 if postgres.js is a supported pool shape
    (check the package's types); else keep L8's poolOptions() stand-in and record why in docs/runbooks/deploy.md.
11. **UBO_NAME_KEY_PREVIOUS (identity/onboarding, from L8):** the name-hash reader tries the current key then the previous
    (lib/identity/record.ts, lib/actions/onboarding/profile.ts); a re-hash job step in the rotation runbook's script; the
    env name is already in ENV_GROUPS.
12. **Sentry transport (Q-platform, founder's line pending — build the literal rule):** a custom Sentry transport through
    vendorFetch with a 'sentry' VendorRule on the ingest host from the DSN, so no server-side vendor call bypasses
    adapters/shared/http.ts; keep the DSN check.
13. **READ_ONLY_SCOPES.aws_bedrock (L1's adapters/shared/providers.ts, from L10):** name bedrock:ListProvisionedModelThroughputs
    and bedrock:GetProvisionedModelThroughput (the real probe exercises them) and drop the CUR s3:* scopes the real connector
    does not use; the PRD §2.2.1 'Scope (exact)' column note in the file header; unit test.
14. **mock.provider_billing_obs (12xx mock range, from L10):** a mock migration (next free 12xx) drops the table nobody
    writes any more + lib/db/schema/mock.ts mockProviderBillingObs; lint:schema; dbtest.sh tests/db/mock-adapters.test.ts.
15. **Commitment form: the provider's own reference (A-register, from L10):** `provider_commitment_ref` +
    `provider_commitment_kind` (0213) as two optional fields in the commitment form's 'More details' fold (plain words
    EN+TR: 'Reservation id at the provider' / kind select), saved by the commitment action; with ADAPTER_ATTESTATION=real
    an azure_ptu/bedrock_pt commitment without them answers provider_commitment_ref_missing — the refusal sentence exists?
    (check; add EN+TR if not).
16. **Docs:** every item above gets its connect-list cell or ADR §3 line; `pnpm merge-messages`; tests/unit/messages green.
Proof: tsc, eslint, lint:copy, the unit tests you touch, tests/perimeter/{no-mock-imports,egress,sheets-swept,ownership}.
