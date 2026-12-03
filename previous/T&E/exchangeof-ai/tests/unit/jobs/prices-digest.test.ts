/* `prices_digest` (lib/jobs/prices-digest.ts; Round 4 · Part 2, L-PRICES; plan "PART 2", the weekly
   prices email) — the pure half and the job against a mocked store:

     · weeks: the ISO week (`2026-W42`) and its Monday, by date arithmetic, across a year end;
     · the lines: "<series> · <value> · <kind word> · <as-of date> UTC" through lib/fmt, the kind word
        the Prices table's chip says, each line the shape adapters/mock/interpolate.ts keeps (a
        `STRUCTURED_VARS.seriesLines` match, so the mail keeps its line breaks), sixty-four at most,
        a hostile name flattened and cut, never the figure;
     · the week: only series whose latest day is inside the seven days ending on the run's date,
        with a value and a transaction;
     · the job: nothing published → nothing sent, nothing read, nothing stamped; otherwise each
        confirmed subscriber not yet sent this week gets `prices.weekly` keyed
        `prices_weekly:<id>:<isoWeek>` in their language, with a working unsubscribe link (whose
        hash is the row's, re-minted when it is not), and the row is stamped; a mail that does not
        go fails the run after the others went. */
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FixedClock, resetClockProvider, setClockProvider } from '@/lib/clock'

const h = vi.hoisted(() => ({
  published: [] as unknown[],
  subscribers: [] as { id: string; email: string; locale: string; unsubscribe_token_sha256: string }[],
  queried: [] as { text: string; values: unknown[] }[],
  outbox: [] as { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }[],
  failFor: null as string | null,
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'https://app.local' }))
vi.mock('@/lib/queries/index/public', () => ({ publishedSeries: async () => h.published }))
vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    h.queried.push(q)
    if (q.text.startsWith('select id::text as id, email, locale, unsubscribe_token_sha256 from core.prices_subscriber')) {
      const after = q.values[1] as string
      return h.subscribers.filter((s) => s.id > after)
    }
    return []
  },
  asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) => fn({}),
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
  toIso: (v: unknown) => (v == null ? null : String(v)),
}))
vi.mock('@/lib/queries/auth/outbox', () => ({
  enqueueOutbox: async (m: { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }) => {
    if (h.failFor && m.to === h.failFor) throw new Error('mailer down')
    h.outbox.push(m)
    return { outboxId: 'o1' }
  },
}))

const d = await import('@/lib/jobs/prices-digest')
const { STRUCTURED_VARS } = await import('@/adapters/mock/interpolate')
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

const point = (over: Partial<import('@/lib/jobs/prices-digest').DigestPoint> = {}) => ({
  code: 'AZ-PTU-1M',
  displayName: 'Azure PTU, up to three months',
  unit: '$/PTU-mo',
  asOf: '2026-10-09',
  value: '2140.50',
  nTx: 7,
  flagged: false,
  ...over,
})

describe('weeks', () => {
  it('names the ISO week and its Monday, the year being the week’s Thursday’s', () => {
    expect(d.isoWeekOf('2026-10-12')).toBe('2026-W42')
    expect(d.mondayOf('2026-10-12')).toBe('2026-10-12')
    expect(d.mondayOf('2026-10-18')).toBe('2026-10-12')
    expect(d.isoWeekOf('2026-10-18')).toBe('2026-W42')
    expect(d.isoWeekOf('2027-01-01')).toBe('2026-W53')
    expect(d.isoWeekOf('2025-12-29')).toBe('2026-W01')
    expect(d.mondayOf('2027-01-01')).toBe('2026-12-28')
    expect(d.addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('the lines', () => {
  it('one line per series: name · value through lib/fmt · kind word · as-of date UTC, in each language', () => {
    expect(d.seriesLine(point(), 'en')).toBe('Azure PTU, up to three months · $2,140.50/PTU-mo · Index · 9 Oct 2026 UTC')
    expect(d.seriesLine(point({ flagged: true }), 'tr')).toBe('Azure PTU, up to three months · $2,140.50/PTU-mo · Değerlendirme (az işlem) · 9 Oct 2026 UTC')
  })

  it('every line keeps the STRUCTURED_VARS shape; a hostile name is flattened and cut, never the figure', () => {
    const hostile = point({ displayName: `Evil\nname‮${'x'.repeat(400)}` })
    const line = d.seriesLine(hostile, 'en')
    expect(line.length).toBeLessThanOrEqual(d.SERIES_LINE_MAX)
    expect(line).toMatch(/· \$2,140\.50\/PTU-mo · Index · 9 Oct 2026 UTC$/)
    expect(line).not.toMatch(/[\n‮]/)
    const many = Array.from({ length: 70 }, (_, i) => point({ code: `S${String(i).padStart(3, '0')}`, displayName: `Series ${i}` }))
    const lines = d.seriesLinesFor([hostile, ...many], 'en')
    expect(lines.split('\n')).toHaveLength(d.SERIES_LINES_MAX)
    const spec = STRUCTURED_VARS.seriesLines!
    expect(lines.length).toBeLessThanOrEqual(spec.max)
    expect(spec.shape.test(lines)).toBe(true)
  })

  it('this week: a value, a transaction, and a latest day inside the seven days ending on the run', () => {
    const pts = [
      point({ code: 'B', asOf: '2026-10-12' }),
      point({ code: 'A', asOf: '2026-10-06' }),
      point({ code: 'OLD', asOf: '2026-10-05' }),
      point({ code: 'NOVALUE', value: null }),
      point({ code: 'NOTRADE', nTx: 0 }),
      point({ code: 'FUTURE', asOf: '2026-10-13' }),
    ]
    expect(d.pointsThisWeek(pts, '2026-10-12').map((p) => p.code)).toEqual(['A', 'B'])
  })
})

describe('the job', () => {
  const RUN = '2026-10-12T07:00:00.000Z'
  const sub = (id: string, email: string, locale: string, hashOk = true) => ({
    id,
    email,
    locale,
    unsubscribe_token_sha256: hashOk ? sha(d.unsubscribeTokenFor(id)) : 'f'.repeat(64),
  })

  beforeEach(() => {
    setClockProvider(() => new FixedClock(RUN))
    h.published = []
    h.subscribers = []
    h.queried.length = 0
    h.outbox.length = 0
    h.failFor = null
    return () => resetClockProvider()
  })

  it('a week with nothing published sends nothing, reads no subscriber and stamps nothing', async () => {
    h.published = [point({ asOf: '2026-09-01' })]
    h.subscribers = [sub('11111111-1111-4111-8111-111111111111', 'a@example.com', 'en')]
    const r = await d.pricesDigest()
    expect(r).toMatchObject({ kind: 'prices_digest', examined: 0, changed: 0, detail: { week: '2026-W42', published: 0, skipped: 'nothing_published' } })
    expect(h.outbox).toEqual([])
    expect(h.queried).toEqual([])
  })

  it('each confirmed subscriber gets prices.weekly once this week, in their language, with a working unsubscribe link', async () => {
    h.published = [point()]
    h.subscribers = [sub('11111111-1111-4111-8111-111111111111', 'a@example.com', 'en'), sub('22222222-2222-4222-8222-222222222222', 'b@example.com', 'tr', false)]
    const r = await d.pricesDigest()
    expect(r).toMatchObject({ examined: 2, changed: 2, detail: { week: '2026-W42', published: 1, sent: 2, reminted: 1 } })
    expect(h.outbox.map((m) => [m.to, m.template, m.locale, m.idempotencyKey])).toEqual([
      ['a@example.com', 'prices.weekly', 'en', 'prices_weekly:11111111-1111-4111-8111-111111111111:2026-W42'],
      ['b@example.com', 'prices.weekly', 'tr', 'prices_weekly:22222222-2222-4222-8222-222222222222:2026-W42'],
    ])
    const [en, tr] = h.outbox
    expect(en!.vars).toEqual({
      weekOf: '12 Oct 2026',
      seriesLines: 'Azure PTU, up to three months · $2,140.50/PTU-mo · Index · 9 Oct 2026 UTC',
      url: 'https://app.local/en/series',
      unsubscribeUrl: `https://app.local/en/unsubscribe/${d.unsubscribeTokenFor('11111111-1111-4111-8111-111111111111')}`,
    })
    expect(tr!.vars.unsubscribeUrl).toMatch(/^https:\/\/app\.local\/tr\/unsubscribe\/[A-Za-z0-9_-]{43}$/)
    expect(tr!.vars.seriesLines).toContain('Endeks')
    // The row whose hash no longer matched got the new one; both were stamped with the week.
    const remint = h.queried.find((q) => q.text.startsWith('update core.prices_subscriber set unsubscribe_token_sha256'))!
    expect(remint.values).toEqual([sha(d.unsubscribeTokenFor('22222222-2222-4222-8222-222222222222')), '22222222-2222-4222-8222-222222222222'])
    const stamps = h.queried.filter((q) => q.text.startsWith('update core.prices_subscriber set last_sent_week'))
    expect(stamps.map((q) => q.values)).toEqual([
      ['2026-W42', '11111111-1111-4111-8111-111111111111'],
      ['2026-W42', '22222222-2222-4222-8222-222222222222'],
    ])
    // The scan asks only for confirmed rows not yet sent this week.
    const scan = h.queried.find((q) => q.text.startsWith('select id::text'))!
    expect(scan.text).toMatch(/where status = 'confirmed' and last_sent_week is distinct from \? and id > \?::uuid order by id/)
  })

  it('a mail that does not go fails the run after the others went, and leaves that row unstamped', async () => {
    h.published = [point()]
    h.subscribers = [sub('11111111-1111-4111-8111-111111111111', 'down@example.com', 'en'), sub('22222222-2222-4222-8222-222222222222', 'b@example.com', 'en')]
    h.failFor = 'down@example.com'
    await expect(d.pricesDigest()).rejects.toThrow(/1 of 2 weekly mails were not queued for 2026-W42/)
    expect(h.outbox.map((m) => m.to)).toEqual(['b@example.com'])
    const stamps = h.queried.filter((q) => q.text.startsWith('update core.prices_subscriber set last_sent_week'))
    expect(stamps.map((q) => q.values[1])).toEqual(['22222222-2222-4222-8222-222222222222'])
  })
})
