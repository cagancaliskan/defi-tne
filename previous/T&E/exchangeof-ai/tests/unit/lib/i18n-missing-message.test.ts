/* A missing message in PRODUCTION (debt-register #30, Round 4 · Part 2): the reader gets the
   English text, or nothing — never the key path — and one `i18n.missing_message` line is
   logged. Outside production the request config still throws. Pure parts first, then the
   request config itself with Next's two entry points stubbed. */
import { IntlError, IntlErrorCode } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLogSink } from '@/lib/log'
import { englishOrEmpty, messageAt, missingMessageFallback } from '@/i18n/missing-message'

vi.mock('next-intl/server', () => ({ getRequestConfig: (f: unknown) => f }))
vi.mock('next/root-params', () => ({ locale: async () => 'tr' }))

const EN = { auth: { guard: { areaTitle: 'This area is not open to you', needsCount: 'You have {count} items', rich: 'Read <b>this</b>' } }, flat: 'Flat' }
const miss = (namespace: string | undefined, key: string) => ({ namespace, key, error: new IntlError(IntlErrorCode.MISSING_MESSAGE, 'x') })

let lines: Record<string, unknown>[] = []
beforeEach(() => {
  lines = []
  setLogSink((l) => lines.push(JSON.parse(l)))
})
afterEach(() => {
  setLogSink((l) => process.stdout.write(l + '\n'))
  vi.unstubAllEnvs()
})

describe('the English fallback', () => {
  it('walks a namespaced key and a bare one', () => {
    expect(messageAt(EN, 'auth.guard', 'areaTitle')).toBe('This area is not open to you')
    expect(messageAt(EN, undefined, 'flat')).toBe('Flat')
    expect(messageAt(EN, 'auth', 'nope')).toBeUndefined()
    expect(messageAt(EN, 'auth.guard', 'areaTitle.deeper')).toBeUndefined()
  })

  it('is empty when English has no plain text for it: no key, an ICU argument, a rich-text tag', () => {
    expect(englishOrEmpty(EN, 'auth.guard', 'areaTitle')).toBe('This area is not open to you')
    expect(englishOrEmpty(EN, 'auth.guard', 'neverWritten')).toBe('')
    expect(englishOrEmpty(EN, 'auth.guard', 'needsCount')).toBe('')
    expect(englishOrEmpty(EN, 'auth.guard', 'rich')).toBe('')
  })

  it('never returns the key path, and logs i18n.missing_message with where it was', () => {
    const fallback = missingMessageFallback('tr', EN)
    expect(fallback(miss('auth.guard', 'areaTitle'))).toBe('This area is not open to you')
    const gap = fallback(miss('auth.guard', 'neverWritten'))
    expect(gap).toBe('')
    expect(gap).not.toContain('neverWritten')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatchObject({ level: 'warn', event: 'i18n.missing_message', namespace: 'auth.guard', key: 'neverWritten', locale: 'tr' })
  })
})

describe('the request config', () => {
  async function config() {
    const mod = (await import('@/i18n/request')) as unknown as { default: (a: { locale?: string }) => Promise<{ locale: string; onError: (e: IntlError) => void; getMessageFallback: (a: { namespace?: string; key: string; error: IntlError }) => string }> }
    return mod.default({ locale: 'tr' })
  }

  it('production: a missing message logs, does not throw, and renders English or nothing', async () => {
    vi.stubEnv('APP_ENV', 'production')
    const c = await config()
    const error = new IntlError(IntlErrorCode.MISSING_MESSAGE, 'No message found')
    expect(() => c.onError(error)).not.toThrow()
    const en = (await import('@/.generated/messages/en.json')).default as Record<string, Record<string, unknown>>
    const plain = (v: unknown): v is string => typeof v === 'string' && !/[{}<>]/.test(v)
    let ns = ''
    let key = ''
    let value = ''
    for (const [n, body] of Object.entries(en)) {
      const hit = Object.entries(body ?? {}).find(([, v]) => plain(v))
      if (hit) {
        ;[ns, key, value] = [n, hit[0], hit[1] as string]
        break
      }
    }
    expect(ns).not.toBe('')
    expect(c.getMessageFallback({ namespace: ns, key, error })).toBe(value)
    expect(c.getMessageFallback({ namespace: ns, key: 'zzNeverWritten', error })).toBe('')
    expect(lines.every((l) => l.event === 'i18n.missing_message')).toBe(true)
    expect(lines).toHaveLength(2)
  })

  it('outside production: a missing message still throws', async () => {
    vi.stubEnv('APP_ENV', 'development')
    const c = await config()
    const error = new IntlError(IntlErrorCode.MISSING_MESSAGE, 'No message found')
    expect(() => c.onError(error)).toThrow(error)
  })
})

describe('the client provider (client components follow the same rule)', () => {
  it('throws outside production, renders nothing and logs in production, never the key path', async () => {
    const { clientMessageFallback, onIntlError } = await import('@/components/app/intl-client-provider')
    const error = new IntlError(IntlErrorCode.MISSING_MESSAGE, 'No message found')
    expect(() => onIntlError(error, false)).toThrow(error)
    expect(() => onIntlError(error, true)).not.toThrow()
    const shown = clientMessageFallback({ namespace: 'auth.login', key: 'zzNeverWritten', error }, 'tr')
    expect(shown).toBe('')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ level: 'warn', event: 'i18n.missing_message', namespace: 'auth.login', key: 'zzNeverWritten', locale: 'tr' })
  })

  it('is the provider the root layout renders, handed the production flag', async () => {
    const { readFileSync } = await import('node:fs')
    const layout = readFileSync('app/[locale]/layout.tsx', 'utf8')
    expect(layout).toMatch(/<IntlClientProvider\b[^>]*production=\{isProductionEnv\(\)\}/)
    expect(layout).not.toMatch(/<NextIntlClientProvider\b/)
  })
})
