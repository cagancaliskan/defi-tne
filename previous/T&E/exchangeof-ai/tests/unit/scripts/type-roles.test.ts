/* scripts/codemods/type-roles.ts — the Round 4 · Part 1 type-role codemod (lane Y), kept (it is
   idempotent: run again after a merge and it only rewrites what a branch brought back). What is
   pinned: the size → role map, which leading is deleted and which is merged or kept (outside landing
   and /method only leading-none, the print-shared figure row and the plan-pinned field label survive), that
   comments and `components/ui/**` are not touched, and that the reverse token map is the inverse
   the golden / sha256 re-pins rely on. */
import { describe, expect, it } from 'vitest'

import { isScreen, overridesAllowed, reverseRoles, ROLE_LEADING_PX, ROLE_OF, transform } from '../../../scripts/codemods/type-roles'

const run = (src: string, file = 'components/app/x.tsx') => transform(file, src)

describe('type-roles codemod', () => {
  it('maps every size the plan names to its role', () => {
    const cases: [string, string][] = [
      ['text-[12px]', 'text-caption'], ['text-xs', 'text-caption'],
      ['text-[13px]', 'text-footnote'],
      ['text-[14px]', 'text-body'], ['text-sm', 'text-body'],
      ['text-[15px]', 'text-callout'], ['text-[16px]', 'text-callout'], ['text-base', 'text-callout'],
      ['text-[17px]', 'text-headline'], ['text-lg', 'text-headline'],
      ['text-[20px]', 'text-title'], ['text-[22px]', 'text-title'], ['text-xl', 'text-title'],
      ['text-[24px]', 'text-display'], ['text-[28px]', 'text-display'], ['text-2xl', 'text-display'],
    ]
    for (const [from, to] of cases) expect(run(`<p className="m-0 ${from} text-muted-foreground">`).out, from).toBe(`<p className="m-0 ${to} text-muted-foreground">`)
    expect(Object.keys(ROLE_OF).length).toBe(cases.length + 1) // + the /method text-[14.5px]
  })

  it('keeps variants, and rewrites a size inside a cn() call or a template literal', () => {
    expect(run(`<p className="md:text-[13px] [&_p]:text-xs before:text-[15px]">`).out).toBe(`<p className="md:text-footnote [&_p]:text-caption before:text-callout">`)
    expect(run("cn('flex text-[12px]', on && 'text-[13px]')").out).toBe("cn('flex text-caption', on && 'text-footnote')")
    expect(run('className={`m-0 text-[13px] ${x ? "a" : "b"}`}').out).toBe('className={`m-0 text-footnote ${x ? "a" : "b"}`}')
  })

  it('leaves what is not a size: a colour, a role already, a relative size, a bare word', () => {
    const same = `<p className="text-muted-foreground text-foreground text-caption text-callout/6 text-[0.85em] text-[length:inherit] text-[inherit] text-base-x">`
    expect(run(same).out).toBe(same)
    expect(run('const label = "the text-xs of it"').out).toBe('const label = "the text-caption of it"') // a string is a string: the codemod reads class tokens, not intent
  })

  it('deletes a leading equal to the role default, whichever way it is spelled', () => {
    expect(run(`<p className="text-[12px] leading-4 m-0">`).out).toBe(`<p className="text-caption m-0">`)
    expect(run(`<p className="m-0 text-[13px] leading-[18px]">`).out).toBe(`<p className="m-0 text-footnote">`)
    expect(run(`<p className="leading-5 text-[14px] m-0">`).out).toBe(`<p className="text-body m-0">`)
    expect(run(`<p className="text-[24px] leading-[30px] font-semibold">`).out).toBe(`<p className="text-display font-semibold">`)
    expect(run(`<p className="text-[13px] leading-[18px]">`).leadingDeleted).toBe(1)
    for (const [role, px] of Object.entries(ROLE_LEADING_PX)) expect(px, role).toBeGreaterThan(0)
  })

  it('deletes an override outside landing and /method: the role\'s own line-height wins', () => {
    const r = run(`<p className="text-[13px] leading-5 m-0">`)
    expect(r.out).toBe(`<p className="text-footnote m-0">`)
    expect(r.leadingStripped).toBe(1)
    expect(r.kept).toHaveLength(0)
    // a role already written is paired the same way (a branch that brings an override back)
    expect(run(`<p className="m-0 max-w-[60ch] text-body leading-[21px]" data-sheet-next="">`).out).toBe(`<p className="m-0 max-w-[60ch] text-body" data-sheet-next="">`)
    expect(run(`<p className="text-display leading-8 font-semibold">`).out).toBe(`<p className="text-display font-semibold">`)
    expect(run(`<p className="text-caption leading-4">`).leadingDeleted).toBe(1)
    // a role and a leading of different variants are not a pair
    expect(run(`<p className="text-footnote md:leading-5">`).out).toBe(`<p className="text-footnote md:leading-5">`)
  })

  it('keeps leading-none (box geometry), the print-shared figure row and the plan-pinned field label, and reports them', () => {
    const none = run(`<div className="r flex border text-footnote leading-none">`)
    expect(none.out).toBe(`<div className="r flex border text-footnote leading-none">`)
    expect(none.kept).toHaveLength(1)
    expect(none.kept[0].text).toContain('leading-none')
    const paper = run(`<div className="mt-2 text-caption leading-[1.6] text-muted-foreground">`, 'components/figure/figure.tsx')
    expect(paper.out).toBe(`<div className="mt-2 text-caption leading-[1.6] text-muted-foreground">`)
    expect(paper.kept).toHaveLength(1)
    // the plan writes the auth field's label row at leading-4 (the sign-up arithmetic counts it)
    expect(run(`<Label className="text-footnote leading-4 text-foreground">`, 'components/auth/field.tsx').kept).toHaveLength(1)
    expect(run(`<p className="text-caption leading-snug">`, 'components/auth/field.tsx').out).toBe(`<p className="text-caption">`)
  })

  it('merges an override into the size in components/landing and app/[locale]/method: text-callout/6', () => {
    expect(overridesAllowed('components/landing/hero.tsx')).toBe(true)
    expect(overridesAllowed('app/[locale]/method/page.tsx')).toBe(true)
    expect(overridesAllowed('components/app/x.tsx')).toBe(false)
    expect(run(`<p className="m-0 text-[15px] leading-6 text-muted-foreground">`, 'components/landing/how-it-works.tsx').out).toBe(`<p className="m-0 text-callout/6 text-muted-foreground">`)
    expect(run(`<pre className="font-mono text-[12px] leading-[1.6]">`, 'app/[locale]/method/page.tsx').out).toBe(`<pre className="font-mono text-caption/[1.6]">`)
    expect(run(`<h2 className="text-[24px] leading-8 font-medium">`, 'components/landing/closing.tsx').out).toBe(`<h2 className="text-display/8 font-medium">`)
    // a default leading is deleted even in landing
    expect(run(`<p className="text-[15px] leading-[22px]">`, 'components/landing/closing.tsx').out).toBe(`<p className="text-callout">`)
    // a role already written in landing merges its override too
    expect(run(`<p className="text-callout leading-6">`, 'components/landing/closing.tsx').out).toBe(`<p className="text-callout/6">`)
  })

  it('pairs a leading with the size of its own variant only', () => {
    expect(run(`<p className="text-[13px] md:text-[14px] md:leading-5">`).out).toBe(`<p className="text-footnote md:text-body">`)
    expect(run(`<p className="before:text-[15px] text-[20px] leading-[26px]">`).out).toBe(`<p className="before:text-callout text-title">`)
  })

  it('does not read comments, and a stray apostrophe in JSX text does not swallow the next class string', () => {
    const src = `/* a text-[13px] label */\n// text-xs here\nconst a = <p>don't <b className="text-[13px]">x</b></p>`
    expect(run(src).out).toBe(`/* a text-[13px] label */\n// text-xs here\nconst a = <p>don't <b className="text-footnote">x</b></p>`)
  })

  it('is idempotent', () => {
    const once = run(`<p className="text-[13px] leading-[18px] md:text-xs">`).out
    expect(run(once).out).toBe(once)
    expect(run(once).replaced).toBe(0)
  })

  it('the scope is screen code: not the catalog, the printed report, the report pages or the dev gallery', () => {
    expect(isScreen('components/app/data-table.tsx')).toBe(true)
    expect(isScreen('app/[locale]/(customer)/market/page.tsx')).toBe(true)
    expect(isScreen('components/ui/button.tsx')).toBe(false)
    expect(isScreen('components/report/pdf.tsx')).toBe(false)
    expect(isScreen('app/r/[id]/page.tsx')).toBe(false)
    expect(isScreen('app/[locale]/dev/components/page.tsx')).toBe(false)
    expect(isScreen('app/globals.css')).toBe(false)
    expect(isScreen('lib/fmt/fmt-v0.ts')).toBe(false)
  })

  it('the reverse token map turns every role back into a pixel size, and only a whole class token', () => {
    expect(reverseRoles('<p class="text-caption text-footnote text-body text-callout text-headline text-title text-display">')).toBe(
      '<p class="text-[12px] text-[13px] text-[14px] text-[15px] text-[17px] text-[20px] text-[24px]">',
    )
    expect(reverseRoles('md:text-footnote print:text-caption')).toBe('md:text-[13px] print:text-[12px]')
    expect(reverseRoles('text-bodyx text-callouts font-body data-text-title')).toBe('text-bodyx text-callouts font-body data-text-title')
    // a round trip through the codemod is stable for a string written with the canonical sizes
    const canonical = '<p className="m-0 text-[13px] text-muted-foreground md:text-[14px]">'
    expect(reverseRoles(run(canonical).out)).toBe(canonical)
  })
})
