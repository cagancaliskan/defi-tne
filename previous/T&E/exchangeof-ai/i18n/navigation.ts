/* Typed navigation bound to the routing table. Components use THESE — never next/link or
   next/navigation directly (ESLint enforces it) — so every href is locale-prefixed.

     <Link href={routes.register.root}>…</Link>           → /en/register  or  /tr/register
     <Link href={pathname} locale="tr">TR</Link>          → the same page in Turkish */
import { createNavigation } from 'next-intl/navigation'

import { routing } from './routing'

export const { Link, redirect, usePathname, useRouter, getPathname, permanentRedirect } = createNavigation(routing)

/* `useLinkStatus` — the pending state of the <Link> it is rendered inside (22 Sep 2026, plan
   v4.1 §1.1 "Pending feedback"). A search-param navigation in Next 16 reconciles in place
   and shows no loading.tsx, so without this nothing on screen changes until the RSC lands;
   components/app/link-pending.tsx draws a dot from it. It must come from `next/link`: the
   hook reads the context the App Router's link sets, and next-intl's Link renders that link,
   so it works under ours unchanged. next 16.3.5 exports it
   (node_modules/next/dist/client/app-dir/link.d.ts:200).

   THIS FILE IS THE ONE SANCTIONED DOOR to `next/link`. eslint.config.mjs:41 bans the import
   everywhere, and its `i18n/**` override already switches `no-restricted-imports` off for
   this directory — so no inline disable is written here (it would be reported unused).
   Everything else imports the hook from '@/i18n/navigation'. */
export { useLinkStatus } from 'next/link'
