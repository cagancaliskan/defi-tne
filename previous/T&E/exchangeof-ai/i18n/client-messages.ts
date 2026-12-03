/* WHICH MESSAGES REACH THE BROWSER (SECURITY-R1 SEC-019).

   `<NextIntlClientProvider>` with no `messages` prop serialises `getMessages()` WHOLE into
   every page's RSC payload — about 260 KB, 23 namespaces, the signed-out `/en/login`
   included. That put the transaction-monitoring rules (`compliance.states.tmRule`: TM1
   "three or more listings inside seven days, each just under the … cap", TM5, TM8, TM9),
   the sanctions workflow and every staff procedure in front of any visitor. A seller who
   reads TM1 structures listings to stay under it.

   So the root layout hands the client provider ONLY what a client component reads:

     · CLIENT_NAMESPACES — whole namespaces a `'use client'` file names in
       `useTranslations('<ns>')`, and none of them a staff one;
     · CLIENT_SUBTREES — the narrow sub-trees a client component reads of a namespace that is
       not shipped whole (a staff one, or a large one read in one corner). A staff sub-tree is
       a debt: the owning form should receive the sentence from the server as a label, and its
       row here then goes (the admin and compliance refusal sentences went that way on 25 Sep
       2026: components/admin/form-labels.ts, components/compliance/refusal-labels.ts);
     · DEV_NAMESPACES — the component gallery's own strings, never in production.

   Server components are unaffected: `getTranslations` reads the full catalogue on the server
   (i18n/request.ts), and nothing it renders crosses to the browser as a catalogue.

   `tests/perimeter/client-namespaces.test.ts` derives the list from the source — every
   `'use client'` file's `useTranslations(...)` — and fails when a client namespace is not
   covered here, when a staff namespace is listed whole, or when the picked catalogue carries
   a TM rule. Pure: no next-intl import, so the test reads it directly. */

import { isHardened } from '../lib/env/app-env'

/** Namespaces that never reach the browser whole. */
export const STAFF_NAMESPACES = ['compliance', 'admin', 'desk', 'index', 'mail', 'method', 'report'] as const

/** Whole namespaces a client component reads (derived and checked by the perimeter test).
 *  `charts` is whole because the chart workspace builds some of its keys at run time
 *  (components/charts/technical/words.tsx). */
export const CLIENT_NAMESPACES = ['common', 'errors', 'onboarding', 'auth', 'transfers', 'charts'] as const

/** Sub-trees a client component reads today (dotted paths), where the namespace itself is not
 *  shipped: a staff namespace, or a large one of which one corner is read.
 *    · index.states, index.public — the chart workspace's state glosses and the public series
 *      wording (components/charts/technical/panel/{details,tables}.tsx), public on /series.
 *    · market-common.chart — the partial-week legend (components/charts/technical/legend.tsx).
 *    · market-common.activity.openWeekCount — one sentence: the open week carries no count until it
 *      closes (SECURITY-R2 SEC2-043), said on that bar by the Technical data window
 *      (components/charts/technical/panel/data-window.tsx; B1-R). */
export const CLIENT_SUBTREES = [
  'index.states',
  'index.public',
  'market-common.chart',
  'market-common.activity.openWeekCount',
] as const

/** The dev gallery (`app/[locale]/dev/**`, notFound in production). */
export const DEV_NAMESPACES = ['dev'] as const

type Tree = { [key: string]: unknown }

function isTree(v: unknown): v is Tree {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** "Production" asked the way lib/auth/server.ts `isProduction` asks it: a HARDENED tier
 *  (staging or production), lib/env/app-env.ts — `next start` in the e2e run is
 *  NODE_ENV=production with APP_ENV=dev, which is dev. The tier module has no imports, so
 *  this stays importable by the layout without pulling Better Auth in. */
export function isProductionEnv(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return isHardened(env)
}

/** Copy `path` (dotted) from `from` into `into`, creating the parents. Absent paths are skipped. */
function copyPath(from: Tree, into: Tree, path: string): void {
  const parts = path.split('.')
  let src: unknown = from
  for (const p of parts) {
    if (!isTree(src)) return
    src = src[p]
  }
  if (src === undefined) return
  let dst = into
  for (const p of parts.slice(0, -1)) {
    const next = dst[p]
    if (!isTree(next)) dst[p] = {}
    dst = dst[p] as Tree
  }
  dst[parts[parts.length - 1]] = src
}

/** The catalogue the client provider receives: the listed namespaces and sub-trees, nothing else. */
export function pickClientMessages(messages: unknown, opts: { production?: boolean } = {}): Tree {
  const production = opts.production ?? isProductionEnv()
  const all = isTree(messages) ? messages : {}
  const out: Tree = {}
  const whole: readonly string[] = production ? CLIENT_NAMESPACES : [...CLIENT_NAMESPACES, ...DEV_NAMESPACES]
  for (const ns of whole) copyPath(all, out, ns)
  for (const path of CLIENT_SUBTREES) copyPath(all, out, path)
  return out
}
