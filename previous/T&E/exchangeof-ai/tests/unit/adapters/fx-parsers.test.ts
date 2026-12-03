/* The TCMB and ECB parsers, on the recorded documents (Round 4 · Part 3 · Stage A, lane L6; ADR-0017 §3 decision 11).
   The fixtures are the real files, recorded once through adapters/shared/http.ts (tests/contract/{tcmb,ecb}/fixtures);
   nothing here talks to a bank. */
import { describe, expect, it } from 'vitest'

import { FxFeedError } from '@/adapters/real/fx/errors'
import { parseEcb, parseEcbStream } from '@/adapters/real/fx/ecb'
import { parseTcmbDaily, tcmbArchivePath } from '@/adapters/real/fx/tcmb'
import { loadFixture } from '../../contract/_harness/fixture'

const tcmbXml = loadFixture('tcmb', 'today').interactions[0]!.response.body
const ecbXml = loadFixture('ecb', 'daily').interactions[0]!.response.body

describe('parseTcmbDaily — the bank\'s bulletin', () => {
  const b = parseTcmbDaily(tcmbXml)
  const by = (code: string) => b.currencies.find((c) => c.code === code)

  it('reads the bulletin\'s own date and number', () => {
    expect(b.date).toBe('2026-10-09')
    expect(b.bulletinNo).toBe('2026/191')
  })

  it('reads the four figures of the dollar and the euro as exact decimals (a trailing zero is not a digit)', () => {
    expect(by('USD')!.rates).toEqual({ forex_buying: '49.1274', forex_selling: '49.216', banknote_buying: '49.0931', banknote_selling: '49.2898' })
    expect(by('EUR')!.rates.forex_buying).toBe('55.1112')
  })

  it('quotes per ONE unit: the yen is published per 100', () => {
    expect(by('JPY')!.rates.forex_buying).toBe('0.309677')
    expect(by('JPY')!.rates.banknote_selling).toBe('0.312912')
  })

  it('leaves out a figure the bank did not publish rather than reading it as zero', () => {
    expect(by('KRW')!.rates).toEqual({ forex_buying: '0.03641', forex_selling: '0.03688' })
    expect(by('XDR')!.rates).toEqual({ forex_buying: '66.5644' })
  })

  it('lists every currency of the bulletin that has an ISO code', () => {
    expect(b.currencies.map((c) => c.code)).toEqual(expect.arrayContaining(['USD', 'EUR', 'GBP', 'JPY', 'CHF']))
    expect(b.currencies.length).toBe(22)
  })

  it('parses the same twice (replay sameness)', () => {
    expect(parseTcmbDaily(tcmbXml)).toEqual(b)
  })

  it('refuses what is not a bulletin — an error page must not parse to "no rates"', () => {
    expect(() => parseTcmbDaily('<html><body>Bakım çalışması</body></html>')).toThrow(FxFeedError)
    expect(() => parseTcmbDaily('')).toThrow(FxFeedError)
  })

  it('refuses an empty bulletin, a bad date and a bad number', () => {
    expect(() => parseTcmbDaily('<Tarih_Date Tarih="09.10.2026" Bulten_No="2026/1"></Tarih_Date>')).toThrow(/no currency/)
    expect(() => parseTcmbDaily(tcmbXml.replace('Tarih="09.10.2026"', 'Tarih="31.02.2026"'))).toThrow(/calendar date/)
    expect(() => parseTcmbDaily(tcmbXml.replace('<ForexBuying>49.1274', '<ForexBuying>49,1274'))).toThrow(/decimal/)
    expect(() => parseTcmbDaily(tcmbXml.replace('<ForexBuying>49.1274', '<ForexBuying>0'))).toThrow(/above zero/)
    expect(() => parseTcmbDaily(tcmbXml.replace('<Unit>1</Unit>', '<Unit>0</Unit>'))).toThrow(/above zero/)
  })

  it('refuses a DOCTYPE or an entity', () => {
    expect(() => parseTcmbDaily(`<!DOCTYPE x [<!ENTITY a "b">]>${tcmbXml}`)).toThrow(/DOCTYPE/)
  })

  it('names the archive path of a day the way the allowlist expects', () => {
    expect(tcmbArchivePath('2026-10-09')).toBe('/kurlar/202610/09102026.xml')
  })
})

describe('parseEcb — the euro reference rates', () => {
  const days = parseEcb(ecbXml)

  it('reads the day and its rates per euro', () => {
    expect(days).toHaveLength(1)
    expect(days[0]!.date).toBe('2026-10-09')
    expect(days[0]!.rates.USD).toBe('1.1206')
    expect(days[0]!.rates.TRY).toBe('55.1033')
  })

  it('reads several days (the 90-day file) oldest first', () => {
    const two = ecbXml.replace('<Cube time=\'2026-10-09\'>', '<Cube time=\'2026-10-08\'><Cube currency=\'USD\' rate=\'1.11\'/></Cube><Cube time=\'2026-10-09\'>')
    expect(parseEcb(two).map((d) => d.date)).toEqual(['2026-10-08', '2026-10-09'])
  })

  it('refuses what is not the document, a bad date, a bad rate and a DOCTYPE', () => {
    expect(() => parseEcb('<html/>')).toThrow(FxFeedError)
    expect(() => parseEcb(ecbXml.replace('2026-10-09', '2026-13-09'))).toThrow(/calendar date/)
    expect(() => parseEcb(ecbXml.replace("rate='1.1206'", "rate='n/a'"))).toThrow(/positive decimal/)
    expect(() => parseEcb(`<!DOCTYPE x>${ecbXml}`)).toThrow(/DOCTYPE/)
    expect(() => parseEcb('<gesmes:Envelope xmlns:gesmes="x"><Cube></Cube></gesmes:Envelope>')).toThrow(/no day/)
  })
})

/** The text as a byte stream cut every `size` bytes — a cut can fall inside a tag, a date or a multi-byte character. */
function chunked(text: string, size: number): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text)
  let at = 0
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (at >= bytes.length) return c.close()
      c.enqueue(bytes.slice(at, at + size))
      at += size
    },
  })
}

describe('parseEcbStream — the full history, read as it arrives', () => {
  const three = ecbXml.replace(
    '<Cube time=\'2026-10-09\'>',
    '<Cube time=\'2026-10-07\'><Cube currency=\'USD\' rate=\'1.10\'/></Cube><Cube time=\'2026-10-08\'><Cube currency=\'USD\' rate=\'1.11\'/></Cube><Cube time=\'2026-10-09\'>',
  )

  it('reads what parseEcb reads, whatever the chunk size, with the same document hash', async () => {
    const whole = await parseEcbStream(chunked(three, 1 << 20))
    expect(whole.days).toEqual(parseEcb(three))
    for (const size of [1, 7, 64]) {
      const got = await parseEcbStream(chunked(three, size))
      expect(got.days).toEqual(whole.days)
      expect(got.sha256).toBe(whole.sha256)
    }
  })

  it('drops the days before `since` as they arrive', async () => {
    const got = await parseEcbStream(chunked(three, 13), '2026-10-08')
    expect(got.days.map((d) => d.date)).toEqual(['2026-10-08', '2026-10-09'])
    // A window past the last day is an empty answer, not an error: the document itself had days.
    expect((await parseEcbStream(chunked(three, 13), '2026-11-01')).days).toEqual([])
  })

  it('refuses what parseEcb refuses — a DOCTYPE cut across two chunks, an error page, no day, a bad rate', async () => {
    await expect(parseEcbStream(chunked(`<!DOCTYPE x>${three}`, 3))).rejects.toThrow(/DOCTYPE/)
    await expect(parseEcbStream(chunked(three.replace('<Cube time=\'2026-10-08\'>', '<!ENTITY e "x"><Cube time=\'2026-10-08\'>'), 5))).rejects.toThrow(/entity/)
    await expect(parseEcbStream(chunked('<html>maintenance</html>', 4))).rejects.toBeInstanceOf(FxFeedError)
    await expect(parseEcbStream(chunked('<gesmes:Envelope xmlns:gesmes="x"><Cube></Cube></gesmes:Envelope>', 9))).rejects.toThrow(/no day/)
    await expect(parseEcbStream(chunked(three.replace("rate='1.11'", "rate='-1'"), 11))).rejects.toThrow(/positive decimal/)
  })

  it('stops past its cap', async () => {
    await expect(parseEcbStream(chunked(three, 100), undefined, 200)).rejects.toThrow(/larger than 200 bytes/)
  })
})
