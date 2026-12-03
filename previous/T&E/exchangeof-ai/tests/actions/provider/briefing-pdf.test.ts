/* The /provider/briefing PDF (wave-4 triage: "wire the briefing page's PDF export through the
   shared renderer"). `briefingDocument()` is pure: a cleared briefing in, the generic
   document out; `renderDocumentPdf` (lib/documents/render.ts, the renderer the report and
   the evidence pack use) turns it into bytes. Proves: every figure goes through fmt-v0 with
   its n / quality / method beside it, nothing tenant-shaped reaches the document, both
   locales resolve every key, and the bytes are a PDF. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { renderDocumentPdf } from '@/lib/documents/render'
import { briefingDocument, type BriefingT, type ClearedBriefing } from '@/lib/queries/provider/briefing-document'

const root = fileURLToPath(new URL('../../../', import.meta.url))

function translator(locale: 'en' | 'tr'): BriefingT {
  const messages = JSON.parse(readFileSync(`${root}messages/${locale}/provider.json`, 'utf8')) as Record<string, unknown>
  return (key, values) => {
    const v = key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), messages)
    if (typeof v !== 'string') throw new Error(`missing provider.${key} in ${locale}`)
    return v.replace(/\{(\w+)\}/g, (_, name: string) => {
      if (!values || !(name in values)) throw new Error(`missing value {${name}} for provider.${key}`)
      return values[name]!
    })
  }
}

const cleared: ClearedBriefing = {
  ok: true,
  providerKind: 'azure_foundry',
  instrument: 'azure_ptu',
  asOf: '2026-09-14T09:00:00.000Z',
  tenantCount: 6,
  // As briefing() hands them over: rounded to ten thousand US dollars (SEC-022).
  byMonth: [
    { month: '2026-12', strandedP50Usd: '180000', tenantCount: 5 },
    { month: '2027-03', strandedP50Usd: '1250000', tenantCount: 6 },
  ],
  withheldMonths: 2,
  excludedNoFx: 1,
  fxRateDate: '2026-09-12',
}

describe('briefingDocument', () => {
  it('prints the aggregate through fmt-v0, with n, quality and method beside the figures', () => {
    const doc = briefingDocument(cleared, translator('en'), 'en')
    // Wave 1 (W1-L4) language: "stranding" is "likely unused" on every provider-facing page.
    expect(doc.title).toBe('Unused-capacity briefing')
    const meta = Object.fromEntries(doc.meta.map((m) => [m.label, m.value]))
    expect(meta.instrument).toBe('azure_ptu')
    expect(meta['as of']).toBe('14 Sep 2026 09:00 UTC')
    expect(meta['contributing tenants']).toBe('6')
    // SEC-022: no largest-share row — share × total named the largest customer's value.
    expect(meta['largest tenant share']).toBeUndefined()
    expect(doc.meta.some((m) => m.value.endsWith('%'))).toBe(false)
    expect(meta['data quality']).toBe('estimated · strand-v0.1')
    expect(meta['USD/TRY rate date']).toBe('12 Sep 2026')
    const table = doc.sections[0]!.table!
    expect(table.head).toEqual(['expiry month', 'likely unused, median (USD)', 'tenants (n)'])
    expect(table.rows).toEqual([
      ['1 Dec 2026', '$180,000', '5'],
      ['1 Mar 2027', '$1,250,000', '6'],
    ])
    const notes = doc.sections[1]!.paragraphs!.join('\n')
    expect(notes).toContain('No organisation is above the share cap.')
    expect(notes).toContain('Monthly values are rounded to the nearest ten thousand US dollars.')
    expect(notes).toContain('2 expiry months withheld')
    expect(notes).toContain('1 forecasts excluded')
  })

  it('carries nothing tenant-shaped: no uuid, no provider tenant, no per-tenant field', () => {
    const text = JSON.stringify(briefingDocument(cleared, translator('en'), 'en'))
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
    expect(text).not.toContain('tenantId')
    expect(text).not.toContain('maxTenantShare')
  })

  it('an all-withheld curve prints the withheld sentence, not an empty table', () => {
    const doc = briefingDocument({ ...cleared, byMonth: [] }, translator('en'), 'en')
    expect(doc.sections[0]!.table).toBeUndefined()
    expect(doc.sections[0]!.paragraphs?.[0]).toMatch(/withheld/)
  })

  it('resolves every key in tr', () => {
    const doc = briefingDocument(cleared, translator('tr'), 'tr')
    expect(doc.title).toBe('Kullanılmayan kapasite bilgilendirmesi')
    expect(doc.lang).toBe('tr')
  })

  it('renders to PDF bytes through the shared document renderer', async () => {
    const buf = await renderDocumentPdf(briefingDocument(cleared, translator('tr'), 'tr'))
    expect(buf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  }, 30_000)
})
