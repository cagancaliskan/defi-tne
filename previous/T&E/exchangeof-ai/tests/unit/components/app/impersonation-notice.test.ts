/* <ImpersonationNotice> (components/app/session-actions.tsx) — debt #38, closed 23 Sep 2026.

   The strip that tells an ops_admin they are acting as someone else was a `<p>` tinted with a
   10% wash of --signal: amber spent on something that is not a transacted price (rule 7),
   1.15:1 against the page, stopped about 530px across by the base `p { max-width: 68ch }`,
   and with no way out of the state inside it. It is now an inverted neutral strip built on
   the catalog's `serafimcloud/banner`: the page's ink as its ground, a mask icon, the
   sentence with the name in bold, and "Stop impersonating" inside it.

   Rendered to static markup the way tests/unit/components/app/workspace-kit.test.ts renders
   the workspace — `createElement`, not JSX, because vitest.config.ts collects `*.test.ts`
   only. What a static render can prove is asserted here: the structure (a `<div>` that can
   hold a form, one live region on the sentence alone, the icon that carries the meaning
   without colour, the exit), and that the strip spends no reserved colour. The contrast of
   the pair is tests/unit/lib/contrast.test.ts's; the sticky, the fitted workspace and axe
   are measured in a browser by e2e/journeys/admin.spec.ts. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useLinkStatus: () => ({ pending: false }),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))
// The Server Actions are never called by a static render; stubbing them keeps the auth and
// database modules they import out of a unit test.
vi.mock('@/lib/actions/auth/impersonate', () => ({
  stopImpersonatingAction: async () => ({ status: 'idle' }),
  impersonateUserAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/actions/auth/sign-out', () => ({ signOutAction: async () => ({ status: 'idle' }) }))

const { ImpersonationNotice, SessionActions } = await import('@/components/app/session-actions')
const { buttonVariants } = await import('@/components/ui/button')
const { cn } = await import('@/lib/utils')

/** The class the catalog <Button> computes for the strip's Stop, and nothing else: its own
 *  `cn(buttonVariants({ variant, size, className }))` with the `secondary` / `sm` the strip
 *  picks and the `self-start` <SubmitButton> adds (components/app/submit-button.tsx). */
const CATALOG_STOP = cn(buttonVariants({ variant: 'secondary', size: 'sm', className: 'self-start' }))

const NAME = 'Ruth Adeyemi'

/** The two strings a Stop that did not stop is said in (`common.shell.stopFailed`,
 *  `common.details`) — required since the Wave 1 closing gate, so no caller can render a
 *  refusal as a bare code. */
const WORDS = { failedLabel: 'You are still acting as them. Try again.', detailsLabel: 'Details' }

/** The shell's own strings, read from the messages files rather than retyped, so a reworded
 *  sentence or exit (the TR exit's wording is under review) is what this file renders. */
function shell(locale: 'en' | 'tr'): { sentence: string; stop: string } {
  const common = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', '..', 'messages', locale, 'common.json'), 'utf8')) as {
    shell: { impersonating: string; stopImpersonating: string }
  }
  return { sentence: common.shell.impersonating, stop: common.shell.stopImpersonating }
}

const CASES = (['en', 'tr'] as const).map((locale) => ({ locale, ...shell(locale) }))

const render = (c: (typeof CASES)[number]) =>
  renderToStaticMarkup(h(ImpersonationNotice, { locale: c.locale, sentence: c.sentence, name: NAME, stopLabel: c.stop, ...WORDS }))

/** An attribute value as the browser reads it: React escapes `&` and `'` in markup (the
 *  catalog's `[&_svg]:…` and `[class*='size-']` selectors carry both). */
const attr = (v: string) => v.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

/** Tags (and React's `<!-- -->` text separators) out, entities back, whitespace collapsed. */
const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()

/** The opening tag of the root element and its class list. */
function root(html: string): { tag: string; open: string; classes: string[] } {
  const open = /^<([a-z]+)\b[^>]*>/.exec(html)
  if (!open) throw new Error('no root element')
  const cls = /\bclass="([^"]*)"/.exec(open[0])
  return { tag: open[1], open: open[0], classes: (cls?.[1] ?? '').split(/\s+/).filter(Boolean) }
}

/** The one `role="status"` element, whole: its `<p …>` through the matching `</p>`. */
function status(html: string): string {
  const m = /<p\b[^>]*\brole="status"[^>]*>[\s\S]*?<\/p>/.exec(html)
  if (!m) throw new Error('no status paragraph')
  return m[0]
}

/* The reserved colours: the four meanings (transacted, direction, provider, refusal) and the
   colour-mix wash the old amber tint was made of. */
const RESERVED = /--signal|--destructive|--identity-|--up\b|--down\b|color-mix|\b(?:bg|text|border|ring|outline|shadow|fill|stroke)-(?:signal|destructive|up|down)\b/

describe('<ImpersonationNotice> — the inverted neutral strip (debt #38)', () => {
  for (const c of CASES) {
    describe(c.locale, () => {
      const html = render(c)

      it('the root is a <div> carrying data-impersonating and data-shell-chrome — a <p> cannot hold the exit form', () => {
        const r = root(html)
        expect(r.tag).toBe('div')
        // Presence is what the selectors read (`[data-impersonating]`, and print's
        // `[data-shell-chrome]`); React writes a boolean data attribute as "true".
        expect(r.open).toMatch(/\sdata-impersonating(?:="[^"]*")?[\s>]/)
        expect(r.open).toMatch(/\sdata-shell-chrome(?:="[^"]*")?[\s>]/)
      })

      /* Round 4 (11 Oct 2026): the chrome left <main>, so the strip sits between the header and
         <main> — outside every landmark unless it is one. It is a region named by its sentence. */
      it('the root is a named region: role="region", named by the sentence with the name substituted', () => {
        const { open } = root(html)
        expect(open).toMatch(/\srole="region"[\s>]/)
        const label = /\saria-label="([^"]*)"/.exec(open)?.[1]
        expect(label, 'the region has an accessible name').toBeDefined()
        expect(attr(label!)).toBe(c.sentence.replace('{name}', NAME))
      })

      it('exactly one role="status", on a <p>, reading the sentence with the name substituted, the name in <strong>', () => {
        expect(html.match(/role="status"/g) ?? []).toHaveLength(1)
        const s = status(html)
        expect(s.startsWith('<p')).toBe(true)
        expect(text(s)).toBe(c.sentence.replace('{name}', NAME))
        expect(s).toMatch(new RegExp(`<strong\\b[^>]*>${NAME}</strong>`))
        // No placeholder survives into the page.
        expect(html).not.toContain('{name}')
      })

      it('an aria-hidden icon comes before the sentence — the meaning is not carried by colour alone', () => {
        const svg = html.search(/<svg\b[^>]*\baria-hidden="true"/)
        const st = html.indexOf('role="status"')
        expect(svg).toBeGreaterThanOrEqual(0)
        expect(svg).toBeLessThan(st)
      })

      it('the exit is inside the strip: a <form> holding a submit button with the label, and the live sentence holds neither', () => {
        const form = /<form\b[^>]*>[\s\S]*?<\/form>/.exec(html)
        expect(form).not.toBeNull()
        const button = /<button\b[^>]*\btype="submit"[^>]*>([\s\S]*?)<\/button>/.exec(form![0])
        expect(button).not.toBeNull()
        expect(text(button![1])).toBe(c.stop)
        const s = status(html)
        expect(s).not.toContain('<form')
        expect(s).not.toContain('<button')
      })

      /* The regression guard for #38. The catalog <Button>'s class string carries the stock
         shadcn `aria-invalid:border-destructive` family (inert — nothing sets aria-invalid on a
         submit button) and the `secondary` variant's neutral hover, `color-mix(var(--secondary),
         var(--foreground))`. Neither is the strip's choice, and components/ui/** is not edited
         (rule 16), so that string alone is set aside — but only after it is proved to be the
         catalog's own, token for token. A class the strip ADDED to its button (a
         `bg-destructive`, a `ring-signal`) makes the string differ from CATALOG_STOP and fails
         the first assertion; it is never masked. Everything else the strip paints is checked. */
      it('the strip spends no reserved colour — no amber, no red, no direction, no identity, no tint', () => {
        const buttons = html.match(/<button\b[^>]*>/g) ?? []
        expect(buttons).toHaveLength(1)
        const button = buttons[0] ?? ''
        expect(button).toMatch(/\bdata-variant="secondary"/)
        expect(button).toMatch(/\bdata-size="sm"/)
        const cls = /\bclass="([^"]*)"/.exec(button)?.[1]
        expect(cls, 'the Stop button has a class').toBeDefined()
        expect(attr(cls!), "the Stop button's class is the catalog's secondary/sm and nothing the strip added").toBe(CATALOG_STOP)
        const own = html.replace(button, '<button>')
        expect(own).not.toMatch(RESERVED)
      })

      it('the ground is the page ink turned around, and the only edge is the neutral hairline', () => {
        const { classes } = root(html)
        expect(classes).toContain('bg-foreground')
        expect(classes).toContain('text-background')
        for (const k of classes.filter((k) => /(^|:)border/.test(k))) expect(['border-b', 'border-border']).toContain(k)
      })
    })
  }

  it('a sentence without the placeholder is shown as it is', () => {
    const html = renderToStaticMarkup(
      h(ImpersonationNotice, { locale: 'en', sentence: 'You are acting as someone else.', name: NAME, stopLabel: 'Stop impersonating', ...WORDS }),
    )
    expect(text(status(html))).toBe('You are acting as someone else.')
  })
})

describe('<SessionActions> — the account menu keeps its exit beside Sign out', () => {
  const labels = { signOut: 'Sign out', stopImpersonating: 'Stop impersonating', impersonating: 'You are acting as {name}.', stopFailed: WORDS.failedLabel, details: WORDS.detailsLabel }
  const buttons = (html: string) => Array.from(html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)).map((m) => ({ open: m[0], label: text(m[1]) }))

  it('impersonating: Stop impersonating, then Sign out, each its own form', () => {
    const html = renderToStaticMarkup(h(SessionActions, { locale: 'en', impersonating: NAME, labels }))
    expect(buttons(html).map((b) => b.label)).toEqual(['Stop impersonating', 'Sign out'])
    expect(html.match(/<form\b/g) ?? []).toHaveLength(2)
  })

  it('not impersonating: Sign out alone', () => {
    const html = renderToStaticMarkup(h(SessionActions, { locale: 'en', impersonating: null, labels }))
    expect(buttons(html).map((b) => b.label)).toEqual(['Sign out'])
  })

  it('one verb, one look: the design-system button, not the mono uppercase letter-spaced control', () => {
    const html = renderToStaticMarkup(h(SessionActions, { locale: 'en', impersonating: NAME, labels }))
    for (const b of buttons(html)) {
      expect(b.open).toMatch(/\bdata-slot="button"/)
      expect(b.open).not.toMatch(/\bfont-mono\b|\buppercase\b|tracking-\[/)
    }
  })
})

/* WHEN STOP DOES NOT STOP (23 Sep 2026). The form used to ignore its own result, so a refused
   or failed stop left a click that visibly did nothing. <StopFailed> says so in a sentence with
   the code in a Details fold (Wave 1) — in the ink of whatever it sits on, never
   `text-destructive`, which is under AA on the strip (contrast.test.ts pins
   4.15 / 2.77). A static render cannot submit, so <AuthForm> is stood in for by one that hands
   its render prop a settled state; this block re-imports the component under that stand-in. */
describe('<ImpersonationNotice> — a Stop that did not stop says so', () => {
  async function renderSettled(state: { status: string; code?: string }) {
    vi.resetModules()
    vi.doMock('@/components/auth/auth-form', () => ({
      AuthForm: ({ children }: { children: (s: unknown) => ReactNode }) => h('form', null, children(state)),
    }))
    try {
      const mod = await import('@/components/app/session-actions')
      return renderToStaticMarkup(h(mod.ImpersonationNotice, { locale: 'en', sentence: CASES[0].sentence, name: NAME, stopLabel: CASES[0].stop, ...WORDS }))
    } finally {
      vi.doUnmock('@/components/auth/auth-form')
      vi.resetModules()
    }
  }

  /* The refusal shape (Wave 1): a sentence, and the code in a closed Details fold — for a
     refusal and an error alike. There is no bare-code form any more: the words are required. */
  for (const outcome of ['refused', 'error'] as const) {
    it(`${outcome}: a sentence, the code in a closed Details fold, inside the exit's form, outside the live sentence, in no reserved colour`, async () => {
      const html = await renderSettled({ status: outcome, code: 'barrier_crossing' })
      const alert = /<div\b[^>]*\brole="alert"[^>]*>([\s\S]*?)<\/div>/.exec(html)
      expect(alert, 'a role="alert" block').not.toBeNull()
      expect(alert![1]).toContain(WORDS.failedLabel)
      // The summary reads its word first; the house chevron (components/app/fold.tsx) follows it in
      // the markup, aria-hidden, and is drawn first by `order-first` (Round 4 polish §1.6).
      expect(alert![1]).toMatch(/<details[^>]*><summary[^>]*>Details<svg\b[^>]*\bdata-fold-chevron[^>]*>[\s\S]*?<\/svg><\/summary><code>barrier_crossing<\/code><\/details>/)
      expect(alert![1]).toMatch(/<svg\b[^>]*\baria-hidden="true"[^>]*\bdata-fold-chevron/)
      expect(alert![1].replace(/<details[\s\S]*<\/details>/, '')).not.toContain('barrier_crossing')
      expect(html, 'never the bare code').not.toMatch(/<p\b[^>]*\brole="alert"[^>]*><code>/)
      const form = /<form\b[^>]*>[\s\S]*?<\/form>/.exec(html)
      expect(form?.[0]).toContain('role="alert"')
      expect(status(html)).not.toContain('barrier_crossing')
      expect(html.replace(/<button\b[^>]*>/, '<button>')).not.toMatch(RESERVED)
    })
  }

  it('idle and ok: no alert', async () => {
    expect(await renderSettled({ status: 'idle' })).not.toContain('role="alert"')
    expect(await renderSettled({ status: 'ok', code: 'stopped' })).not.toContain('role="alert"')
  })
})

