/* The Stripe Tax switch (Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12; env name STRIPE_TAX_ENABLED,
   scripts/env-check.ts group "stripe", OPTIONAL in every tier).

   One reader, so the invoice row's regime (lib/invoicing/issue.ts → domain/fees/tax.ts `us_stripe_tax`) and the
   Stripe request (adapters/real/invoicing/stripe.ts `automatic_tax[enabled]`) can never disagree. '1', 'true', 'on' or
   'yes' (trimmed, any case) is on; empty — what .env.example ships — or anything else is off. */
export function stripeTaxEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return /^(1|true|on|yes)$/i.test((env.STRIPE_TAX_ENABLED ?? '').trim())
}
