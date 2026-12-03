/* <Refusal> — one sentence, then a Details fold (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC
   §2.2 item 4, R26, AM-W1-5; components/app/refusal.tsx).

   What a refused reader sees first is what happened, in words, and the one remedy. The reason
   code, the rule's sentence and the audit id are in a closed native <details> — still in the
   markup and the accessibility tree, and still where e2e/journeys/smoke.spec.ts reads the code.
   Rendered with `createElement` — vitest.config.ts collects `*.test.ts` only. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { Refusal } = await import('@/components/app/refusal')

const SOURCE = readFileSync(join(__dirname, '..', '..', '..', '..', 'components', 'app', 'refusal.tsx'), 'utf8')
/** e2e/journeys/smoke.spec.ts and redirects.spec.ts, verbatim. */
const FRAME_REFUSAL = /role="alert"[^>]*>(?:(?!<\/div>)[\s\S])*?<code>([a-z_]+)<\/code>/
const LABELS = { label: 'Details', rule: 'Rule', audited: 'This refusal is recorded in the audit trail.' }
const props = {
  code: 'corridor_empty',
  rule: '20 §5 D10 — the floor exceeds the ceiling: no price leaves both sides better off after fees',
  message: 'No price works for both sides. Lower the floor or wait for the desk.',
  auditId: '4471',
  labels: LABELS,
}
const render = (extra: Record<string, unknown> = {}) => renderToStaticMarkup(h(Refusal, { ...props, ...extra }))
/** The TEXT outside the fold — what a reader sees before opening anything (the code still
 *  rides in the alert's `data-refusal-code` attribute, which is not text). */
const outside = (html: string) => html.replace(/<details[\s\S]*<\/details>/, '').replace(/<[^>]+>/g, ' ')

describe('<Refusal>: a sentence and a Details fold', () => {
  it('the sentence is visible, and no code, rule or audit id is outside the fold', () => {
    const html = render()
    expect(outside(html)).toContain(props.message)
    expect(outside(html)).not.toContain('corridor_empty')
    expect(outside(html)).not.toContain('4471')
    expect(outside(html)).not.toContain('the floor exceeds the ceiling')
    expect(html.replace(/<details[\s\S]*<\/details>/, '')).not.toContain('<code')
  })

  it('the fold holds the code, the rule sentence (citation in title), the audit id and the audited line', () => {
    const fold = /<details[\s\S]*<\/details>/.exec(render())?.[0] ?? ''
    expect(fold).toContain('<summary')
    expect(fold).toContain('>Details</summary>')
    expect(fold).toContain('<code>corridor_empty</code>')
    expect(fold).toContain('Rule: the floor exceeds the ceiling')
    expect(fold).toContain('title="20 §5 D10"')
    expect(fold).toContain('<code>4471</code>')
    expect(fold).toContain(LABELS.audited)
    expect(fold, 'closed by default').not.toMatch(/<details[^>]*\sopen/)
  })

  it('the smoke regex still binds the code (no </div> between the alert and the <code>), with and without a remedy', () => {
    expect(FRAME_REFUSAL.exec(render())?.[1]).toBe('corridor_empty')
    expect(FRAME_REFUSAL.exec(render({ action: { label: 'Back', href: '/register' } }))?.[1]).toBe('corridor_empty')
  })

  it('a code the caller has no sentence for leads with the audited sentence — never the code, never the detail (Wave 1 closing gate)', () => {
    const html = render({ message: undefined, rule: '' })
    expect(outside(html)).toContain(LABELS.audited)
    expect(outside(html)).not.toContain('corridor_empty')
    expect(html.replace(/<details[\s\S]*<\/details>/, '')).not.toContain('<code')
    const fold = /<details[\s\S]*<\/details>/.exec(html)?.[0] ?? ''
    expect(fold).toContain('<code>corridor_empty</code>')
    // Said once: the fold neither repeats the headline nor prints an empty "Rule:".
    expect(fold).not.toContain(LABELS.audited)
    expect(fold).not.toContain('Rule:')
    expect(FRAME_REFUSAL.exec(html)?.[1]).toBe('corridor_empty')
  })

  /* SECURITY-R1 hand-off (25 Sep 2026): the step-up, two-step and suspension codes reached the
     areas before their catalogues did, so `refusalRule(code)` answered `undefined` and the first
     refused seat took the page down at `rule.indexOf`. A code no catalogue knows now renders. */
  describe('a code no catalogue knows never crashes the page', () => {
    const fold = (html: string) => /<details[\s\S]*<\/details>/.exec(html)?.[0] ?? ''
    const unknown = { code: 'step_up_required', auditId: undefined }

    it.each([
      ['undefined', undefined],
      ['null', null],
      ['empty', ''],
      ['blank', '   '],
    ])('a %s rule renders, prints no "Rule:" line, and keeps the code in the fold', (_name, rule) => {
      let html = ''
      expect(() => (html = render({ ...unknown, rule, message: 'Confirm it is you to continue.' }))).not.toThrow()
      expect(outside(html)).toContain('Confirm it is you to continue.')
      expect(fold(html)).toContain('<code>step_up_required</code>')
      expect(fold(html)).not.toContain('Rule:')
      expect(FRAME_REFUSAL.exec(html)?.[1]).toBe('step_up_required')
    })

    it('with no sentence of its own it leads with the area fallback — never the code', () => {
      const html = render({ ...unknown, rule: undefined, message: undefined, fallback: 'This action was refused.' })
      expect(outside(html)).toContain('This action was refused.')
      expect(outside(html)).not.toContain('step_up_required')
      expect(fold(html)).toContain('<code>step_up_required</code>')
      // The fallback is the headline; the fold still says the refusal was recorded.
      expect(fold(html)).toContain(LABELS.audited)
    })

    it.each([
      ['an untranslated key path (what next-intl prints in production)', 'auth.refusals.step_up_required'],
      ['the bare code', 'step_up_required'],
      ['an empty string', ''],
      ['a non-string', 42],
    ])('a "sentence" that is %s counts as missing', (_name, message) => {
      const html = render({ ...unknown, rule: undefined, message, fallback: 'This action was refused.' })
      expect(outside(html)).toContain('This action was refused.')
      expect(outside(html)).not.toContain('step_up_required')
      expect(outside(html)).not.toContain('auth.refusals')
    })

    it('with neither a sentence nor a fallback it leads with the audited line', () => {
      const html = render({ ...unknown, rule: undefined, message: undefined, fallback: 'area.refusals.fallback' })
      expect(outside(html)).toContain(LABELS.audited)
      expect(outside(html)).not.toContain('area.refusals')
      expect(fold(html)).not.toContain(LABELS.audited)
    })

    it('a rule that is only the code (indexRefusalRule echoes an unknown code) is not printed as a rule', () => {
      const html = render({ ...unknown, rule: 'step_up_required', message: 'Confirm it is you to continue.' })
      expect(fold(html)).not.toContain('Rule:')
      expect(fold(html).match(/step_up_required/g)).toHaveLength(1)
    })

    it('a rule with no em dash is shown whole, with no citation title', () => {
      const html = render({ ...unknown, rule: 'a sensitive act needs the password again', message: 'Confirm it is you to continue.' })
      expect(fold(html)).toContain('Rule: a sensitive act needs the password again')
      expect(fold(html)).not.toContain('title=')
    })
  })

  it('data-refusal-code names the refusal on the alert, for a lookup that does not open the fold', () => {
    expect(render()).toMatch(/<div role="alert" data-refusal-code="corridor_empty"/)
  })

  it('the tint string is byte-identical (tests/unit/lib/contrast.test.ts measures it) and the edge is the neutral hairline', () => {
    expect(SOURCE).toContain('className="rounded-md border border-border bg-[color-mix(in_srgb,var(--destructive)_10%,transparent)] px-4 py-3.5"')
  })

  it('the remedy is a stock outline Button — no red edge, no red hover fill (R26, AM-W1-5)', () => {
    const html = render({ action: { label: 'Back', href: '/register' } })
    const a = /<a\b[^>]*>Back<\/a>/.exec(html)?.[0] ?? ''
    expect(a, 'the remedy is found (negative control)').not.toBe('')
    expect(a).toContain('href="/register"')
    expect(a).toContain('data-variant="outline"')
    expect(a).not.toMatch(/[\s"]border-destructive[\s"]|hover:bg-destructive|[\s"]text-destructive[\s"]/)
    expect(SOURCE).not.toMatch(/border-destructive/)
  })

  it('no uppercase and no tracking anywhere in it', () => {
    expect(render({ action: { label: 'Back', href: '/register' } })).not.toMatch(/\buppercase\b|tracking-\[/)
  })
})
