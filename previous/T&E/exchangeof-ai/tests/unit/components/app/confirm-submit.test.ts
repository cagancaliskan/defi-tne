/* <ConfirmSubmit> (components/app/confirm-submit.tsx) — debt #41, closed 24 Sep 2026.

   The founder, shown the red confirm button: "idk do what's logical". The stock destructive
   Button is red words on its own red tint and misses AA on nearly every ground
   (tests/unit/lib/contrast.test.ts measures it), so the confirming submit is now the stock
   `default` Button whatever the tone — the dark button always means "this happens now" — and
   the red lives in the trigger's words, the mark beside the question and the words. Since Wave 1
   (24 Sep 2026, AM-W1-5) the trigger is a stock `outline` Button with a neutral edge and red INK
   for `critical`: no house control keeps a red edge.
   `data-confirm` names the tone on the trigger and on the open question, so a journey
   (e2e/journeys/market-seller.spec.ts) can find either.

   Rendered to static markup the way the other component tests here render — `createElement`,
   not JSX, because vitest.config.ts collects `*.test.ts` only. The open question appears on a
   click, which a static render cannot make: `react`'s `useState` is wrapped so that, while
   `open.value` is set, the component's one `useState(false)` answers `true`. Nothing else in
   these trees starts from `false` (the Register form's key and last state, the index form's
   key, are a function and an object). The source is read as well, for the two facts the spec
   asks of it: the group carries `data-confirm={tone}`, and the mark renders only for
   `critical`. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const open = vi.hoisted(() => ({ value: false }))

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  const useState = ((init: unknown) => actual.useState(open.value && init === false ? true : init)) as typeof actual.useState
  return { ...actual, default: { ...actual, useState }, useState }
})
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))

const { ConfirmSubmit } = await import('@/components/app/confirm-submit')
const { SubmitButton } = await import('@/components/app/submit-button')
const { ActionButton } = await import('@/components/register/action-button')
const { IndexActionForm } = await import('@/components/index/action-form')

const ROOT = join(__dirname, '..', '..', '..', '..')
const SOURCE = readFileSync(join(ROOT, 'components', 'app', 'confirm-submit.tsx'), 'utf8')

const LABELS = { title: 'Withdraw this offer', consequence: 'Buyers stop seeing it at once.', trigger: 'Withdraw', cancel: 'Keep it' }

/** The attributes of the first element whose opening tag matches `re`. */
const tag = (html: string, re: RegExp) => re.exec(html)?.[0] ?? ''
/** The trigger: the button that carries `data-confirm` (the stock Button writes its own
 *  `data-slot` first, so the tag does not start with `type`). */
const TRIGGER = /<button\b[^>]*\bdata-confirm="[^"]*"[^>]*>/

function render(node: ReturnType<typeof h>, asking = false): string {
  open.value = asking
  try {
    return renderToStaticMarkup(node)
  } finally {
    open.value = false
  }
}

const confirm = (tone?: 'critical' | 'default') =>
  h(ConfirmSubmit, { labels: LABELS, ...(tone ? { tone } : {}), children: h(SubmitButton, { label: 'Withdraw', pendingLabel: 'Withdrawing…' }) })

afterEach(() => {
  open.value = false
})

describe('the trigger names its tone', () => {
  it('critical by default: data-confirm="critical", a stock outline Button with red words and no red edge, and no submit yet', () => {
    const html = render(h('form', null, confirm()))
    const trigger = tag(html, TRIGGER)
    expect(trigger, 'the trigger is found (negative control)').not.toBe('')
    expect(trigger).toContain('data-confirm="critical"')
    expect(trigger).toContain('type="button"')
    expect(trigger).toContain('data-variant="outline"')
    expect(trigger).toMatch(/class="[^"]*\btext-destructive\b/)
    // The stock Button's own `aria-invalid:border-destructive` is a field state, not ours.
    expect(trigger, 'no coloured edge (AM-W1-5)').not.toMatch(/style="|[\s"]border-destructive[\s"]|border-color/)
    expect(html, 'the real submit waits for the question').not.toContain('type="submit"')
    expect(html).not.toContain('role="group"')
  })

  it('tone="default": data-confirm="default", foreground words, the same neutral outline', () => {
    const trigger = tag(render(h('form', null, confirm('default'))), TRIGGER)
    expect(trigger).toContain('data-confirm="default"')
    expect(trigger).toContain('data-variant="outline"')
    expect(trigger).toMatch(/class="[^"]*\btext-foreground\b/)
    expect(trigger).not.toMatch(/style="|text-destructive/)
  })
})

describe('the open question', () => {
  it('critical: the group carries data-confirm="critical", the mark, the words — and a default submit', () => {
    const html = render(h('form', null, confirm('critical')), true)
    const group = tag(html, /<div role="group"[^>]*>/)
    expect(group, 'the open question renders (negative control for the forced state)').not.toBe('')
    expect(group).toContain('data-confirm="critical"')
    expect(group).toContain(`aria-label="${LABELS.title}"`)
    expect(html).toMatch(/<svg[^>]*style="color:var\(--destructive\)"/)
    expect(html).toContain(LABELS.consequence)
    expect(tag(html, /<button[^>]*type="submit"[^>]*>/)).toContain('data-variant="default"')
    expect(html, 'no stock destructive anywhere in it').not.toContain('data-variant="destructive"')
  })

  it('default: data-confirm="default" and no mark', () => {
    const html = render(h('form', null, confirm('default')), true)
    expect(tag(html, /<div role="group"[^>]*>/)).toContain('data-confirm="default"')
    expect(html).not.toContain('<svg')
    expect(tag(html, /<button[^>]*type="submit"[^>]*>/)).toContain('data-variant="default"')
  })

  it('the source says so too: the group carries data-confirm={tone}, and the mark renders only for critical', () => {
    expect(SOURCE).toMatch(/<div\s+role="group"[^>]*\bdata-confirm=\{tone\}/)
    expect(SOURCE).toMatch(/<Button\b[^>]*?\bdata-confirm=\{tone\}/)
    expect(SOURCE).toMatch(/\{tone === 'critical' \? \(\s*<svg\b/)
  })
})

describe('the submit', () => {
  it('a SubmitButton inside a <form> renders the stock default Button', () => {
    const html = render(h('form', null, h(SubmitButton, { label: 'Suspend', pendingLabel: 'Working…' })))
    const button = tag(html, /<button[^>]*>/)
    expect(button).toContain('type="submit"')
    expect(button).toContain('data-variant="default"')
  })
})

const REGISTER_BANNER = { messages: {}, fallback: 'Something went wrong.', refusal: { label: 'Refused', rule: 'Rule', audited: 'Audited' }, invalid: { lede: 'Check', jump: 'Jump' } }
const registerAction = async () => ({ status: 'idle' as const })
const REVOKE = { title: 'Revoke this source', consequence: 'Ingest stops and the credential is emptied.', cancel: 'Keep it', submit: 'Revoke now' }

describe('<ActionButton> (components/register/action-button.tsx): a tone, and a default confirming submit', () => {
  const button = (props: Record<string, unknown>) =>
    h(ActionButton, { action: registerAction, locale: 'en', label: 'Revoke', pendingLabel: 'Working…', banner: REGISTER_BANNER, ...props } as Parameters<typeof ActionButton>[0])

  it('tone="critical" with confirm: the trigger is critical, and the confirming submit is default', () => {
    expect(tag(render(button({ tone: 'critical', confirm: REVOKE })), TRIGGER)).toContain('data-confirm="critical"')
    const html = render(button({ tone: 'critical', confirm: REVOKE }), true)
    expect(tag(html, /<div role="group"[^>]*>/)).toContain('data-confirm="critical"')
    const submit = tag(html, /<button[^>]*type="submit"[^>]*>/)
    expect(submit).toContain('data-variant="default"')
    expect(html).toContain(REVOKE.submit)
  })

  it('confirm with no tone is a default confirmation, and its submit is still default even when the button is outline', () => {
    const html = render(button({ confirm: REVOKE, variant: 'outline' }), true)
    expect(tag(html, /<div role="group"[^>]*>/)).toContain('data-confirm="default"')
    expect(tag(html, /<button[^>]*type="submit"[^>]*>/)).toContain('data-variant="default"')
  })

  it('without confirm it is one press in its own variant: outline by default (the alerts page), default when asked', () => {
    expect(tag(render(button({})), /<button[^>]*type="submit"[^>]*>/)).toContain('data-variant="outline"')
    expect(tag(render(button({ variant: 'default' })), /<button[^>]*type="submit"[^>]*>/)).toContain('data-variant="default"')
  })
})

const INDEX_LABELS = { submit: 'Suspend', submitting: 'Working…', done: 'Done', fallback: 'Something went wrong.', refusal: { label: 'Refused', rule: 'Rule', audited: 'Audited' }, refusals: {} }
const indexAction = async () => ({ status: 'idle' as const })
const SUSPEND = { title: 'Suspend this series', consequence: 'Nothing publishes until it is restored.', trigger: 'Suspend', cancel: 'Cancel' }

describe('<IndexActionForm> (components/index/action-form.tsx): a tone, and a default confirming submit', () => {
  const form = (props: Record<string, unknown>) =>
    h(IndexActionForm, { id: 'suspend', action: indexAction, labels: INDEX_LABELS, ...props } as Parameters<typeof IndexActionForm>[0])

  it('tone="critical" with confirm: the trigger is critical, and the confirming submit is default', () => {
    expect(tag(render(form({ tone: 'critical', confirm: SUSPEND })), TRIGGER)).toContain('data-confirm="critical"')
    const html = render(form({ tone: 'critical', confirm: SUSPEND, variant: 'outline' }), true)
    expect(tag(html, /<div role="group"[^>]*>/)).toContain('data-confirm="critical"')
    expect(tag(html, /<button[^>]*type="submit"[^>]*>/)).toContain('data-variant="default"')
  })

  it('without confirm the submit keeps the variant the page asked for', () => {
    expect(tag(render(form({ variant: 'outline' })), /<button[^>]*type="submit"[^>]*>/)).toContain('data-variant="outline"')
    expect(tag(render(form({})), /<button[^>]*type="submit"[^>]*>/)).toContain('data-variant="default"')
  })
})

/* CONTROLLED MODE (W2-L1, AM-W2-16): the caller owns the question. No trigger is drawn here — the
   caller draws its own beside the saved state — the box shows while `open` is true, and Cancel is
   the caller's. The members page keeps one question open at a time this way. */
describe('controlled mode', () => {
  const controlled = (isOpen: boolean) =>
    h(ConfirmSubmit, { labels: LABELS, tone: 'default', open: isOpen, onCancel: () => {}, children: h(SubmitButton, { label: 'Give', pendingLabel: 'Giving…' }) })

  it('closed: renders nothing at all — no trigger, no question, no submit', () => {
    expect(render(h('form', null, controlled(false)))).toBe('<form></form>')
  })

  it('open: the question and the real submit, without any trigger', () => {
    const html = render(h('form', null, controlled(true)))
    expect(tag(html, /<div role="group"[^>]*>/)).toContain('data-confirm="default"')
    expect(html).toContain('type="submit"')
    expect(tag(html, TRIGGER)).toBe('')
  })
})
