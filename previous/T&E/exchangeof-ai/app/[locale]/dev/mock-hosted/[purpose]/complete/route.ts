/* POST /[locale]/dev/mock-hosted/[purpose]/complete — the mock vendor's page, acting (Round 4 · Part 3 · Stage A, lane
   L1). What the real vendor does when the person presses its button, the mock does on its own state
   (adapters/mock/hosted.ts), then sends the person back to the return URL it was given — same origin only — with the
   outcome, as a vendor appends its own. In this order:
     1. a cross-site post is refused (403), before anything is read;
     2. the page exists only where the mock vendor does (404 in production, and while the purpose's adapter is real);
     3. a small form (415 for anything else, 413 over 4 KB);
     4. the mock acts, then 303 to `<return>?outcome=…&ref=…` (or `/back/<purpose>` when the return is not ours).
   No session: this is the vendor's page, and the app learns the outcome by asking the adapter, never from here. */
import type { HostedInput } from '@/adapters/mock/hosted'
import { getPathname } from '@/i18n/navigation'
import { defaultLocale, locales, type Locale } from '@/i18n/routing'
import { backHref } from '@/lib/routes'
import { log } from '@/lib/log'
import { mockHostedAllowed } from '@/lib/vendor-nav/mock-hosted'
import { goId } from '@/lib/vendor-nav/registry'
import { sameOriginReturn } from '@/lib/vendor-nav/target'

export const runtime = 'nodejs'

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const LIMIT = 4096

function crossOrigin(req: Request): boolean {
  const site = req.headers.get('sec-fetch-site')
  if (site === 'cross-site' || site === 'same-site') return true
  const origin = req.headers.get('origin')
  if (origin === null) return false
  if (origin === 'null') return site !== 'same-origin'
  try {
    return new URL(origin).origin !== new URL(req.url).origin
  } catch {
    return true
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ locale: string; purpose: string }> }): Promise<Response> {
  const { locale, purpose } = await params
  if (crossOrigin(req)) return new Response('cross_origin', { status: 403, headers: NO_STORE })
  if (!mockHostedAllowed(purpose)) return new Response('not_found', { status: 404, headers: NO_STORE })
  const type = (req.headers.get('content-type') ?? '').toLowerCase()
  if (!type.startsWith('application/x-www-form-urlencoded') && !type.startsWith('multipart/form-data')) return new Response('not_a_form', { status: 415, headers: NO_STORE })
  const declared = Number.parseInt(req.headers.get('content-length') ?? '', 10)
  if (Number.isFinite(declared) && declared > LIMIT) return new Response('too_large', { status: 413, headers: NO_STORE })
  const text = await req.text()
  if (text.length > LIMIT) return new Response('too_large', { status: 413, headers: NO_STORE })
  const form = await new Response(text, { headers: { 'Content-Type': req.headers.get('content-type') ?? '' } }).formData()
  const str = (k: string) => {
    const v = form.get(k)
    return typeof v === 'string' ? v.trim() : undefined
  }
  const ref = goId(str('ref') ?? null)
  if (!ref) return new Response('bad_ref', { status: 400, headers: NO_STORE })
  const said = str('outcome')
  const outcome: HostedInput['outcome'] = said === 'complete' || said === 'fail' ? said : 'cancel'
  const kind = str('kind')
  try {
    // Loaded only now, past the mockHostedAllowed check: a process with every adapter real never loads mock code, and a
    // production POST to this path answers 404 above without importing it.
    const { completeHosted } = await import('@/adapters/mock/hosted')
    await completeHosted(purpose, ref, {
      outcome,
      holderName: str('holderName'),
      last4: str('last4'),
      country: str('country'),
      bankName: str('bankName'),
      kind: kind === 'bank_debit' ? 'bank_debit' : 'card',
    })
  } catch (e) {
    log.warn('mock_hosted.complete_failed', { purpose, error: e instanceof Error ? e.name : 'unknown' })
    return new Response('unknown_ref', { status: 404, headers: NO_STORE })
  }
  const origin = new URL(req.url).origin
  const back = new URL(sameOriginReturn(str('return') ?? null, origin) ?? `${origin}${getPathname({ locale: (locales as readonly string[]).includes(locale) ? (locale as Locale) : defaultLocale, href: backHref(purpose) })}`)
  back.searchParams.set('outcome', outcome === 'complete' ? 'complete' : 'cancel')
  back.searchParams.set('ref', ref)
  return new Response(null, { status: 303, headers: { ...NO_STORE, Location: back.toString() } })
}
