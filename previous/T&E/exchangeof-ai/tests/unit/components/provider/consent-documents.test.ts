/* <ConsentDocuments> — the letter the provider reads (Wave 0, G4) — and the letter that is a
   NOTICE (Round 4 · Part 2, 0609; the L-PROVIDER follow-up).

     · a letter written under a standing carve-out carries `consent_basis` and `notice`; the
       whitelist passes both through, and nothing else the stored JSON happens to hold;
     · its Scope row says the consent is recorded under the standing carve-out and no answer is
       needed — not "does not limit the consent to this transfer", which would be untrue;
     · an ordinary letter keeps its per-transaction sentence;
     · a carve-out basis is a value only when it is the one the letter can carry.
   The component is an async server component; it is awaited and its element rendered, with the
   words from messages/en through a stand-in for next-intl's server translator. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..', '..')
const load = (locale: string, ns: string) => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8')) as Record<string, unknown>
const at = (tree: unknown, key: string) => key.split('.').reduce<unknown>((n, k) => (n as Record<string, unknown> | undefined)?.[k], tree)
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&amp;/g, '&')

vi.mock('next-intl/server', () => ({
  getTranslations: async (ns?: string) => {
    const lookup = (key: string) => {
      const [file, ...rest] = ns ? [ns, ...key.split('.')] : key.split('.')
      return at(load('en', file!), rest.join('.'))
    }
    const fn = (key: string, values?: Record<string, string>) => {
      const raw = lookup(key)
      if (typeof raw !== 'string') throw new Error(`no message ${ns ? `${ns}.` : ''}${key}`)
      return raw.replace(/\{(\w+)\}/g, (_m, v: string) => values?.[v] ?? `{${v}}`)
    }
    return Object.assign(fn, { raw: lookup, has: (key: string) => typeof lookup(key) === 'string' })
  },
}))
vi.mock('@/i18n/navigation', () => ({ Link: 'a', useRouter: () => ({}), usePathname: () => '/', redirect: () => undefined }))
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))
vi.mock('@/adapters', () => ({ adapters: async () => ({ blobs: { get: async () => null } }) }))

const { ConsentDocuments } = await import('@/components/provider/consent-documents')
const { whitelistLetter } = await import('@/lib/queries/provider/consents')
type Documents = Parameters<typeof ConsentDocuments>[0]['documents']

const LETTER = {
  slice_id: '6f1c1f9e-2a5b-4c1e-9d0a-333333333333',
  to_authority: 'Reservations Program Manager, EMEA',
  provider: 'azure_foundry',
  seller: 'Design Partner Ltd',
  buyer: 'Buyer Four Ltd',
  instrument: 'azure_ptu',
  units: '100.000000',
  unit: 'PTU-month',
  expires_on: '2027-06-30',
  transfer_by: '2027-02-11',
  broker_not_principal: 'T&E is broker and not principal to this transfer.',
}
const NOTICE = 'Consent to this transfer is recorded under the standing carve-out you signed on 2026-09-04. No answer is needed. If this transfer is outside it, tell T&E.'
const UNDER_CARVE_OUT = {
  ...LETTER,
  per_transaction: false,
  consent_basis: 'standing_carve_out',
  notice: NOTICE,
  standing_carve_out: { proposal_id: 'p-1', terms_sha256: 'f'.repeat(64), signed_document_id: 'd-1' },
}

const documentsOf = (letterBody: unknown): Documents => ({
  letter: { status: 'intact', recordedSha256: 'a'.repeat(64), currentSha256: 'a'.repeat(64), fields: whitelistLetter(letterBody) },
  schedule: { status: 'intact', recordedSha256: 'b'.repeat(64), currentSha256: 'b'.repeat(64), fields: { instrument: 'azure_ptu', units: '100.000000', unit: 'PTU-month' } },
  constraints: null,
  answerable: true,
})
const render = async (letterBody: unknown) => decode(renderToStaticMarkup(h('div', null, await ConsentDocuments({ documents: documentsOf(letterBody) }))))
const scopeRow = (html: string) => /data-field="scope"[\s\S]*?<\/div>/.exec(html)?.[0] ?? ''
const EN = (key: string) => at(load('en', 'provider'), key) as string

describe('whitelistLetter — the basis and the notice come through, nothing else does', () => {
  it('a letter under a standing carve-out carries its basis and its notice', () => {
    const f = whitelistLetter(UNDER_CARVE_OUT)!
    expect(f.consentBasis).toBe('standing_carve_out')
    expect(f.notice).toBe(NOTICE)
    expect(f.perTransaction).toBe(false)
    // The stored carve-out block (proposal id, terms hash, document id) is not the provider page's to read.
    expect(JSON.stringify(f)).not.toMatch(/proposal_id|terms_sha256|signed_document_id|p-1|ffff/)
  })

  it('an ordinary letter has neither', () => {
    const f = whitelistLetter({ ...LETTER, per_transaction: true })!
    expect(f.consentBasis).toBeNull()
    expect(f.notice).toBeNull()
  })

  it('a letter that only notes a carve-out on file (it still asks) is not a notice', () => {
    const f = whitelistLetter({ ...LETTER, per_transaction: true, standing_carve_out: { note: 'on file', applied: false } })!
    expect(f.consentBasis).toBeNull()
  })

  it('any basis but the carve-out reads as none, and a blank notice as none', () => {
    const f = whitelistLetter({ ...LETTER, consent_basis: 'per_transaction', notice: '   ' })!
    expect(f.consentBasis).toBeNull()
    expect(f.notice).toBeNull()
  })
})

describe('<ConsentDocuments> — the Scope row of a notice', () => {
  it('under a standing carve-out the scope says it is recorded and no answer is needed', async () => {
    const row = scopeRow(await render(UNDER_CARVE_OUT))
    expect(row).toContain(EN('requests.sheet.recordedByCarveOut'))
    expect(row).not.toContain(EN('consents.documents.notPerTransaction'))
    expect(row).not.toContain(EN('consents.documents.perTransaction'))
  })

  it('an ordinary letter keeps its per-transaction sentence', async () => {
    const row = scopeRow(await render({ ...LETTER, per_transaction: true }))
    expect(row).toContain(EN('consents.documents.perTransaction'))
    expect(row).not.toContain(EN('requests.sheet.recordedByCarveOut'))
  })

  it('a letter that does not say whether it is per transaction draws no scope row at all', async () => {
    expect(scopeRow(await render(LETTER))).toBe('')
  })
})
