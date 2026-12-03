/* next-intl request configuration. The `[locale]` root segment is the only source of
   language: read through `next/root-params` (Next 16), never from headers or cookies. An
   explicit `locale` arrives when a server function is called as `getTranslations({locale})`.

   Messages come from `.generated/messages/<locale>.json`, written by
   scripts/merge-messages.ts from `messages/<locale>/<area>.json` — one file per package,
   merged by script, so ten parallel packages never edit one shared JSON. */
import { hasLocale, IntlErrorCode } from 'next-intl'
import { getRequestConfig } from 'next-intl/server'
import { locale as rootLocale } from 'next/root-params'

import { isHardened } from '../lib/env/app-env'
import { missingMessageFallback } from './missing-message'
import { routing } from './routing'

export default getRequestConfig(async ({ locale }) => {
  const candidate = locale ?? (await rootLocale())
  const resolved = hasLocale(routing.locales, candidate) ? candidate : routing.defaultLocale

  const messages = (await import(`../.generated/messages/${resolved}.json`)).default
  /* The English bundle is only needed for the production fallback below, and only when the
     reader's locale is not English (the module cache makes the second import free). */
  const english = resolved === 'en' ? messages : (await import('../.generated/messages/en.json')).default

  return {
    locale: resolved,
    messages,
    // Numbers and dates NEVER go through next-intl's formatter (ESLint bans useFormatter);
    // every figure arrives pre-formatted by fmt-v0. The time zone here only affects the
    // banned path and is set to UTC so a slip would at least be honest.
    timeZone: 'UTC',

    /* A MISSING KEY IS LOUD OUTSIDE PRODUCTION (20 Sep 2026).

       next-intl's default `getMessageFallback` returns the key's own PATH, so a key that
       was never written renders to the reader as the literal text `auth.guard.areaTitle`.
       That is what `components/auth/customer-gate.tsx` did to every access-refusal page,
       in both languages, for as long as the gate has existed: the heading was built as
       ``t(`guard.${opts.key}Title`)`` and neither `guard.areaTitle` nor
       `guard.customerOnlyTitle` was ever added. Nothing failed. next-intl logged the miss
       to the server and handed the page a key path to print.

       So in development and test it throws instead. Next's error overlay in `pnpm dev`, or
       a red e2e test, is a defect someone fixes; a line in a server log nobody is reading
       is a defect that ships. `tests/perimeter/inv-24-message-keys.test.ts` is the static half
       and catches every key a scan can see — this catches the rest: a key assembled from a
       value no scan can follow.

       PRODUCTION NEVER SHOWS A KEY PATH (debt-register #30, Round 4 · Part 2). Throwing there
       would take a whole page down for one missing string, so a miss is logged
       (`i18n.missing_message`, with the namespace, key and locale) and the reader sees the
       message's ENGLISH text, or nothing when the English bundle has none either
       (i18n/missing-message.ts). `getMessageFallback` is next-intl's hook for that; it is
       only reached when `onError` has not thrown.

       "Production" here is a HARDENED tier (staging or production), lib/env/app-env.ts
       `isHardened` — the one tier module, with no imports, so this config, which runs on
       every request, pulls in neither Better Auth nor anything that reads translations.
       `next start` REQUIRES NODE_ENV=production, so every e2e run is a NODE_ENV=production
       process that runs AS dev (APP_ENV=dev); reading NODE_ENV alone here would have made
       this throw unreachable in exactly the suite that needs it. Staging is hardened: a
       missing message there logs and falls back, as in production, never a crash. */
    onError(error) {
      const production = isHardened()
      if (error.code === IntlErrorCode.MISSING_MESSAGE) {
        if (!production) throw error
        return // logged, with the key, by getMessageFallback just after
      }
      console.error(error)
    },
    getMessageFallback: missingMessageFallback(resolved, english),
  }
})
