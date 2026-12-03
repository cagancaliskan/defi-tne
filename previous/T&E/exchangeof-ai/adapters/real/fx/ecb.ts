/* ECB — the European Central Bank's euro foreign exchange reference rates (Round 4 · Part 3 · Stage A, lane L6; ADR-0017
   §3 decision 11; CONNECT LIST row 11). A public XML document, no account and no key. It is the CROSS-CHECK of the rate
   of record, never the record: the job derives USD/TRY from it (`TRY ÷ USD`, both quoted per 1 EUR) and compares.

     https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml     the latest day
     https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml  the last 90 days
     https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml      since 1999 (the backfill's far end; streamed)

   Shape (the recorded fixture in tests/contract/ecb/fixtures is the authority):
     <gesmes:Envelope …><Cube><Cube time='2026-10-09'><Cube currency='USD' rate='1.1558'/> …</Cube></Cube></gesmes:Envelope>
   Each day is a `<Cube time>` of `<Cube currency rate>` pairs: units of the currency per ONE euro. The parser refuses a
   DOCTYPE or entity, a date that is not a calendar date, a rate that is not a positive decimal, and a document with no
   day at all (an error page must fail loudly, not parse to "no rates"). Patterns, not an XML library: none is installed
   and the document is three levels of attributes. */
import { createHash } from 'node:crypto'

import { Decimal, dec } from '@/domain/decimal'
import { isCalendarDate } from '@/domain/fx/record'
import type { IsoDate } from '@/domain/lifecycle/time'
import { vendorFetch, vendorHttpError, vendorStream } from '@/adapters/shared/http'
import { FxFeedError } from './errors'

export interface EcbDay {
  date: IsoDate
  /** Units of the currency per ONE euro, by ISO 4217 code, as exact decimal strings. */
  rates: Record<string, string>
}

export interface FetchedEcb {
  /** Oldest first. */
  days: EcbDay[]
  sha256: string
}

export type EcbWindow = 'daily' | '90d' | 'all'

const FILE: Readonly<Record<EcbWindow, string>> = {
  daily: 'eurofxref-daily.xml',
  '90d': 'eurofxref-hist-90d.xml',
  all: 'eurofxref-hist.xml',
}

const fail = (why: string): never => {
  throw new FxFeedError('ecb', why)
}

function checkedDate(text: string): IsoDate {
  if (!isCalendarDate(text) || text < '1999-01-01') return fail(`not a calendar date: ${text}`)
  return text
}

const DAY_BLOCK = /<Cube\s+time\s*=\s*['"]([^'"]+)['"]\s*>([\s\S]*?)<\/Cube>/g
const RATE = /<Cube\s+currency\s*=\s*['"]([A-Z]{3})['"]\s+rate\s*=\s*['"]([^'"]+)['"]\s*\/>/g
const REFUSED_MARKUP = /<!DOCTYPE|<!ENTITY/i
const ENVELOPE = /<gesmes:Envelope\b/

/** One `<Cube time>` block: its date and its `<Cube currency rate>` pairs. */
function dayOf(dateText: string, inner: string): EcbDay {
  const date = checkedDate(dateText)
  const rates: Record<string, string> = {}
  for (const c of inner.matchAll(RATE)) {
    const text = c[2]!
    if (!/^\d+(\.\d+)?$/.test(text) || !dec(text).gt(0)) return fail(`${c[1]}: ${date} rate is not a positive decimal`)
    rates[c[1]!] = dec(text).toDP(10, Decimal.ROUND_HALF_EVEN).toString()
  }
  if (Object.keys(rates).length === 0) return fail(`${date} lists no currency`)
  return { date, rates }
}

const oldestFirst = (a: EcbDay, b: EcbDay) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)

/** Parse the reference-rate document (any of the three files). Throws `FxFeedError` on anything else. */
export function parseEcb(xml: string): EcbDay[] {
  if (REFUSED_MARKUP.test(xml)) fail('the document declares a DOCTYPE or an entity')
  if (!ENVELOPE.test(xml)) fail('no <gesmes:Envelope> — not an ECB reference-rate document')
  const days: EcbDay[] = []
  for (const block of xml.matchAll(DAY_BLOCK)) days.push(dayOf(block[1]!, block[2]!))
  if (days.length === 0) fail('the document lists no day')
  return days.sort(oldestFirst)
}

/* THE FULL HISTORY IS READ AS A STREAM. eurofxref-hist.xml holds every day since 4 Jan 1999 (≈ 7,000 days × 30
   currencies); it is not safe to assume it fits the 8 MiB `vendorFetch` buffers under, and the backfill needs it only
   for ranges older than the 90-day file. So it goes through `vendorStream` (same allowlist, retries and log line):
   each complete `<Cube time>` block is parsed as it arrives, a day before `since` is dropped at once, the hash covers
   every byte, and HIST_CAP_BYTES still stops a runaway answer. The checks are parseEcb's: no DOCTYPE or entity
   anywhere, the envelope before the first day, at least one day. */
export const HIST_CAP_BYTES = 64 * 1024 * 1024

/** Parse a reference-rate document from a byte stream (any of the three files; the job uses it for the full history).
 *  Keeps the days on or after `since` (all when omitted); throws `FxFeedError` as parseEcb does, or past the cap. */
export async function parseEcbStream(body: ReadableStream<Uint8Array>, since?: IsoDate, capBytes = HIST_CAP_BYTES): Promise<FetchedEcb> {
  const hash = createHash('sha256')
  const decoder = new TextDecoder()
  const reader = body.getReader()
  const days: EcbDay[] = []
  let buf = ''
  let total = 0
  let seen = 0
  let envelope = false
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (value) {
        total += value.byteLength
        if (total > capBytes) fail(`the document is larger than ${capBytes} bytes`)
        hash.update(value)
        buf += decoder.decode(value, { stream: true })
      }
      if (done) buf += decoder.decode()
      // The unconsumed tail always starts after a closed day, so a marker split across two chunks is whole here.
      if (REFUSED_MARKUP.test(buf)) fail('the document declares a DOCTYPE or an entity')
      if (!envelope) envelope = ENVELOPE.test(buf)
      let consumed = 0
      for (const block of buf.matchAll(DAY_BLOCK)) {
        if (!envelope) fail('no <gesmes:Envelope> — not an ECB reference-rate document')
        const day = dayOf(block[1]!, block[2]!)
        seen += 1
        if (!since || day.date >= since) days.push(day)
        consumed = block.index + block[0].length
      }
      buf = buf.slice(consumed)
      if (done) break
    }
  } catch (e) {
    await reader.cancel().catch(() => {})
    throw e
  }
  if (!envelope) fail('no <gesmes:Envelope> — not an ECB reference-rate document')
  if (seen === 0) fail('the document lists no day')
  return { days: days.sort(oldestFirst), sha256: hash.digest('hex') }
}

/** Fetch and parse one of the three files. `since` drops the older days (the backfill's far end; the job passes it for
 *  the full history). The daily and 90-day files are small and buffered; the full history is streamed. */
export async function fetchEcb(window: EcbWindow = 'daily', since?: IsoDate): Promise<FetchedEcb> {
  const url = `https://www.ecb.europa.eu/stats/eurofxref/${FILE[window]}`
  const headers = { Accept: 'application/xml, text/xml' }
  if (window === 'all') {
    const res = await vendorStream({ vendor: 'ecb', method: 'GET', url, headers })
    if (res.status !== 200 || !res.body) {
      await res.cancel()
      throw vendorHttpError('ecb', res)
    }
    return parseEcbStream(res.body, since)
  }
  const res = await vendorFetch({ vendor: 'ecb', method: 'GET', url, headers })
  if (res.status !== 200) throw vendorHttpError('ecb', res)
  const days = parseEcb(res.text())
  return { days: since ? days.filter((d) => d.date >= since) : days, sha256: createHash('sha256').update(res.bytes).digest('hex') }
}
