# Vendor key rotation — Stripe, iyzico, Sumsub, Postmark, PagerDuty, Paraşüt, Sentry, Vercel, Neon

For a scheduled rotation, a departing person, or a suspected leak (then `incident.md` first). The customer's own provider
keys (Anthropic, OpenAI, Azure, AWS, GCP) are NOT this page: they live in the secret store and have their own runbooks
(`anthropic-rotation.md`, `openai-rotation.md`, `azure-rotation.md`, `aws-rotation.md`, `gcp-rotation.md`). Written in Round 4
· Part 3 · Stage A (lane L8, 12 Oct 2026; plan "PART 3": "vendor rotation").

## The pattern, for every vendor

1. **Make the new credential** in the vendor's dashboard, on the account the founder holds (CONNECT LIST column
   "Vendor + account holder"). Where the vendor allows two at once (Stripe roll with an expiry, Postmark a second server
   token), keep the old one alive until step 4.
2. **Paste it** into the tier's Vercel project (runtime keys) or GitHub Environment (CI keys), never a file or chat.
3. **Redeploy** the current commit and run the smoke (`deploy.md`). `pnpm env:check --tier <tier>` names any gap.
4. **Revoke the old credential** in the vendor's dashboard.
5. **Prove it**: run that vendor's staging proof (`e2e/staging/<vendor>.spec.ts`) or contract test in live mode against
   staging, and note the date on the vendor's CONNECT LIST row.

## Per vendor

| Variables | Notes |
|---|---|
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET_PLATFORM`, `STRIPE_WEBHOOK_SECRET_CONNECT` | Roll the key with an expiry so the old one keeps working through the redeploy; a webhook secret changes when the endpoint's signing secret is rolled — Stripe signs with both during its overlap window. Test keys in staging, live only in production (the key-mode guard refuses the other way). |
| `IYZICO_API_KEY`, `IYZICO_SECRET_KEY` | The secret key also verifies iyzico's webhooks: change both together. |
| `SUMSUB_APP_TOKEN`, `SUMSUB_SECRET_KEY`, `SUMSUB_WEBHOOK_SECRET` | `sbx:` tokens in staging, `prd:` only in production (key-mode guard). The webhook secret is set per webhook in Sumsub. |
| `POSTMARK_SERVER_TOKEN`, `POSTMARK_WEBHOOK_USER`, `POSTMARK_WEBHOOK_PASSWORD` | The webhook Basic credentials are ours: generate, paste in Vercel AND in the Postmark webhook, in that order (`mail-dns.md` step 7). |
| `PAGERDUTY_ROUTING_KEY` | A new integration key on the same service; send a test Sev-2 after the redeploy. |
| `PARASUT_CLIENT_ID`, `PARASUT_CLIENT_SECRET`, `PARASUT_USERNAME`, `PARASUT_PASSWORD` | OAuth2 password grant: rotate the user's password and the client secret together. |
| `SENTRY_DSN` | A new client key on the same project; the old one is disabled, not deleted, until events arrive under the new one. |
| `VERCEL_TOKEN`, `NEON_API_KEY` | CI-only: GitHub Environments, never a runtime variable. |
| `AZURE_CONNECTOR_CLIENT_SECRET` | T&E's own Entra app secret: add a second secret, redeploy, delete the old one. |
