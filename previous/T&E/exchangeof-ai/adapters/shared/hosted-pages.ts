/* The hosts a person may be SENT to — the vendors' own hosted pages (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3
   decision 2). Not an egress list: the server never fetches these; `/go/<purpose>` answers 303 to one of them, as a
   top-level navigation, and the vendor sends the person back to `/back/<purpose>`. A resolver's URL on any other host
   is refused (lib/vendor-nav/target.ts), so a vendor answer that names an unexpected host can never turn `/go` into
   an open redirect. Server-only: nothing in the browser bundle names a vendor host
   (tests/perimeter/no-third-party-browser.test.ts). A lane adds its vendor's page host here with its resolver. */
export const HOSTED_PAGE_HOSTS: Readonly<Record<string, readonly string[]>> = {
  // Express onboarding (Account Links), Checkout `mode=setup`, and the 3-D Secure redirect.
  stripe: ['connect.stripe.com', 'checkout.stripe.com', 'hooks.stripe.com'],
  // The Checkout Form with card storage, and 3-D Secure.
  iyzico: ['sandbox-cpp.iyzipay.com', 'cpp.iyzipay.com', 'sandbox-api.iyzipay.com', 'api.iyzipay.com'],
  // The WebSDK link (KYC, KYB with UBOs, liveness).
  sumsub: ['in.sumsub.com'],
}

export const ALL_HOSTED_PAGE_HOSTS: readonly string[] = [...new Set(Object.values(HOSTED_PAGE_HOSTS).flat())]
