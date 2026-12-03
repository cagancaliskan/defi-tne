/* TCMB — the Central Bank of the Republic of Türkiye's daily exchange-rate bulletin (Round 4 · Part 3 · Stage A, lane
   L6; ADR-0017 §3 decision 11; CONNECT LIST row 11). A public XML document, no account and no key:

     https://www.tcmb.gov.tr/kurlar/today.xml              the latest bulletin
     https://www.tcmb.gov.tr/kurlar/YYYYMM/DDMMYYYY.xml    the bulletin of one day (an answer of 404 = no bulletin: a
                                                            weekend or a holiday)

   Shape (the recorded fixture in tests/contract/tcmb/fixtures is the authority):
     <Tarih_Date Tarih="DD.MM.YYYY" Date="MM/DD/YYYY" Bulten_No="YYYY/NNN">
       <Currency CrossOrder=".." Kod="USD" CurrencyCode="USD">
         <Unit>1</Unit> … <ForexBuying>41.12</ForexBuying> <ForexSelling>41.19</ForexSelling>
         <BanknoteBuying>…</BanknoteBuying> <BanknoteSelling>…</BanknoteSelling> …
   A currency is quoted per `Unit` units (JPY per 100); every rate here is TRY per ONE unit. An empty element is a figure
   the bank did not publish for that currency and is left out — never read as zero (rule 2).

   The parser reads this one fixed schema with patterns instead of an XML library (none is installed, and the document
   has no nesting beyond Currency). It refuses a DOCTYPE or an entity declaration, a date that is not a calendar date, a
   rate that is not a positive decimal, and a document with no currencies at all: a page the bank's site returns in
   place of the bulletin (an error page, a maintenance notice) must fail here, loudly, not parse to "no rates". */
import { createHash } from 'node:crypto'

import { Decimal, dec } from '@/domain/decimal'
import { isCalendarDate, TCMB_KINDS, type TcmbKind } from '@/domain/fx/record'
import type { IsoDate } from '@/domain/lifecycle/time'
import { vendorFetch, vendorHttpError } from '@/adapters/shared/http'
import { FxFeedError } from './errors'

export interface TcmbCurrency {
  /** ISO 4217, e.g. `USD`. */
  code: string
  /** TRY per ONE unit of `code`, by figure, as exact decimal strings (rounded half-even to the column's ten places). */
  rates: Partial<Record<TcmbKind, string>>
}

export interface TcmbBulletin {
  /** The bulletin's own date. */
  date: IsoDate
  /** `Bulten_No`, e.g. `2026/195`. */
  bulletinNo: string | null
  currencies: TcmbCurrency[]
}

export interface FetchedTcmb {
  bulletin: TcmbBulletin
  /** sha-256 (hex) of the document's bytes: what `register.fx_observation.payload_sha256` cites. */
  sha256: string
}

const ELEMENT_OF_KIND: Readonly<Record<TcmbKind, string>> = {
  forex_buying: 'ForexBuying',
  forex_selling: 'ForexSelling',
  banknote_buying: 'BanknoteBuying',
  banknote_selling: 'BanknoteSelling',
}

const fail = (why: string): never => {
  throw new FxFeedError('tcmb', why)
}

function isoDate(day: string, month: string, year: string): IsoDate {
  const iso = `${year}-${month}-${day}`
  if (!isCalendarDate(iso) || iso < '1990-01-01') return fail(`not a calendar date: ${day}.${month}.${year}`)
  return iso
}

function positive(text: string, what: string): Decimal {
  if (!/^\d+(\.\d+)?$/.test(text)) return fail(`${what} is not a decimal number`)
  const v = dec(text)
  if (!v.gt(0)) return fail(`${what} is not above zero`)
  return v
}

/** Parse the bulletin. Throws `FxFeedError` on anything that is not a TCMB bulletin. */
export function parseTcmbDaily(xml: string): TcmbBulletin {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) fail('the document declares a DOCTYPE or an entity')
  const root = /<Tarih_Date\b([^>]*)>/.exec(xml)
  if (!root) return fail('no <Tarih_Date> element — not a bulletin')
  const attrs = root[1]!
  const tarih = /\bTarih\s*=\s*"(\d{2})\.(\d{2})\.(\d{4})"/.exec(attrs)
  if (!tarih) return fail('the bulletin has no Tarih="DD.MM.YYYY" date')
  const date = isoDate(tarih[1]!, tarih[2]!, tarih[3]!)
  const no = /\bBulten_No\s*=\s*"(\d{4}\/\d+)"/.exec(attrs)

  const currencies: TcmbCurrency[] = []
  for (const block of xml.matchAll(/<Currency\b([^>]*)>([\s\S]*?)<\/Currency>/g)) {
    const code = /\bCurrencyCode\s*=\s*"([A-Z]{3})"/.exec(block[1]!)?.[1]
    if (!code) continue // the bulletin lists a few non-ISO entries; they have no CurrencyCode and no place in register.fx_*
    const body = block[2]!
    const unitText = /<Unit>\s*(\d+)\s*<\/Unit>/.exec(body)?.[1]
    if (!unitText) return fail(`${code}: no <Unit>`)
    const unit = positive(unitText, `${code} unit`)
    const rates: Partial<Record<TcmbKind, string>> = {}
    for (const kind of TCMB_KINDS) {
      const el = ELEMENT_OF_KIND[kind]
      const text = new RegExp(`<${el}>\\s*([^<]*?)\\s*</${el}>`).exec(body)?.[1]
      if (text === undefined || text === '') continue // <ForexSelling/> or an empty pair: not published
      rates[kind] = positive(text, `${code} ${el}`).div(unit).toDP(10, Decimal.ROUND_HALF_EVEN).toString()
    }
    currencies.push({ code, rates })
  }
  if (currencies.length === 0) fail('the bulletin lists no currency')
  return { date, bulletinNo: no?.[1] ?? null, currencies }
}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

/** The path of one day's bulletin (`/kurlar/202610/12102026.xml`). */
export function tcmbArchivePath(date: IsoDate): string {
  const [y, m, d] = date.split('-') as [string, string, string]
  return `/kurlar/${y}${m}/${d}${m}${y}.xml`
}

const BASE = 'https://www.tcmb.gov.tr'

/** The latest bulletin (`today.xml`: before the bank publishes the day's, it carries the previous business day's). */
export async function fetchTcmbToday(): Promise<FetchedTcmb> {
  const res = await vendorFetch({ vendor: 'tcmb', method: 'GET', url: `${BASE}/kurlar/today.xml`, headers: { Accept: 'application/xml, text/xml' } })
  if (res.status !== 200) throw vendorHttpError('tcmb', res)
  return { bulletin: parseTcmbDaily(res.text()), sha256: sha256(res.bytes) }
}

/** The bulletin of one day, or `null` when the bank published none (404: a weekend or a holiday). A document that is
 *  not the day asked for is an error — the archive path is the date, and the document must say the same. */
export async function fetchTcmbOn(date: IsoDate): Promise<FetchedTcmb | null> {
  const res = await vendorFetch({ vendor: 'tcmb', method: 'GET', url: `${BASE}${tcmbArchivePath(date)}`, headers: { Accept: 'application/xml, text/xml' } })
  if (res.status === 404) return null
  if (res.status !== 200) throw vendorHttpError('tcmb', res)
  const bulletin = parseTcmbDaily(res.text())
  if (bulletin.date !== date) throw new FxFeedError('tcmb', `asked for ${date}, the document is dated ${bulletin.date}`)
  return { bulletin, sha256: sha256(res.bytes) }
}
