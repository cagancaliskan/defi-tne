# Vendor contract tests (`pnpm test:contract`)

Round 4 · Part 3 · Stage A (lane L1 built the harness; each vendor lane adds its folder). ADR-0017 §3 decisions 1–2;
the plan's "Tests" paragraph.

A contract test proves that a REAL adapter (`adapters/real/<vendor>`) speaks the vendor's API the way the vendor
answers it — without a key in CI and without the network. It replays a scrubbed recording of the vendor's sandbox
through the one network path, `adapters/shared/http.ts`.

## Layout

```
tests/contract/
  _harness/            the harness (lane L1): replay.ts, fixture.ts, scrub.ts, harness.test.ts
  <vendor>/            one folder per CONNECT LIST vendor: s3, kms, postmark, slack, pagerduty, tcmb, ecb, sumsub, csl,
    <name>.test.ts       stripe, iyzico, parasut, esign-qualified, anthropic, openai, azure, aws, gcp, dns
    scenarios.ts       SCENARIOS: Record<string, () => Promise<void>> — what scripts/record-vendor.ts runs
    fixtures/<scenario>.json   written by scripts/record-vendor.ts only, scrubbed, committed
```

## What a contract test asserts

1. **Request shape** — through `replayFixture(fixture).sent`: method, host, path, query keys, the `Idempotency-Key`
   (when the vendor takes one), the presence of the auth header (its value is `[SCRUBBED]` in the fixture), the body's
   fields.
2. **Mapping** — what the adapter returns for the recorded answer (adapters/types.ts).
3. **Error mapping** — a recorded 4xx/5xx becomes the adapter's named error (adapters/errors.ts).
4. **Webhook signatures** — pass, tamper, expired (lane L2's verifiers; tests/perimeter/webhook-verifiers.test.ts).
5. **Replay sameness** — the same fixture twice gives the same result.

```ts
const r = replayFixture(loadFixture('stripe', 'collect-off-session'))
try {
  const out = await createStripePayments().collect({ … })
  expect(out).toEqual({ state: 'collected', … })
  expect(r.sent[0]!.headers['idempotency-key']).toBe('collect:slice-1')
  r.assertAllConsumed()
} finally {
  r.done()
}
```

While a replay is installed nothing can reach the network: an unrecorded request throws. The allowlist still applies
under replay (a refused URL never reaches the fixture).

## Recording (an operator act, against the SANDBOX)

```
RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts <vendor> <scenario> --source "<sandbox account, never a key>"
```

- Refused without `RECORD_VENDOR=1`, in the production tier, and when a key of the wrong mode is present
  (`adapters/shared/key-mode.ts`: staging holds test keys only).
- The exchange is observed at `adapters/shared/http.ts` (`observeForRecording`) after it happens — the allowlist,
  the idempotency key and the timeouts all applied — and scrubbed before a byte is written
  (`_harness/scrub.ts`: header allowlist, secret headers kept by name only, personal and credential fields replaced,
  key shapes replaced anywhere).
- Read the fixture before committing it. A fixture names its `source` and `recordedOn`; it never names a key.

## Live (`CONTRACT_LIVE=1`, nightly on staging keys)

`contractMode()` is `live`, `replayFixture` is not installed, and the same tests talk to the sandbox. A live run needs
`APP_ENV=staging` and the vendor's keys; without them `liveSkipReason(keys)` says which is missing and the test skips.

`RECORD_VENDOR` and `CONTRACT_LIVE` are tooling switches (like `CONFIRM_DB_RESET`), not runtime environment names, so
they are not in `scripts/env-check.ts`'s table.
