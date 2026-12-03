/* <SheetStepper> — Previous and Next through a staff sheet's list (Wave 5, W5-L1, 26 Sep 2026;
   w5-staff-lists.md §3.3, W5-2, W5-15, §9.1; BUILD-SPEC-W3-7 V10).

     · two LINKS with their words, never ‹ › and never a disabled button: at an end the missing
       one is not drawn, and with neither nothing is drawn;
     · J = next, K = previous — ignored while the reader types, off with the single-key switch
       (the shortcuts sheet's, WCAG 2.2 SC 2.1.4), and yielding to a layer over the sheet;
     · it never moves on by itself: no timer, and the only navigation is inside the key listener.
   Rendered to static markup (the listener is an effect, which a server render does not run); the
   listener's guards are read from the source. `isTyping` — the guard it shares with the document
   listener — is exercised against stand-in elements. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean }) => {
    delete rest.scroll
    return h('a', { href, ...rest }, children)
  },
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  usePathname: () => '/desk',
}))
vi.mock('next-intl', () => ({ useTranslations: () => (k: string) => k }))

const { SheetStepper } = await import('@/components/staff/sheet-stepper')
const { isTyping } = await import('@/components/app/shortcuts')

const ROOT = join(__dirname, '..', '..', '..', '..')
const LABELS = { group: 'Move through the list', previous: 'Previous', next: 'Next' }
const render = (prevHref: string | null, nextHref: string | null) => renderToStaticMarkup(h(SheetStepper, { prevHref, nextHref, labels: LABELS }))
const SRC = readFileSync(join(ROOT, 'components', 'staff', 'sheet-stepper.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('<SheetStepper>', () => {
  it('both neighbours: two links with their words, in a named group', () => {
    const html = render('/desk?sheet=transfer&id=a', '/desk?sheet=transfer&id=c')
    expect(html).toContain('role="group"')
    expect(html).toContain('aria-label="Move through the list"')
    expect(html).toMatch(/<a[^>]*href="\/desk\?sheet=transfer&amp;id=a"[^>]*data-sheet-step="previous"[^>]*>Previous<\/a>/)
    expect(html).toMatch(/<a[^>]*href="\/desk\?sheet=transfer&amp;id=c"[^>]*data-sheet-step="next"[^>]*>Next<\/a>/)
    expect(html).not.toMatch(/[‹›]/)
  })

  it('at an end the missing link is not drawn — never a disabled button', () => {
    const first = render(null, '/desk?sheet=transfer&id=b')
    expect(first).not.toContain('data-sheet-step="previous"')
    expect(first).toContain('data-sheet-step="next"')
    const last = render('/desk?sheet=transfer&id=a', null)
    expect(last).toContain('data-sheet-step="previous"')
    expect(last).not.toContain('data-sheet-step="next"')
    expect(`${first}${last}`).not.toMatch(/\sdisabled(=|\s|>)|aria-disabled|<button/)
  })

  it('with neither neighbour nothing is drawn', () => {
    expect(render(null, null)).toBe('')
  })

  it('J next and K previous, only with the single-key switch on, never while typing or under a layer', () => {
    expect(SRC).toMatch(/if \(!singleKey \|\| \(prevHref === null && nextHref === null\)\) return/)
    expect(SRC).toMatch(/if \(isTyping\(e\.target\) \|\| layerOverSheet\(\)\) return/)
    expect(SRC).toMatch(/key === 'j' \? nextHref : key === 'k' \? prevHref : null/)
    expect(SRC).toMatch(/e\.metaKey \|\| e\.ctrlKey \|\| e\.altKey/)
  })

  it('it never moves on by itself: no timer, and the one navigation is in the key listener', () => {
    expect(SRC).not.toMatch(/setTimeout|setInterval|requestAnimationFrame/)
    expect((SRC.match(/router\.(push|replace)\(/g) ?? []).length).toBe(1)
    expect(SRC.indexOf('router.push(')).toBeGreaterThan(SRC.indexOf('const onKeyDown'))
  })

  it('isTyping: a text field, a textarea, a select and an editable region are typing; a checkbox and a link are not', () => {
    class El {
      isContentEditable = false
      type = ''
      constructor(public tagName: string, opts: { type?: string; editable?: boolean; role?: string } = {}) {
        this.type = opts.type ?? ''
        this.isContentEditable = !!opts.editable
        this.role = opts.role ?? null
      }
      role: string | null
      getAttribute(name: string) {
        return name === 'role' ? this.role : null
      }
    }
    const g = globalThis as { HTMLElement?: unknown }
    const had = g.HTMLElement
    g.HTMLElement = El
    try {
      expect(isTyping(new El('INPUT', { type: 'text' }) as never)).toBe(true)
      expect(isTyping(new El('TEXTAREA') as never)).toBe(true)
      expect(isTyping(new El('SELECT') as never)).toBe(true)
      expect(isTyping(new El('DIV', { editable: true }) as never)).toBe(true)
      expect(isTyping(new El('DIV', { role: 'combobox' }) as never)).toBe(true)
      expect(isTyping(new El('INPUT', { type: 'checkbox' }) as never)).toBe(false)
      expect(isTyping(new El('A') as never)).toBe(false)
      expect(isTyping(null)).toBe(false)
    } finally {
      g.HTMLElement = had
    }
  })
})
