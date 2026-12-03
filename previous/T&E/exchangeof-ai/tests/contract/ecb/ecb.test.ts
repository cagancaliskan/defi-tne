/* ECB contract (Round 4 · Part 3 · Stage A, lane L6; ADR-0017 §3 decision 11; CONNECT LIST row 11). The real adapter
   (adapters/real/fx/ecb.ts) against the recorded file (tests/contract/ecb/fixtures/daily.json: the real
   eurofxref-daily.xml of the day recorded, committed) replayed through the one network path. No network, no key. */
import { createHash } from 'node:crypto'

import { afterEach, describe, expect, it } from 'vitest'

import { EgressRefusedError, VendorHttpError } from '@/adapters/errors'
import { fetchEcb } from '@/adapters/real/fx/ecb'
import { FxFeedError } from '@/adapters/real/fx/errors'
import { vendorFetch } from '@/adapters/shared/http'
import { loadFixture, type VendorFixture } from '../_harness/fixture'
import { contractMode, liveSkipReason, replayFixture, type Replay } from '../_harness/replay'

const daily = loadFixture('ecb', 'daily')
let r: Replay | undefined
afterEach(() => {
  r?.done()
  r = undefined
})

function synthetic(scenario: string, file: string, status: number, body: string): VendorFixture {
  return {
    vendor: 'ecb', scenario, recordedOn: daily.recordedOn, apiVersion: null, source: 'synthetic: the shape of an error answer, not a recording',
    interactions: [{ request: { method: 'GET', url: `https://www.ecb.europa.eu/stats/eurofxref/${file}`, headers: {}, body: null }, response: { status, headers: { 'content-type': 'text/html' }, body } }],
  }
}

describe.skipIf(contractMode() === 'live')('ecb · replay', () => {
  it('asks for the daily file with GET, no query, no credential', async () => {
    r = replayFixture(daily)
    await fetchEcb('daily')
    const sent = r.sent[0]!
    expect(sent.method).toBe('GET')
    const u = new URL(sent.url)
    expect(u.origin).toBe('https://www.ecb.europa.eu')
    expect(u.pathname).toBe('/stats/eurofxref/eurofxref-daily.xml')
    expect(u.search).toBe('')
    expect(Object.keys(sent.headers).filter((h) => /authorization|token|key|cookie/.test(h))).toEqual([])
    r.assertAllConsumed()
  })

  it('maps the recorded file to a day of rates per euro and the document hash', async () => {
    r = replayFixture(daily)
    const got = await fetchEcb('daily')
    expect(got.days).toHaveLength(1)
    expect(got.days[0]).toMatchObject({ date: '2026-10-09' })
    expect(got.days[0]!.rates).toMatchObject({ USD: '1.1206', TRY: '55.1033' })
    expect(got.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('the 90-day and the full history are the same host, GET, other file names', async () => {
    for (const [window, file] of [['90d', 'eurofxref-hist-90d.xml'], ['all', 'eurofxref-hist.xml']] as const) {
      r = replayFixture({ ...daily, scenario: window, interactions: [{ ...daily.interactions[0]!, request: { ...daily.interactions[0]!.request, url: `https://www.ecb.europa.eu/stats/eurofxref/${file}` } }] })
      await fetchEcb(window)
      expect(new URL(r.sent[0]!.url).pathname).toBe(`/stats/eurofxref/${file}`)
      r.done()
    }
  })

  it('replay sameness', async () => {
    const once = async () => {
      const rr = replayFixture(daily)
      try {
        return await fetchEcb('daily')
      } finally {
        rr.done()
      }
    }
    expect(await once()).toEqual(await once())
  })

  it('maps a non-200 to the shared HTTP error and an error page answered with 200 to a feed error', async () => {
    r = replayFixture(synthetic('forbidden', 'eurofxref-daily.xml', 403, '<html>denied</html>'))
    const e = await fetchEcb('daily').catch((x: unknown) => x)
    expect(e).toBeInstanceOf(VendorHttpError)
    expect((e as VendorHttpError).status).toBe(403)
    r.done()
    r = replayFixture(synthetic('maintenance', 'eurofxref-daily.xml', 200, '<html>maintenance</html>'))
    await expect(fetchEcb('daily')).rejects.toBeInstanceOf(FxFeedError)
  })

  it('streams the full history: a file past the 8 MiB buffer cap is read, filtered to the window, and hashed whole', async () => {
    // SYNTHETIC size, real shape: the recorded day's block repeated for ~7,600 consecutive dates since 1999 — about
    // the length of the real eurofxref-hist.xml, which was never fetched in stage A.
    const xml = daily.interactions[0]!.response.body
    const open = xml.indexOf("<Cube time='")
    const close = xml.indexOf('</Cube>', open) + '</Cube>'.length
    const block = xml.slice(open, close)
    const parts: string[] = []
    for (let t = Date.UTC(1999, 0, 4), n = 0; n < 7600; t += 86_400_000, n++) parts.push(block.replace('2026-10-09', new Date(t).toISOString().slice(0, 10)))
    const hist = xml.slice(0, open) + parts.reverse().join('\n\t\t') + xml.slice(close)
    expect(hist.length).toBeGreaterThan(8 * 1024 * 1024)
    const fixture = { ...synthetic('hist', 'eurofxref-hist.xml', 200, hist), source: 'synthetic: the recorded daily block repeated to the size of the full history' }

    r = replayFixture(fixture)
    await expect(vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml' })).rejects.toMatchObject({ status: 413 })
    r.done()

    r = replayFixture(fixture)
    const got = await fetchEcb('all', '2019-01-01')
    expect(got.days[0]!.date).toBe('2019-01-01')
    expect(got.days.every((d, i, a) => i === 0 || a[i - 1]!.date < d.date)).toBe(true)
    expect(got.days.at(-1)!.rates).toMatchObject({ USD: '1.1206', TRY: '55.1033' })
    expect(got.sha256).toBe(createHash('sha256').update(hist).digest('hex'))
    r.assertAllConsumed()
  })

  it('the allowlist stops anything but a GET of the three reference files', async () => {
    r = replayFixture(daily)
    await expect(vendorFetch({ vendor: 'ecb', method: 'POST', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml' })).rejects.toBeInstanceOf(EgressRefusedError)
    await expect(vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-other.xml' })).rejects.toBeInstanceOf(EgressRefusedError)
    expect(r.sent).toHaveLength(0)
  })
})

describe.skipIf(liveSkipReason([]) !== null)('ecb · live', () => {
  it('the daily file is a document this parser reads', async () => {
    const got = await fetchEcb('daily')
    expect(got.days.at(-1)!.rates.TRY).toBeDefined()
  })
})
