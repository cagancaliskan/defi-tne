/* <IndexFrame fit> (charts spec C3, §4.3): the Index page's Technical view owns the screen.
   With `fit` the frame hands `fit` and the full width to the Shell and draws NO PageHeader — the
   workspace's header row is the page's h1 — and it gates exactly as without it: a refused seat
   meets the area gate and never the children. Without `fit` nothing changed. */
import { createElement as h, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

const s = vi.hoisted(() => ({ refused: false, gateCalls: 0 }))

const t = (ns: string) => Object.assign((key: string) => `${ns}.${key}`, { has: () => true, raw: (key: string) => `${ns}.${key}` })

vi.mock('next-intl/server', () => ({ getTranslations: async (ns: string) => t(ns) }))
vi.mock('@/i18n/navigation', () => ({ Link: ({ href, children }: { href: string; children?: ReactNode }) => h('a', { href }, children) }))
vi.mock('@/lib/queries/auth/shell', () => ({ authedShellData: async () => ({}) }))
vi.mock('@/lib/auth/session', () => ({ getSession: async () => null }))
vi.mock('@/lib/auth/access', () => ({ can: () => true, mayEnterArea: () => true }))
vi.mock('@/components/app/shell', () => ({
  Shell: ({ children, fit, width }: { children?: ReactNode; fit?: boolean; width?: string }) => h('main', { 'data-fit': String(!!fit), 'data-width': width ?? 'measure' }, children),
}))
vi.mock('@/components/auth/customer-gate', () => ({
  areaGate: async () => {
    s.gateCalls++
    return s.refused ? h('p', { 'data-refused': '' }) : null
  },
}))

const { IndexFrame } = await import('@/components/index/index-frame')

const ctx = { session: { userId: 'u' }, allowed: true } as never

/** The frame around a stand-in workspace (children in the props: IndexFrame requires them). */
const frame = (fit?: boolean) => h(IndexFrame, { locale: 'en', current: '/index/series/x', ctx, title: 'TE.x', ...(fit ? { fit } : {}), children: h('div', { 'data-workspace': '' }) })

beforeEach(() => {
  s.refused = false
  s.gateCalls = 0
})

describe('<IndexFrame fit>', () => {
  it('passes fit and the full width to the Shell and draws no PageHeader', async () => {
    const html = await renderServer(frame(true))
    expect(html).toContain('data-fit="true"')
    expect(html).toContain('data-width="full"')
    expect(html).toContain('data-workspace')
    expect(html).not.toContain('data-page-header')
    expect(html).not.toContain('<h1')
    expect(s.gateCalls).toBe(1)
  })

  it('gates the same with fit: a refused seat never reaches the children', async () => {
    s.refused = true
    const html = await renderServer(frame(true))
    expect(html).toContain('data-refused')
    expect(html).not.toContain('data-workspace')
  })

  it('without fit, the page band is drawn as before', async () => {
    const html = await renderServer(frame())
    expect(html).toContain('data-fit="false"')
    expect(html).toContain('data-page-header')
    expect(html).toContain('<h1>TE.x</h1>')
  })
})
