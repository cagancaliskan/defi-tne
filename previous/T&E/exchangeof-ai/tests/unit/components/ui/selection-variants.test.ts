/* Selection is visible on every radio, checkbox and switch (Round 3 · Drinking water, lane D).

   The catalog components in components/ui/{radio-group,checkbox,switch}.tsx paint their
   selected state with Tailwind's `data-checked:` variant, which compiles to `[data-checked]`.
   This project runs the Radix flavour of those components, and Radix stamps
   `data-state="checked"` — never `data-checked` — so the fill never painted and a chosen
   option looked exactly like an unchosen one (the transfer walk, Zeynep's "Sell" step).

   app/globals.css redefines `data-checked` / `data-unchecked` so they match either spelling.
   This test renders the real components, compiles the real class strings with the real
   variant blocks cut out of globals.css, and checks the two meet: the checked element carries
   the attribute Radix gives it, the compiled rule's selector matches that attribute, and the
   style it applies is a solid fill with no ring. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'

import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const GLOBALS = readFileSync(`${root}app/globals.css`, 'utf8')

/** The two `@custom-variant data-…` blocks, exactly as app/globals.css has them. */
function variantBlocks(): string {
  const blocks = GLOBALS.match(/@custom-variant data-(?:un)?checked \{[^}]*\{[^}]*\}[^}]*\}/g) ?? []
  return blocks.join('\n')
}

const classOf = (markup: string): string => /class="([^"]*)"/.exec(markup)?.[1] ?? ''

async function compiled(classes: string[]): Promise<string> {
  const css = `@theme { --color-primary: red; --color-input: blue; --color-ring: green; --spacing: 4px; }
@tailwind utilities;
${variantBlocks()}`
  return (await compile(css)).build(classes)
}

const radioChecked = renderToStaticMarkup(
  h(RadioGroup, { defaultValue: 'a' }, h(RadioGroupItem, { value: 'a' }), h(RadioGroupItem, { value: 'b' })),
)
const radioButtons = radioChecked.split('<button').slice(1).map((b) => `<button${b}`)
const checkboxOn = renderToStaticMarkup(h(Checkbox, { defaultChecked: true }))
const checkboxOff = renderToStaticMarkup(h(Checkbox))
const switchOn = renderToStaticMarkup(h(Switch, { defaultChecked: true }))
const switchOff = renderToStaticMarkup(h(Switch))

describe('selection variants (lane D)', () => {
  it('app/globals.css defines both variants', () => {
    expect(variantBlocks()).toContain('@custom-variant data-checked')
    expect(variantBlocks()).toContain('@custom-variant data-unchecked')
  })

  it('Radix stamps data-state="checked" on the selected radio, checkbox and switch, and "unchecked" on the rest', () => {
    expect(radioButtons).toHaveLength(2)
    expect(radioButtons[0]).toContain('data-state="checked"')
    expect(radioButtons[1]).toContain('data-state="unchecked"')
    expect(checkboxOn).toContain('data-state="checked"')
    expect(checkboxOff).toContain('data-state="unchecked"')
    expect(switchOn).toContain('data-state="checked"')
    expect(switchOff).toContain('data-state="unchecked"')
    // The attribute the catalog's Base UI spelling expects is not what Radix emits.
    for (const m of [radioChecked, checkboxOn, switchOn]) expect(m).not.toMatch(/\sdata-checked[=\s>]/)
  })

  it('the catalog files use the variant the globals.css block now covers', () => {
    expect(classOf(radioButtons[0]!)).toContain('data-checked:bg-primary')
    expect(classOf(checkboxOn)).toContain('data-checked:bg-primary')
    expect(classOf(switchOn)).toContain('data-checked:bg-primary')
    expect(classOf(switchOn)).toContain('data-unchecked:bg-input')
  })

  it('data-checked: compiles to a rule that matches data-state="checked" (and keeps data-checked)', async () => {
    const css = await compiled(['data-checked:bg-primary', 'data-checked:border-primary'])
    for (const rule of ['data-checked\\:bg-primary', 'data-checked\\:border-primary']) {
      const line = css.split('\n').find((l) => l.startsWith(`.${rule}`)) ?? ''
      expect(line, rule).toContain('[data-state="checked"]')
      expect(line, rule).toContain('[data-checked]')
    }
    expect(css).toMatch(/background-color: var\(--color-primary\)/)
  })

  it('data-unchecked:, not-data-checked: and the group-prefixed forms follow suit', async () => {
    const css = await compiled([
      'data-unchecked:bg-input',
      'group-has-[:focus-visible]/field-label:not-data-checked:border-input',
      'group-data-[size=default]/switch:data-checked:translate-x-2',
    ])
    expect(css).toContain('[data-state="unchecked"]')
    expect(css).toMatch(/not\(:is\(\[data-state="checked"\], \[data-checked\]\)\)/)
    expect(css).toMatch(/\.group-data-\\\[size\\=default\\\]\\\/switch\\:data-checked\\:translate-x-2[^{]*\[data-state="checked"\]/)
  })

  it('the checked style is a solid fill: primary background, no ring, no coloured edge beyond primary', () => {
    for (const markup of [radioButtons[0]!, checkboxOn, switchOn]) {
      const cls = classOf(markup).split(/\s+/)
      expect(cls).toContain('data-checked:bg-primary')
      // The selected state itself adds no ring (rule: no coloured edges / glows).
      expect(cls.filter((c) => /(^|:)data-checked:(ring|shadow|outline)/.test(c))).toEqual([])
    }
    // Unchecked and checked differ in the fill the rule paints, so the choice is visible.
    expect(classOf(switchOn)).toContain('data-unchecked:bg-input')
  })
})
