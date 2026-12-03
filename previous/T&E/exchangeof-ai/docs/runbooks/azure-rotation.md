# Rotating the Azure credential you gave us

One page, for you — the customer — to use if you ever need to rotate or revoke the Entra
ID app registration credential registered with T&E, or if we ask you to as part of a Sev-1
response (16 §10 item 10). This does not require our involvement. We never see the value;
we store only a pointer to our platform secret store
(`register.provider_account.secret_name`).

## What we hold

A client secret (or federated credential, where you set that up) for an Entra ID app
registration, scoped to **Cost Management Reader** at the billing-account or MCA
billing-profile scope, plus **Reader** on the Foundry resource. Read-only; we verify the
role assignment at connect time and refuse anything broader (05 §2.9; invariant 16). If you
sent us a CSV export instead of connecting the API, this runbook does not apply to you —
there is no live credential to rotate.

## To rotate the credential

1. Sign in to the [Azure Portal](https://portal.azure.com) as a user who can manage the
   app registration (typically a Global or Application Administrator).
2. Go to **Microsoft Entra ID → App registrations**, and open the registration T&E uses
   (its name and client ID are on your onboarding record — ask your T&E contact if you no
   longer have it).
3. Go to **Certificates & secrets → Client secrets**, and create a **new** client secret.
   Do not extend or reuse the existing one.
4. In T&E, go to `/register/sources` → your Azure connection → **Replace credential**, and
   paste the new secret value. T&E probes it immediately and confirms the role assignment
   before accepting it.
5. Once T&E confirms the new secret is active, return to the Azure Portal and **delete the
   old client secret** (Certificates & secrets → the old secret → Delete).

## To confirm the old credential is dead

1. In the Azure Portal, the deleted client secret no longer appears in the app
   registration's Certificates & secrets list.
2. In T&E, `/register/sources` shows the connection's `credential_rotated_at` timestamp
   updated and the prior secret's probe history frozen at the rotation time.
3. If you want independent confirmation, attempt an OAuth client-credentials token request
   with the old secret value from a terminal — it should be refused. Do this from your own
   machine; do not send us the old secret to test.

## A note on scope, not just the credential

Cost Management Reader at the billing-account/MCA scope is broader than a single
subscription. If you ever need to narrow what T&E can see rather than just rotate the
secret, remove the role assignment at the wider scope and re-assign it at the specific
subscription(s) you want us reading, then reconnect in `/register/sources`.

## If you suspect the credential was exposed

Rotate immediately using the steps above — do not wait for us to ask. Then tell us
(`security@` — see your onboarding contact) so we can confirm our side shows no ingest
activity after the exposure window and, if needed, walk the audit log with you.
