/* Where `/go/<purpose>` may send a person (Round 4 · Part 3 · Stage A, lane L1). A same-origin path (the mock hosted
   pages, in dev and the e2e run) or an https URL on a vendor's hosted-page host (adapters/shared/hosted-pages.ts) —
   nothing else, so the handler is never an open redirect whatever a resolver or a vendor answers. Pure. */
import { ALL_HOSTED_PAGE_HOSTS } from '@/adapters/shared/hosted-pages'

/** The absolute URL to answer 303 with, or null when the target is not one a person may be sent to. */
export function navigationTarget(url: string, origin: string): string | null {
  if (url.startsWith('/')) {
    if (url.startsWith('//') || url.startsWith('/\\')) return null
    try {
      const u = new URL(url, origin)
      return u.origin === origin ? u.toString() : null
    } catch {
      return null
    }
  }
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.username || u.password) return null
  if (u.origin === origin) return u.toString()
  if (u.protocol !== 'https:' || u.port !== '') return null
  return ALL_HOSTED_PAGE_HOSTS.includes(u.hostname) ? u.toString() : null
}

/** A return URL a mock hosted page may send the person back to: same origin only (a path, or this origin's URL). */
export function sameOriginReturn(url: string | null, origin: string): string | null {
  if (!url) return null
  try {
    const u = url.startsWith('/') ? (url.startsWith('//') || url.startsWith('/\\') ? null : new URL(url, origin)) : new URL(url)
    return u && u.origin === origin ? u.toString() : null
  } catch {
    return null
  }
}
