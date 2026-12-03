/* What a reader sees when a message is missing in PRODUCTION (debt-register #30, Round 4 ·
   Part 2). next-intl's default `getMessageFallback` returns the key's own path, so a string
   nobody wrote reached the reader as the literal text `auth.guard.areaTitle`. This module is
   the replacement, kept apart from `i18n/request.ts` so it is a pure function a unit test can
   call without Next.

   THE RULE. A missing message renders its English text when the English bundle has one, and
   nothing at all when it does not (or when the English text needs values we do not have: an
   ICU `{placeholder}` or a rich-text tag pasted raw would be worse than a gap). It never
   renders a key path. The event `i18n.missing_message` is logged once per render of the miss,
   with the namespace, the key and the locale — a line someone can alert on, not a sentence.

   Outside production `i18n/request.ts` still THROWS on a missing message (its `onError`, which
   next-intl calls before this fallback), so a miss is a red test or an error overlay long
   before it is a gap in front of a reader. */
import { IntlErrorCode, type IntlError } from 'next-intl'

import { log } from '@/lib/log'

/** Walk `a.b.c` through a nested message object; the leaf, only when it is a string. */
export function messageAt(bundle: unknown, namespace: string | undefined, key: string): string | undefined {
  const path = [...(namespace ? namespace.split('.') : []), ...key.split('.')]
  let node: unknown = bundle
  for (const part of path) {
    if (node === null || typeof node !== 'object') return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : undefined
}

/** The English text for a missing message: the plain string, or '' when there is none or it
 *  cannot be shown as written (ICU arguments, rich-text tags). */
export function englishOrEmpty(english: unknown, namespace: string | undefined, key: string): string {
  const text = messageAt(english, namespace, key)
  if (text === undefined || /[{}<>]/.test(text)) return ''
  return text
}

/** The `getMessageFallback` for one request. `english` is the English bundle (the request's own
 *  messages when the locale is English). */
export function missingMessageFallback(locale: string, english: unknown) {
  return ({ namespace, key, error }: { namespace?: string; key: string; error: IntlError }): string => {
    log.warn(error.code === IntlErrorCode.MISSING_MESSAGE ? 'i18n.missing_message' : 'i18n.message_error', { namespace, key, locale, code: error.code })
    return englishOrEmpty(english, namespace, key)
  }
}
