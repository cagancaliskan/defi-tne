import type { ReactNode } from 'react'

/* A statutory, standard, or SKU reference — categorically NOT a measurement.

   "IOSCO Principle 7", "91 FR 54259, at 54264", "GDPR Article 28", "H100 80GB SXM":
   each contains digits and none of them is a figure. They cannot go through <Figure>,
   which demands a unit, a timestamp and a sample count, because they have none of those
   things — they are addresses, not observations.

   So they get a structural exemption from the bare-digit rule instead of a scattering of
   per-node allowlist comments. That keeps the rule strict where it matters (a number a
   reader might act on) and honest about the one category it does not apply to. The linter
   exempts this element by name; see scripts/lint-copy.ts EXEMPT_ELEMENTS. */
export function Cite({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>
}
