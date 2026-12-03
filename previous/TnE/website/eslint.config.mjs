import { defineConfig } from 'eslint/config'
import next from 'eslint-config-next'

/* Two bans, and each one prevents a defect that actually shipped in the prototype or is
   waiting to. Both are restricted to app/ and components/ — the code that renders. */
export default defineConfig([
  ...next,
  { ignores: ['.next/**', 'out/**', 'node_modules/**', 'scripts/**', 'e2e/**'] },
  {
    files: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}', 'lib/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          // Defect B. setStamp() wrote new Date() into the provenance line, so EVERY
          // visitor was shown an observation timestamped to their own page load — a
          // fabricated data point rendered inside the trust line, on a site whose product
          // is provenance. Timestamps come from the capture file, never from the clock.
          selector: "NewExpression[callee.name='Date']",
          message:
            'new Date() is banned in rendered code. A timestamp derived from the clock at ' +
            'render time is a fabricated observation (BUILD.md §7 rule 1). Read observedAt ' +
            'from the capture file and format it with lib/fmt.ts.',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message:
            'Date.now() is banned in rendered code — same reason as new Date(). See lib/fmt.ts.',
        },
        {
          // The locale trap. PRD §2.11.3: "The build machine is Turkish and the buyer is
          // not." A bare toLocaleString() reads the ambient locale and renders 2.190,50
          // where a US CFO expects 2,190.50 — "$2,19 in a price table costs more
          // credibility than a missing feature."
          selector: "CallExpression[callee.property.name='toLocaleString'][arguments.length=0]",
          message:
            'Bare toLocaleString() reads the ambient locale. Every formatting call passes ' +
            "'en-US' explicitly (PRD §2.11.3). Use lib/fmt.ts.",
        },
        {
          selector: "CallExpression[callee.property.name='toLocaleDateString'][arguments.length=0]",
          message: "Bare toLocaleDateString() reads the ambient locale. Use lib/fmt.ts.",
        },
      ],
    },
  },
])
