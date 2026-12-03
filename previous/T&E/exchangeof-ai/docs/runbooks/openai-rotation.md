# Rotating the OpenAI credential you gave us

One page, for you — the customer — to use if you ever need to rotate or revoke the OpenAI
Admin API key registered with T&E, or if we ask you to as part of a Sev-1 response (16 §10
item 10). This does not require our involvement. We never see the value; we store only a
pointer to our platform secret store (`register.provider_account.secret_name`).

## What we hold

A read-only OpenAI Admin API key, scoped to `api.usage.read` and `api.costs.read` only. We
verify the scope at connect time and refuse anything else — a write-capable key, or a
request-path key (`sk-proj-…`), is rejected before it is ever stored (05 §2.9; invariant
16).

## To rotate the key

1. Sign in to the [OpenAI Platform](https://platform.openai.com) as an organization owner.
2. Go to **Settings → Organization → Admin keys**.
3. Create a **new** Admin API key with exactly the usage and costs read scopes. Do not
   reuse or widen the existing one.
4. In T&E, go to `/register/sources` → your OpenAI connection → **Replace credential**, and
   paste the new key. T&E probes it immediately and confirms the scope before accepting it.
5. Once T&E confirms the new key is active, return to the OpenAI Platform and **revoke the
   old key** (Settings → Organization → Admin keys → the old key → Revoke).

## To confirm the old key is dead

1. In the OpenAI Platform, the revoked key disappears from the active Admin keys list (or
   shows **Revoked**, depending on your account's UI version).
2. In T&E, `/register/sources` shows the connection's `credential_rotated_at` timestamp
   updated and the prior key's probe history frozen at the rotation time.
3. If you want independent confirmation, attempt a call with the old key value from a
   terminal against any OpenAI Admin API endpoint — it should return an authentication
   error. Do this from your own machine; do not send us the old key to test.

## If you suspect the key was exposed

Rotate immediately using the steps above — do not wait for us to ask. Then tell us
(`security@` — see your onboarding contact) so we can confirm our side shows no ingest
activity after the exposure window and, if needed, walk the audit log with you.
