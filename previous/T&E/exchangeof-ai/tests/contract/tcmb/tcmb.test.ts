/* TCMB contract (Round 4 · Part 3 · Stage A, lane L6; ADR-0017 §3 decision 11; CONNECT LIST row 11). The real adapter
   (adapters/real/fx/tcmb.ts) against the recorded bulletin (tests/contract/tcmb/fixtures/today.json: the real
   www.tcmb.gov.tr/kurlar/today.xml of the day recorded, scrubbed and committed) replayed through the one network path.
   No network and no key: a replayed run never connects, and the feed has no key to read. */
import { afterEach, describe, expect, it } from 'vitest'

import { EgressRefusedError, VendorHttpError } from '@/adapters/errors'
import { FxFeedError } from '@/adapters/real/fx/errors'
import { fetchTcmbOn, fetchTcmbToday } from '@/adapters/real/fx/tcmb'
import { vendorFetch } from '@/adapters/shared/http'
import { loadFixture, type VendorFixture } from '../_harness/fixture'
import { contractMode, liveSkipReason, replayFixture, type Replay } from '../_harness/replay'

const today = loadFixture('tcmb', 'today')
let r: Replay | undefined
afterEach(() => {
  r?.done()
  r = undefined
})

/** A one-exchange fixture for the answers the bank rarely gives (a holiday's 404, an error page). Said synthetic. */
function synthetic(scenario: string, path: string, status: number, body: string): VendorFixture {
  return {
    vendor: 'tcmb', scenario, recordedOn: today.recordedOn, apiVersion: null, source: 'synthetic: the shape of a holiday / error answer, not a recording',
    interactions: [{ request: { method: 'GET', url: `https://www.tcmb.gov.tr${path}`, headers: {}, body: null }, response: { status, headers: { 'content-type': 'text/html' }, body } }],
  }
}

describe.skipIf(contractMode() === 'live')('tcmb · replay', () => {
  it('asks for today.xml with GET, no query, no credential, and uses the one recorded exchange', async () => {
    r = replayFixture(today)
    await fetchTcmbToday()
    expect(r.sent).toHaveLength(1)
    const sent = r.sent[0]!
    expect(sent.method).toBe('GET')
    const u = new URL(sent.url)
    expect(u.origin).toBe('https://www.tcmb.gov.tr')
    expect(u.pathname).toBe('/kurlar/today.xml')
    expect(u.search).toBe('')
    expect(sent.body).toBeNull()
    expect(Object.keys(sent.headers).filter((h) => /authorization|token|key|cookie/.test(h))).toEqual([])
    r.assertAllConsumed()
  })

  it('maps the recorded bulletin to the adapter\'s types: its date, number and the dollar\'s four figures', async () => {
    r = replayFixture(today)
    const got = await fetchTcmbToday()
    expect(got.bulletin.date).toBe('2026-10-09')
    expect(got.bulletin.bulletinNo).toBe('2026/191')
    expect(got.bulletin.currencies.find((c) => c.code === 'USD')!.rates.forex_buying).toBe('49.1274')
    expect(got.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('replay sameness: the same recording gives the same bulletin and the same document hash', async () => {
    const once = async () => {
      const rr = replayFixture(today)
      try {
        return await fetchTcmbToday()
      } finally {
        rr.done()
      }
    }
    expect(await once()).toEqual(await once())
  })

  it('asks the archive for one day by its dated path, and a 404 is "no bulletin that day" (a weekend or a holiday), not an error', async () => {
    r = replayFixture(synthetic('holiday', '/kurlar/202610/10102026.xml', 404, '<html>404</html>'))
    expect(await fetchTcmbOn('2026-10-10')).toBeNull()
    expect(new URL(r.sent[0]!.url).pathname).toBe('/kurlar/202610/10102026.xml')
    r.assertAllConsumed()
  })

  it('a dated archive document must be the day asked for', async () => {
    const archive: VendorFixture = { ...today, scenario: 'archive', interactions: [{ ...today.interactions[0]!, request: { ...today.interactions[0]!.request, url: 'https://www.tcmb.gov.tr/kurlar/202610/08102026.xml' } }] }
    r = replayFixture(archive)
    await expect(fetchTcmbOn('2026-10-08')).rejects.toThrow(/asked for 2026-10-08, the document is dated 2026-10-09/)
  })

  it('maps a non-200, non-404 answer to the shared HTTP error, and never reads its body into the message', async () => {
    r = replayFixture(synthetic('forbidden', '/kurlar/today.xml', 403, '<html>access denied for 203.0.113.9</html>'))
    const e = await fetchTcmbToday().catch((x: unknown) => x)
    expect(e).toBeInstanceOf(VendorHttpError)
    expect((e as VendorHttpError).status).toBe(403)
    expect((e as Error).message).not.toContain('203.0.113.9')
  })

  it('an error page answered with 200 is a feed error, not "no rates"', async () => {
    r = replayFixture(synthetic('maintenance', '/kurlar/today.xml', 200, '<html><body>Bakım çalışması</body></html>'))
    await expect(fetchTcmbToday()).rejects.toBeInstanceOf(FxFeedError)
  })

  it('retries a 503 (the allowlist says three retries for this vendor) and then succeeds', async () => {
    const f: VendorFixture = { ...today, scenario: 'retry', interactions: [{ request: today.interactions[0]!.request, response: { status: 503, headers: {}, body: '' } }, today.interactions[0]!] }
    r = replayFixture(f)
    const got = await fetchTcmbToday()
    expect(got.bulletin.date).toBe('2026-10-09')
    expect(r.sent).toHaveLength(2)
    r.assertAllConsumed()
  })

  it('the allowlist stops anything but a GET of the bulletin before it reaches the network', async () => {
    r = replayFixture(today)
    await expect(vendorFetch({ vendor: 'tcmb', method: 'POST', url: 'https://www.tcmb.gov.tr/kurlar/today.xml' })).rejects.toBeInstanceOf(EgressRefusedError)
    await expect(vendorFetch({ vendor: 'tcmb', method: 'GET', url: 'https://www.tcmb.gov.tr/kurlar/../admin' })).rejects.toBeInstanceOf(EgressRefusedError)
    await expect(vendorFetch({ vendor: 'tcmb', method: 'GET', url: 'https://tcmb.gov.tr.evil.example/kurlar/today.xml' })).rejects.toBeInstanceOf(EgressRefusedError)
    expect(r.sent).toHaveLength(0)
  })
})

/* LIVE (CONTRACT_LIVE=1, nightly): the same call against the real bulletin. The feed is public, so there is no key to be
   missing; the run still wants the staging tier (adapters/shared/key-mode, tests/contract/README.md). */
describe.skipIf(liveSkipReason([]) !== null)('tcmb · live', () => {
  it('today.xml is a bulletin this parser reads', async () => {
    const got = await fetchTcmbToday()
    expect(got.bulletin.currencies.some((c) => c.code === 'USD' && c.rates.forex_buying !== undefined)).toBe(true)
  })
})
