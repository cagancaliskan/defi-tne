/* lib/market/wants.ts — the pure matcher (Round 3 · Stage 6, lane C; 0915 `market.want`).

   `followersToTell(event, wants, nowIso)` decides who hears about an offer or a request, and every
   rule of the spec is one case here:
     · the side follows the moment — an offer tells `buy` follows, a request tells `sell` follows;
     · only the event's instrument;
     · never the acting organisation, never the acting person (even in another organisation);
     · only a live member of an organisation that may trade;
     · at most once per 24 hours per row (the database's conditional UPDATE enforces it again);
     · many followers → one row each, in a stable order.
   And the words around it: the outbox key, the template per moment, the instrument's name in the
   reader's locale. The database modules are replaced so the file loads with no connection string. */
import { describe, expect, it, vi } from 'vitest'

for (const m of ['@/lib/queries/auth/sql', '@/lib/queries/auth/outbox', '@/lib/log']) vi.doMock(m, () => ({}))
vi.doMock('next/server', () => ({ after: () => undefined }))

const { followersToTell, sideFor, wantInstrumentName, wantMailKey, WANT_TEMPLATE } = await import('@/lib/market/wants')
type WantCandidate = import('@/lib/market/wants').WantCandidate
type ResolvedEvent = import('@/lib/market/wants').ResolvedEvent

const NOW = '2026-10-10T12:00:00.000Z'

const want = (over: Partial<WantCandidate>): WantCandidate => ({
  id: 'w-1', tenantId: 'buyer-org', userId: 'buyer-1', instrument: 'azure_ptu', side: 'buy', notifiedAt: null,
  live: true, orgOpen: true, email: 'b@example.test', name: 'Bea', locale: 'en', ...over,
})

const offered: ResolvedEvent = { kind: 'offered', instrument: 'azure_ptu', actorTenantId: 'seller-org', actorUserId: 'seller-1', ref: 'offered:l-1' }
const asked: ResolvedEvent = { kind: 'asked', instrument: 'openai_gc', actorTenantId: 'buyer-org', actorUserId: 'buyer-1', ref: 'asked:r-1' }

const ids = (rows: WantCandidate[]) => rows.map((r) => r.id)

describe('followersToTell — who hears about an offer or a request', () => {
  it('an offer tells the buy follows of its instrument; a request tells the sell follows', () => {
    expect(sideFor('offered')).toBe('buy')
    expect(sideFor('asked')).toBe('sell')
    const wants = [
      want({ id: 'buy-azure' }),
      want({ id: 'sell-azure', side: 'sell', tenantId: 'other-seller', userId: 's-9' }),
      want({ id: 'buy-openai', instrument: 'openai_gc' }),
      want({ id: 'sell-openai', instrument: 'openai_gc', side: 'sell', tenantId: 'seller-org', userId: 'seller-1' }),
    ]
    expect(ids(followersToTell(offered, wants, NOW))).toEqual(['buy-azure'])
    expect(ids(followersToTell(asked, wants, NOW))).toEqual(['sell-openai'])
  })

  it('never the acting organisation', () => {
    expect(ids(followersToTell(offered, [want({ id: 'own', tenantId: 'seller-org', userId: 'colleague' })], NOW))).toEqual([])
  })

  it('never the acting person, even following from another organisation', () => {
    expect(ids(followersToTell(offered, [want({ id: 'self-elsewhere', tenantId: 'buyer-org', userId: 'seller-1' })], NOW))).toEqual([])
    // An unknown actor excludes nobody by person — the organisation rule still holds.
    expect(ids(followersToTell({ ...offered, actorUserId: null }, [want({ id: 'ok' })], NOW))).toEqual(['ok'])
  })

  it('only a live member of an organisation that may trade', () => {
    const wants = [want({ id: 'left', live: false }), want({ id: 'suspended', orgOpen: false }), want({ id: 'fine' })]
    expect(ids(followersToTell(offered, wants, NOW))).toEqual(['fine'])
  })

  it('at most once per 24 hours per row', () => {
    const wants = [
      want({ id: 'never' }),
      want({ id: 'an-hour-ago', notifiedAt: '2026-10-10T11:00:00.000Z' }),
      want({ id: 'just-under-a-day', notifiedAt: '2026-10-09T12:00:01.000Z' }),
      want({ id: 'exactly-a-day', notifiedAt: '2026-10-09T12:00:00.000Z' }),
      want({ id: 'two-days', notifiedAt: '2026-10-08T12:00:00.000Z' }),
    ]
    expect(ids(followersToTell(offered, wants, NOW)).sort()).toEqual(['exactly-a-day', 'never', 'two-days'])
  })

  it('many followers: one row each, in a stable order (never told first, then the oldest notice)', () => {
    const wants = [
      want({ id: 'c', tenantId: 'o3', userId: 'u3', notifiedAt: '2026-10-01T00:00:00.000Z' }),
      want({ id: 'b', tenantId: 'o2', userId: 'u2' }),
      want({ id: 'a', tenantId: 'o1', userId: 'u1' }),
    ]
    expect(ids(followersToTell(offered, wants, NOW))).toEqual(['a', 'b', 'c'])
    expect(ids(followersToTell(offered, [...wants].reverse(), NOW))).toEqual(['a', 'b', 'c'])
  })
})

describe('the words around the matcher', () => {
  it('one outbox key per row per event', () => {
    expect(wantMailKey('w-1', 'offered:l-1')).toBe('want:w-1:offered:l-1')
    expect(wantMailKey('w-1', 'asked:r-1')).not.toBe(wantMailKey('w-1', 'offered:l-1'))
  })

  it('each moment has its template, and both are in the catalogue', async () => {
    const { MAIL_TEMPLATE_IDS, mailTemplate } = await import('@/adapters/mock/templates')
    expect(WANT_TEMPLATE).toEqual({ offered: 'want.offered', asked: 'want.asked' })
    for (const id of Object.values(WANT_TEMPLATE)) {
      expect(MAIL_TEMPLATE_IDS).toContain(id)
      // Name, instrument and the link — nothing that could carry a party, a price or a quantity.
      expect([...(mailTemplate(id)?.vars ?? [])].sort()).toEqual(['instrument', 'name', 'url'])
    }
  })

  it('both bodies exist in both locales, use only the declared variables, and name no price or quantity', async () => {
    for (const locale of ['en', 'tr'] as const) {
      const mail = (await import(`@/messages/${locale}/mail.json`)).default as { want: Record<string, { subject: string; body: string }> }
      for (const k of ['offered', 'asked']) {
        const m = mail.want[k]
        expect(m, `${locale} want.${k}`).toBeDefined()
        const used = new Set([...`${m.subject} ${m.body}`.matchAll(/\{(\w+)\}/g)].map((x) => x[1]))
        expect([...used].every((v) => ['name', 'instrument', 'url'].includes(v)), `${locale} want.${k}: ${[...used].join(',')}`).toBe(true)
        expect(used.has('url')).toBe(true)
      }
    }
  })

  it('the instrument is named in the reader’s locale', () => {
    expect(wantInstrumentName('azure_ptu', 'en')).toBe('Azure provisioned throughput')
    expect(wantInstrumentName('azure_ptu', 'tr')).toBe('Azure ayrılmış işlem kapasitesi')
    expect(wantInstrumentName('unknown_kind', 'en')).toBe('unknown_kind')
  })
})
