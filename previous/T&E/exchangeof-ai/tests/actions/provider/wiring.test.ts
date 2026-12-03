/* WAVE3-FIX — the provider portal's seams, at the source level. The database behaviour is
   proved in tests/db/provider.test.ts; this file fails before a database is involved when
   a regression re-introduces the wave-2 shapes:

     P5-G#1  the inbox / consent / execution reads go through the 0016 provider views, never
             a join over market.listing or core.tenant under the provider's session;
     P5-G#3  the offer-ladder ceiling and the carve-out cap render through <Money>, never a
             hand-built `$${…}` or a raw numeric string;
     P5-G#4  propose / sign run through `operation` (the 24h idempotency replay);
     P5-G#5  <ProviderFrame> calls requireProviderAccess — the guard exists once, and every
             page asks it BEFORE it queries (gate round 3: a refused seat reached asProvider
             and threw NotAProviderSession, a 500 instead of the REF state);
     follow-ups  provider.nav.* keys exist in both locales; the transfers widgets are embedded. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const src = (p: string) => readFileSync(`${root}${p}`, 'utf8')
/** Source without comments, so a header that NAMES a forbidden statement does not trip. */
const code = (p: string) => src(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const PAGES = 'app/[locale]/(provider)/provider'

describe('P5-G#1 — the provider read path', () => {
  it.each(['lib/queries/provider/inbox.ts', 'lib/queries/provider/consents.ts', 'lib/queries/provider/requests.ts'])('%s reads market.v_provider_consent_request', (file) => {
    const c = code(file)
    expect(c).toContain('market.v_provider_consent_request')
    expect(c).not.toMatch(/market\.listing\b/)
    expect(c).not.toMatch(/core\.tenant\b/)
  })

  it('executions.ts reads market.v_provider_slice', () => {
    const c = code('lib/queries/provider/executions.ts')
    expect(c).toContain('market.v_provider_slice')
    expect(c).not.toMatch(/market\.listing\b/)
    expect(c).not.toMatch(/core\.tenant\b/)
  })

  it('carve-out progress and the failed-execution record no longer join the listing', () => {
    expect(code('lib/queries/provider/carve-outs.ts')).not.toMatch(/market\.listing\b/)
    expect(code('lib/queries/provider/record.ts')).not.toMatch(/market\.listing\b/)
  })
})

describe('P5-G#2 — the briefing sums one currency', () => {
  it('reads the forecast currency and the dated fx_rate, and filters by the instrument', () => {
    const c = code('lib/queries/provider/briefing.ts')
    expect(c).toContain('f.currency')
    expect(c).toContain('register.fx_rate')
    expect(c).toContain('r.rate_date <= f.as_of')
    expect(c).toContain('c.instrument =')
    expect(code('lib/queries/provider/briefing-curve.ts')).toContain('usdRef(')
  })
})

describe('P5-G#3 — money through <Money>', () => {
  it('record: the offer-ladder ceiling', () => {
    const c = code(`${PAGES}/record/page.tsx`)
    expect(c).toMatch(/<Money v=\{o\.ceilingUsd\} currency="USD"/)
    expect(c).not.toContain('$${')
  })

  // W6-R: the standing carve-outs are Your record's fold.
  it('carve-outs: the cap per quarter', () => {
    const c = code(`${PAGES}/record/page.tsx`)
    expect(c).toMatch(/<Money v=\{p\.capPerQuarter\} currency=\{p\.capCurrency\}/)
    expect(c).not.toMatch(/\{p\.capPerQuarter\} \{p\.capCurrency\}/)
  })
})

describe('P5-G#4 — carve-outs replay on the idempotency key', () => {
  it('both actions run through operation()', () => {
    const c = code('lib/actions/provider/carve-outs.ts')
    expect(c).toContain("from '@/lib/actions/transfers/run'")
    expect(c.match(/operation<Out>\(/g)?.length).toBe(2)
    expect(c).not.toContain('writeAudit(')
  })
})

describe('P5-G#5 — one provider guard, and every page behind it', () => {
  it('ProviderFrame calls requireProviderAccess and audits a denial in one place', () => {
    const c = code('components/provider/provider-frame.tsx')
    expect(c).toContain('await requireProviderAccess(current)')
    // One place: its own writeAudit (wave 3) or the shared gate's refuseArea (WAVE4.md
    // convention — customer-gate writes the row), never both, never twice.
    const audits = (c.match(/writeAudit\(/g)?.length ?? 0) + (c.match(/refuseArea\(/g)?.length ?? 0)
    expect(audits).toBe(1)
  })

  it('the role and org-type test is written once, in the pure predicate', () => {
    expect(code('components/provider/access.ts').match(/PROVIDER_VISIBLE_ROLES\.has/g)?.length).toBe(1)
    expect(code('components/provider/provider-frame.tsx')).not.toMatch(/PROVIDER_VISIBLE_ROLES\.has/)
  })

  /* Gate round 3: `/provider`, `/provider/consents/[id]` and `/provider/executions/[sliceId]`
     read the session themselves and queried BEFORE the frame's guard ran, so a refused seat
     hit `asProvider` and the request died with an unhandled `NotAProviderSession` (a 500,
     not the REF state e2e/journeys/smoke.spec.ts asks every route for). A page may not reach
     for the session at all: the guard is the only door, and its outcome gates the query.
     Wave 5 (W5-L4): the two detail pages are the request sheet over `/provider` now (308). */
  it.each([
    'page.tsx',
    'briefing/page.tsx',
    'record/page.tsx',
  ])('%s asks the guard first, gates its query on it, and never calls getSession itself', (file) => {
    const c = code(`${PAGES}/${file}`)
    expect(c).toMatch(/const access = await requireProviderAccess\(/)
    expect(c).toMatch(/access\.status === 'ok'/)
    // the outcome is handed to the frame, so the denial is audited once per request
    expect(c).toContain('<ProviderFrame access={access}')
    expect(c).not.toMatch(/\bgetSession\b/)
    // nothing may be awaited between the guard and the gate on its answer
    expect(c.indexOf('requireProviderAccess(')).toBeLessThan(c.indexOf("access.status === 'ok'"))
  })
})

describe('W5-L4 — the request sheet reads only through the session the page passed', () => {
  it.each(['_sheets/index.tsx', '_sheets/request.tsx'])('%s opens no session and reads no URL of its own', (file) => {
    const c = code(`${PAGES}/${file}`)
    expect(c).not.toMatch(/\b(getSession|requireProviderAccess|searchParams)\b/)
  })

  it('the page asks the guard before it renders the sheet, and hands it the guarded session', () => {
    const c = code(`${PAGES}/page.tsx`)
    expect(c.indexOf('requireProviderAccess(')).toBeLessThan(c.indexOf('<ProviderSheet'))
    expect(c).toMatch(/<ProviderSheet[^>]*session=\{session\}/)
  })
})

describe('follow-ups', () => {
  it.each(['en', 'tr'])('messages/%s/provider.json carries every provider.nav key lib/nav/provider.ts names', (locale) => {
    const messages = JSON.parse(src(`messages/${locale}/provider.json`)) as { nav: Record<string, string> }
    const keys = [...src('lib/nav/provider.ts').matchAll(/'provider\.nav\.(\w+)'/g)].map((m) => m[1]!)
    // W5-S (w5-staff-lists.md §2.2): the landing's entry is Requests; Carve-outs stays in ⌘K.
    expect(keys).toEqual(['requests', 'briefing', 'record'])
    for (const k of keys) expect(messages.nav[k], k).toBeTruthy()
  })

  it('en and tr provider.json have the same keys', () => {
    const flat = (o: unknown, p = ''): string[] =>
      typeof o === 'object' && o !== null ? Object.entries(o).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k)) : [p]
    expect(flat(JSON.parse(src('messages/tr/provider.json'))).sort()).toEqual(flat(JSON.parse(src('messages/en/provider.json'))).sort())
  })

  it('a consent recorded under the standing carve-out: one sentence where the act would be, and no answer buttons (0609)', () => {
    const sheet = code(`${PAGES}/_sheets/request.tsx`)
    // The basis is read off the recorded instrument (consentView), never parsed out of the letter.
    expect(sheet).toContain("const recordedByCarveOut = consent?.basis === 'standing_carve_out'")
    // It switches the answer off, and the "X can answer this" line with it.
    expect(sheet).toMatch(/const answering = awaitingAnswer && !recordedByCarveOut && cr\.sessionIsAuthority/)
    expect(sheet).toContain('next = (awaitingAnswer && !recordedByCarveOut) || deliveryOpen ? waiting')
    // The sentence sits in the action block, after the documents and before the action.
    const block = sheet.slice(sheet.indexOf('data-sheet-actions'))
    const sentence = block.indexOf("t('requests.sheet.recordedByCarveOut')")
    expect(sentence).toBeGreaterThan(-1)
    expect(sentence).toBeGreaterThan(block.indexOf('{documents}'))
    expect(sentence).toBeLessThan(block.indexOf('{action}'))
    expect(block).toMatch(/\{recordedByCarveOut \? \(\s*<p [^>]*data-carve-out-recorded=""/)
  })

  it('the Requests list reads the recorded basis once, guarded and bounded to the open requests; its row sentence stays the delivery instruction', () => {
    expect(code('lib/queries/staff/provider.ts')).not.toContain('`${R}.carveOutRecorded`')
    const q = code('lib/queries/provider/requests.ts')
    expect(q).toMatch(/export async function carveOutRequestIds[\s\S]*readOrNull\('provider\.carve_out_requests'[\s\S]*ci\.basis = 'standing_carve_out'[\s\S]*v_provider_consent_request/)
  })

  it('the request sheet embeds <ConsentStatus> and <ExecutionChecklist> (the two pages it merged, W5-L4)', () => {
    const sheet = code(`${PAGES}/_sheets/request.tsx`)
    expect(sheet).toMatch(/<ConsentStatus view=\{consent\}/)
    expect(sheet).toContain('<ExecutionChecklist view={execution} />')
  })
})

/* Wave-4 E11 — e2e/journeys/provider.spec.ts (95, 139): the Consent / Refuse actions answered
   `{status:'ok'}` (trace: the POST returned `consented` with a settlement id) but the page
   never re-rendered, because P5-E's transfer actions revalidate no provider path and
   <ProviderForm> had no `onDone` on these forms — "Funds collected…" and the `refused` chip
   never appeared. Every provider form now refreshes the route on `ok`. */
describe('E11 — a provider form re-renders the page after an accepted action', () => {
  const form = code('components/provider/provider-form.tsx')

  /* 21 Sep 2026 — THE KEY AND THE REFRESH ARE NOT THE SAME EVENT, and this test used to
     require that they were. It pinned `state.status === 'ok' && handled.current !== state`,
     which is the shape that rotated the idempotency key on SUCCESS ONLY: an account_owner
     refused `carve_out_cap_pair` fixed the form, submitted again under the same key, and
     `withIdempotency` (lib/queries/auth/idempotency.ts:71) replayed the stored refusal —
     because it stores whatever the handler RETURNS, refusals included. So the assertion is
     rewritten rather than relaxed: the key rotates on any SETTLED response, and the refresh
     still belongs to `ok` alone, because a refusal changed nothing to re-read. */
  it('re-mints the idempotency key on any settled response, and refreshes only on ok', () => {
    expect(form).toMatch(/import \{ useRouter \} from '@\/i18n\/navigation'/)
    const effect = form.slice(form.indexOf('useEffect('), form.indexOf('}, [state, router])'))
    // settled, not successful: an idle state is the only one that does not rotate
    expect(effect).toMatch(/state\.status === 'idle'/)
    expect(effect).toContain('handled.current = state')
    expect(effect).toContain('setIdempotencyKey(crypto.randomUUID())')
    // the refresh is still gated on ok, and sits inside the same effect
    expect(effect).toMatch(/if \(state\.status === 'ok'\) router\.refresh\(\)/)
    // the rotation happens BEFORE the refresh gate, so a refusal still gets a new key
    expect(effect.indexOf('setIdempotencyKey')).toBeLessThan(effect.indexOf('router.refresh()'))
    // the effect sits in ProviderForm, before its early `onDone` return
    expect(form.indexOf('router.refresh()')).toBeLessThan(form.indexOf("if (state.status === 'ok' && onDone)"))
  })

  it.each(['consent-forms.tsx', 'execution-forms.tsx', 'carve-out-forms.tsx'])('%s submits through <ProviderForm>', (file) => {
    expect(code(`components/provider/${file}`)).toContain('<ProviderForm action=')
  })

  it('the request sheet renders the next step and the request chip from the server state it re-reads', () => {
    const sheet = code(`${PAGES}/_sheets/request.tsx`)
    expect(sheet).toContain("t('requests.sheet.nextDelivery'")
    // The chip follows the transfer once it is past the provider's approval (walk loop 3).
    expect(sheet).toContain('requestChipOf(cr.state, cr.slice.state)')
    expect(sheet).toContain('t(`states.consentRequestState.${chip.code}` as never)')
  })
})

/* SECURITY-R2 SEC2-013 (hand-off H-1): the frame honours the hold, as every other area does. */
describe('the provider frame refuses a held seat', () => {
  it('asks providerAreaStatus and renders the hold refusal on held, before any page query', () => {
    const f = code('components/provider/provider-frame.tsx')
    expect(f).toContain('providerAreaStatus(session)')
    expect(f).not.toContain('providerAccessStatus(session)')
    const held = f.indexOf("status === 'held'")
    expect(held).toBeGreaterThan(-1)
    expect(f.slice(held, held + 240)).toContain('refuseAreaHeld(session')
    expect(held).toBeLessThan(f.indexOf("status === 'denied'"))
  })
})

/* Wave-4 triage: the briefing's PDF placeholder is gone; the PDF route guards before it reads. */
describe('briefing PDF wiring', () => {
  it('the page links the PDF route and no longer renders the placeholder', () => {
    const page = code(`${PAGES}/briefing/page.tsx`)
    expect(page).not.toContain('pdfPending')
    expect(page).toContain('`/${locale}${routes.provider.briefing}/pdf`')
  })

  it('the route guards, then reads briefing(), refuses an uncleared curve, and renders through renderDocumentPdf', () => {
    const r = code(`${PAGES}/briefing/pdf/route.ts`)
    const guard = r.indexOf('providerAreaStatus(session)')
    const read = r.indexOf('await briefing(session)')
    expect(guard).toBeGreaterThan(-1)
    expect(read).toBeGreaterThan(guard)
    expect(r.indexOf("status === 'denied'")).toBeLessThan(read)
    // SECURITY-R2 SEC2-013: a held provider seat is refused 403 before briefing() runs, and
    // its row names the hold.
    expect(r.indexOf("status === 'held'")).toBeGreaterThan(guard)
    expect(r.indexOf("status === 'held'")).toBeLessThan(read)
    expect(r).toMatch(/status: 403/)
    expect(r).toMatch(/reason: held/)
    expect(r).toMatch(/if \(!b\.ok\) return new Response\(.*status: 409/)
    expect(r.indexOf('if (!b.ok)')).toBeLessThan(r.indexOf('renderDocumentPdf('))
    expect(r).toContain("'Content-Type': 'application/pdf'")
  })
})
