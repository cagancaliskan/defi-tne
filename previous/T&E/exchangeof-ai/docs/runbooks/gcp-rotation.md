# Rotating the Google Cloud credential you gave us

One page, for you — the customer — to use if you ever need to rotate or revoke the service
account credential (or workload identity federation binding) registered with T&E, or if we
ask you to as part of a Sev-1 response (16 §10 item 10). This does not require our
involvement. We never see a long-lived key value where workload identity federation is set
up; where a service account key is used instead, we store only a pointer to our platform
secret store (`register.provider_account.secret_name`), never the key itself. If you sent
us a CSV export instead of connecting the API, this runbook does not apply to you — there
is no live credential to rotate.

## What we hold

A service account (or a workload identity federation binding, preferred) scoped to
`roles/billing.viewer` plus BigQuery `dataViewer` on the detailed billing export dataset
only. Read-only; we verify the role bindings at connect time and refuse anything broader
(05 §2.9; invariant 16).

## To rotate the credential (workload identity federation — preferred)

1. Sign in to the [Google Cloud Console](https://console.cloud.google.com) as a user who
   can manage IAM in the project holding the identity pool.
2. Go to **IAM & Admin → Workload Identity Federation**, and open the pool/provider T&E
   uses (its name is on your onboarding record).
3. Rotate the trust condition (e.g. the external issuer's signing key, or the attribute
   condition restricting which external identity may assume the binding) per your
   provider's own rotation process — there is no static secret to replace here.
4. Tell T&E if the pool/provider resource name or service account it impersonates changed;
   otherwise no action is needed on our side.

## To rotate the credential (service account key — if that is what you set up)

1. Sign in to the Google Cloud Console as a user who can manage the service account.
2. Go to **IAM & Admin → Service Accounts**, open the account T&E uses, and go to **Keys**.
3. **Add key** to create a new JSON key. Do not reuse the existing one.
4. In T&E, go to `/register/sources` → your GCP connection → **Replace credential**, and
   upload the new key. T&E probes it immediately and confirms the role bindings before
   accepting it.
5. Once T&E confirms the new key is active, return to the Cloud Console and **delete the
   old key** (Service Accounts → the account → Keys → the old key → Delete).

## To confirm the old credential is dead

1. In the Cloud Console, the deleted key no longer appears in the service account's Keys
   list (or the rotated federation binding no longer accepts the old external identity).
2. In T&E, `/register/sources` shows the connection's `credential_rotated_at` timestamp
   updated and the prior credential's probe history frozen at the rotation time.
3. If you want independent confirmation, attempt `gcloud auth activate-service-account`
   with the old key file — it should fail once deleted. Do this from your own machine; do
   not send us the old key to test.

## A note on export history

If you later re-enable or reconfigure the detailed billing export, GCP does not backfill —
the export carries nothing from before the day it was (re-)enabled. If you disable and
re-enable the export as part of any credential response, tell your T&E contact so we can
flag the resulting gap rather than reading it as missing usage.

## If you suspect the credential was exposed

Rotate immediately using the steps above — do not wait for us to ask. Then tell us
(`security@` — see your onboarding contact) so we can confirm our side shows no ingest
activity after the exposure window and, if needed, walk the audit log with you.
