/* The client half of debt-register #30 (Round 4 · Part 2): a missing message in a
   `'use client'` component never shows its key path in production either.

   i18n/request.ts sets `onError` and `getMessageFallback` for the server, but next-intl's
   server `NextIntlClientProvider` forwards only data (locale, messages, formats, now, time
   zone) to the browser: functions cannot cross the server/client boundary. So without this
   wrapper every client component fell back to next-intl's defaults — the literal key path,
   and no `i18n.missing_message` line.

   The same rule as the server, asked the same way:
     · outside production (`APP_ENV ?? NODE_ENV`, decided on the server and handed in as
       `production`, because APP_ENV never reaches the browser) a missing message THROWS;
     · in production it renders NOTHING — not English: the client catalogue is the picked
       subset (i18n/client-messages.ts) and EN/TR carry the same keys (messages parity), so a
       key missing here is missing in English too, and shipping a second English catalogue to
       every Turkish page would buy nothing. The miss is logged as `i18n.missing_message` on
       the server render (SSR of this component); a browser has no log sink, so a render that
       only ever happens in the browser stays silent rather than crash the page. */
'use client'

import type { ComponentProps, ReactNode } from 'react'
import { IntlErrorCode, NextIntlClientProvider, type IntlError } from 'next-intl'

import { log } from '@/lib/log'

export function IntlClientProvider({
  locale,
  messages,
  timeZone,
  production,
  children,
}: {
  locale: string
  messages: ComponentProps<typeof NextIntlClientProvider>['messages']
  timeZone: string
  production: boolean
  children: ReactNode
}) {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      timeZone={timeZone}
      onError={(error) => onIntlError(error, production)}
      getMessageFallback={(info) => clientMessageFallback(info, locale)}
    >
      {children}
    </NextIntlClientProvider>
  )
}

/** Throw on a missing message outside production; keep next-intl's console report for the rest. */
export function onIntlError(error: IntlError, production: boolean): void {
  if (error.code === IntlErrorCode.MISSING_MESSAGE) {
    if (!production) throw error
    return // logged, on the server render, by clientMessageFallback just after
  }
  console.error(error)
}

/** What a client component renders for a missing message in production: nothing, never the key. */
export function clientMessageFallback({ namespace, key, error }: { namespace?: string; key: string; error: IntlError }, locale: string): string {
  if (typeof window === 'undefined') {
    log.warn(error.code === IntlErrorCode.MISSING_MESSAGE ? 'i18n.missing_message' : 'i18n.message_error', { namespace, key, locale, code: error.code })
  }
  return ''
}
