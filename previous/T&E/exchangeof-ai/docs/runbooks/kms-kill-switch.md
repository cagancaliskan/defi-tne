# KMS kill switch — making every stored secret unreadable, now

For a suspected compromise of the secret store, the application's AWS role, or the database holding the sealed values.
Written in Round 4 · Part 3 · Stage A (lane L8, 12 Oct 2026; ADR-0017 §3 decision 9; `lib/crypto/envelope.ts`). Live from
stage C, when the KMS keys exist (F17).

## Why it works

Every stored secret (`ops.secret_envelope`) and every sealed outbox value (`ops.outbox_message.sealed_vars`) is an
envelope: the value under a data key, the data key wrapped by the KMS key `KMS_KEY_ID_SECRETS`. The database never holds
a key that opens anything. Disabling the KMS key makes every `Decrypt` fail, so nothing sealed can be opened by anyone —
the application, an attacker holding a database copy, or us — until the key is enabled again.

## Two brakes, smallest first

1. **The application brake (seconds, reversible):** Admin → "Halt…" → scope `secret_reads`. `withSecret` checks the halt
   BEFORE any read (`adapters/shared/halt.ts`), so no stored secret is opened by the application. Mail that needs a
   sealed value waits. Use this first when the worry is the application or a staff session.
2. **The KMS brake (minutes, reversible within the key's settings):** AWS console (the founder's account, F17) → KMS →
   the key named by `KMS_KEY_ID_SECRETS` → Key actions → **Disable**. Every unwrap now fails, everywhere. Use it when the
   worry is the AWS role, the database contents, or anything outside the application.

Never **schedule deletion** of the key during an incident: deletion destroys every sealed value for good, and the
waiting period is the only thing between a mistake and permanent loss. Deletion is a founder decision, on a calm day.

## Turning it back on

Find and close the cause first (`incident.md`). Rotate whatever may have leaked: the AWS role's trust (`AWS_ROLE_ARN`),
and every customer admin key stored in the secret store (each customer re-enters theirs; see the provider rotation
runbooks). Then enable the key, close the `secret_reads` halt, and watch the outbox drain.

## The drill

Once on staging per quarter: disable the staging key, confirm a secret read fails with the KMS error and the mail
dispatcher holds sealed mail, enable it, confirm both recover. Record the date on CONNECT LIST row 5.
