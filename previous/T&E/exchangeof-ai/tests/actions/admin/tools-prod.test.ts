/* Admin › Test tools answers 404 in production, before anything is read (Wave 6, W6-L3, 26 Sep
   2026; w6-staff-merges.md §6.13, §9.1 `tools-prod`; BUILD-SPEC-W3-7 V25, V32).

   Test tools are the simulated world's controls — the business clock and the mocked services —
   and a production venue has neither, as /admin/mocks never did. The page asks
   `isProductionEnv()` (`APP_ENV ?? NODE_ENV`, lib/env/secret.ts) first: in production it calls
   `notFound()` before the session, the gate or any read; anywhere else it goes on to the gate.
   The rail item's `devOnly` is W6-R's (lib/nav/admin.ts), asserted there with the menu. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ session: 0, notFound: 0 }))

vi.mock('next/navigation', () => ({
  notFound: () => {
    calls.notFound++
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/i18n/navigation', () => ({ Link: () => null, getPathname: ({ href }: { href: string }) => href, useRouter: () => ({}), redirect: () => {} }))
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async () => Object.assign((k: string) => k, { has: () => true, raw: () => ({}) }),
}))
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => {
    calls.session++
    return null
  },
}))
vi.mock('@/components/auth/customer-gate', () => ({ areaGate: async () => null }))
vi.mock('@/components/admin/admin-frame', () => ({ AdminFrame: () => null }))
vi.mock('@/lib/db/client', () => ({ loadClockOverride: async () => null }))
vi.mock('@/lib/queries/admin/mocks', () => ({ mockPanel: async () => null }))
vi.mock('@/lib/queries/admin/flags', () => ({ listFlags: async () => [] }))
vi.mock('@/lib/actions/admin/clock', () => ({ advanceClockAction: async () => ({}), resetClockAction: async () => ({}), setClockAction: async () => ({}) }))
vi.mock('@/lib/actions/admin/flags', () => ({ setFlagAction: async () => ({}) }))
vi.mock('@/lib/jobs/runner', () => ({ duePreview: () => [] }))

const { default: AdminToolsPage } = await import('@/app/[locale]/(staff)/admin/tools/page')

const props = { params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({}) } as never

afterEach(() => {
  vi.unstubAllEnvs()
  calls.session = 0
  calls.notFound = 0
})

describe('/admin/tools — 404 in production', () => {
  it('answers notFound() in production, before the session is read', async () => {
    vi.stubEnv('APP_ENV', 'production')
    await expect(AdminToolsPage(props)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(calls.notFound).toBe(1)
    expect(calls.session).toBe(0)
  })

  it('goes on to the session and the gate in a test environment', async () => {
    vi.stubEnv('APP_ENV', 'test')
    await AdminToolsPage(props)
    expect(calls.notFound).toBe(0)
    expect(calls.session).toBe(1)
  })

  it('asks production first, as its first statement', () => {
    const src = readFileSync(join(process.cwd(), 'app/[locale]/(staff)/admin/tools/page.tsx'), 'utf8')
    const body = src.slice(src.indexOf('export default async function AdminToolsPage'))
    expect(body.split('\n').find((l) => l.trim() !== '' && !l.trim().startsWith('//') && !l.startsWith('export default'))?.trim()).toBe('if (isProductionEnv()) notFound()')
  })
})
