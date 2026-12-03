import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

/* The bans. Inherited from İşler/TnE/website/eslint.config.mjs and widened to the whole
   app (Invariant 9). Each one prevents a defect that shipped in the website's prototype
   or is waiting to in an app whose product is provenance:

     new Date() / Date.now()   a timestamp read at render time is a fabricated observation;
                               lib/clock.ts is the only clock (and P1's DB override moves it)
     toLocaleString / Intl.*   the build machine is Turkish and the buyer is not; every
                               figure is formatted by lib/fmt (fmt-v0) and nowhere else
     next-intl useFormatter    same trap through the i18n library
     next/link, next/navigation  every href is locale-prefixed through @/i18n/navigation
     decimal.js                one Decimal, configured once in domain/decimal.ts
     framer-motion / motion    motion is hover and focus only (de-branding gate) */

const DATE_AND_INTL = [
  {
    selector: "NewExpression[callee.name='Date']",
    message: 'new Date() is banned outside lib/clock.ts. A timestamp read at render time is a fabricated observation (Invariant 9). Use clock() from @/lib/clock or the stored observedAt.',
  },
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message: 'Date.now() is banned outside lib/clock.ts — same reason as new Date(). Use clock().iso().',
  },
  {
    selector: "CallExpression[callee.property.name=/^toLocale(String|DateString|TimeString)$/]",
    message: 'toLocale*() reads the ambient locale (2.190,50 on a Turkish machine). Format with @/lib/fmt (fmt-v0) — PRD §2.11.3.',
  },
  {
    selector: "MemberExpression[object.name='Intl']",
    message: 'Intl.* is banned outside lib/fmt. Every number and date is formatted by fmt-v0 with no locale at all.',
  },
]

const IMPORTS = {
  paths: [
    { name: 'next-intl', importNames: ['useFormatter'], message: 'useFormatter locale-formats numbers and dates. Pass pre-formatted strings from @/lib/fmt as {value} placeholders (ADR-19).' },
    { name: 'next-intl/server', importNames: ['getFormatter'], message: 'getFormatter locale-formats numbers and dates. Pass pre-formatted strings from @/lib/fmt (ADR-19).' },
    { name: 'next/link', message: 'Use { Link } from @/i18n/navigation so the href is locale-prefixed.' },
    { name: 'next/navigation', importNames: ['redirect', 'permanentRedirect', 'usePathname', 'useRouter'], message: 'Use the locale-aware helpers from @/i18n/navigation.' },
    { name: 'decimal.js', message: 'Import { Decimal } from @/domain/decimal — precision 40 and ROUND_HALF_EVEN are configured there once.' },
  ],
}

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  /* `components/ui/**` and `hooks/**` are CATALOG CODE, not our authoring (19 Sep 2026,
     CLAUDE.md rule 6, ADR-0006): what `shadcn add` and `21st add` write, installed
     unmodified. Linting someone else's component into our house rules is the restyling that
     rule forbids, and it is how the product ended up wearing a palette nobody chose twice.
     The rules those files break here are ours, not correctness: `new Date()` in a demo
     constant, `setState` in an effect in shadcn's own `use-mobile`, a component assigned
     during render in a chart. Every file WE write is still fully linted, and the guarantees
     that matter at runtime — no bare number in the DOM, no ambient-locale formatting in a
     figure — are enforced on the RENDERED PAGE by e2e/fixtures/figures.ts across every
     route in both locales.
     `ops/**` is not the app at all: the clock Worker (ops/clock-worker, free stack P2) runs on
     Cloudflare, outside Next, and keeps none of the app's imports or globals. */
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', '.generated/**', 'node_modules/**', 'scripts/**', 'e2e/**', 'playwright-report/**', 'test-results/**', 'coverage/**', 'components/ui/**', 'hooks/**', 'ops/**']),
  {
    files: ['**/*.{ts,tsx,mts}'],
    rules: {
      'no-restricted-syntax': ['error', ...DATE_AND_INTL],
      'no-restricted-imports': ['error', IMPORTS],
    },
  },
  {
    // The one clock and the one formatter.
    files: ['lib/clock.ts', 'lib/fmt/**/*.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['domain/decimal.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // The i18n plumbing and the proxy are the layer that wraps next/navigation.
    files: ['i18n/**/*.ts', 'proxy.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // Tests may build fixture instants; they still may not format with the ambient locale.
    files: ['tests/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...DATE_AND_INTL.slice(2)],
    },
  },
])
