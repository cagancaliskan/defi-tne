/* Names joined into one phrase — "Ayşe Demir, Can Öz and Lin Chen" / "Ayşe Demir, Can Öz ve Lin
   Chen" (W2 C0; BUILD-SPEC R4).

   Every "who does this" sentence in Wave 2 names people: the Market's `whoActs` line, Home's
   `canDo`, Sell's `onlySigners`, Buy's `onlyNames`, the buyer-confirmation setting. The join
   is the language's, not this file's — the comma, the last "and"/"ve", "or"/"veya" — so it is
   `Intl.ListFormat`, which lint:fmt allows only inside lib/fmt (CLAUDE.md rule 3). A caller
   passes the names already in the order it wants them read and `locale` from the page; nothing
   here sorts, truncates or reads a clock.

   An empty list is the empty string: the caller decides what "nobody" reads as (it is a
   sentence of its own, `whoActs.none`, `buy.nobodyBuys`), never an empty join inside another. */
import type { Locale } from '@/i18n/routing'

export type ListType = 'conjunction' | 'disjunction'

const CACHE = new Map<string, Intl.ListFormat>()

function formatter(locale: Locale, type: ListType): Intl.ListFormat {
  const key = `${locale}|${type}`
  let f = CACHE.get(key)
  if (!f) {
    f = new Intl.ListFormat(locale === 'tr' ? 'tr-TR' : 'en-GB', { style: 'long', type })
    CACHE.set(key, f)
  }
  return f
}

/** `items` joined the way `locale` joins a list: `conjunction` ("and") by default,
 *  `disjunction` ("or"). */
export function listOf(items: readonly string[], locale: Locale, type: ListType = 'conjunction'): string {
  if (items.length === 0) return ''
  return formatter(locale, type).format(items)
}
