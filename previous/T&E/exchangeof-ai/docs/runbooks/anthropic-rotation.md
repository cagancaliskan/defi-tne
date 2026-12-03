# Rotating the Anthropic credential you gave us

One page, for you — the customer — to use if you ever need to rotate or revoke the
Anthropic Admin API key registered with T&E, or if we ask you to as part of a Sev-1
response (16 §10 item 10: "Sev-1 is any suspected credential exposure. Within one hour:
revoke the secret, disable ingest, tell the customer."). This does not require our
involvement — you control the credential, not us. We never see the value; we store only a
pointer to our platform secret store (`register.provider_account.secret_name`).

## What we hold

A read-only Anthropic Admin API key (`sk-ant-admin-…`), scoped to the Usage & Cost Admin
endpoints only. We verify the scope at connect time and refuse anything else — a
write-capable key, or a request-path key (`sk-ant-api03-…`), is rejected before it is ever
stored (05 §2.9; invariant 16).

## To rotate the key

1. Sign in to the [Anthropic Console](https://console.anthropic.com) as an organization
   administrator.
2. Go to **Settings → Admin API Keys**.
3. Create a **new** Admin API key. Do not reuse or edit the existing one.
4. In T&E, go to `/register/sources` → your Anthropic connection → **Replace credential**,
   and paste the new key. T&E probes it immediately and confirms the scope before
   accepting it.
5. Once T&E confirms the new key is active, return to the Anthropic Console and **revoke
   the old key** (Settings → Admin API Keys → the old key → Revoke).

## To confirm the old key is dead

1. In the Anthropic Console, the revoked key's status shows **Revoked**, and its last-used
   timestamp stops advancing.
2. In T&E, `/register/sources` shows the connection's `credential_rotated_at` timestamp
   updated and the prior key's probe history frozen at the rotation time.
3. If you want independent confirmation, attempt a call with the old key value from a
   terminal (`curl` against any Anthropic Admin API endpoint) — it should return an
   authentication error. Do this from your own machine; do not send us the old key to test.

## If you suspect the key was exposed

Rotate immediately using the steps above — do not wait for us to ask. Then tell us
(`security@` — see your onboarding contact) so we can confirm our side shows no ingest
activity after the exposure window and, if needed, walk the audit log with you.
