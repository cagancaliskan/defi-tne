/* The mail catalogue (critic B19): every template id P4a registered has a subject and a body
   in both locales, uses only the variables the catalogue declares, and renders clean through
   the copy gate with sample values in both locales. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

import { MAIL_TEMPLATES } from '@/adapters/mock/templates'
import { checkCopy } from '@/domain/copygate'
import { MAIL, renderMail } from '@/lib/report/mail'
import { SAMPLE } from '../../golden/report/mail-fixture'

/** Every source file that could send mail (tests excluded — they may exercise refusals). */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) sourceFiles(p, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(p)
  }
  return out
}

describe('mail senders ↔ catalogue', () => {
  it('every literal template id a sender passes is in the catalogue (the mailer throws UnknownTemplateError otherwise)', () => {
    const ids = new Set(MAIL_TEMPLATES.map((t) => t.id))
    const root = process.cwd()
    const unknown: string[] = []
    for (const dir of ['app', 'lib', 'db', 'scripts']) {
      for (const file of sourceFiles(join(root, dir))) {
        const text = readFileSync(file, 'utf8')
        for (const m of text.matchAll(/\btemplate:\s*['"`]([a-z][a-z0-9_]*\.[a-z0-9_.]+)['"`]/g)) {
          if (!ids.has(m[1])) unknown.push(`${relative(root, file)}:${text.slice(0, m.index).split('\n').length} ${m[1]}`)
        }
      }
    }
    expect(unknown).toEqual([])
  })
})

describe('mail catalogue ↔ messages/*/mail.json', () => {
  it('both locales carry exactly the catalogue ids', () => {
    const ids = MAIL_TEMPLATES.map((t) => t.id).sort()
    expect(Object.keys(MAIL.en).sort()).toEqual(ids)
    expect(Object.keys(MAIL.tr).sort()).toEqual(ids)
  })

  for (const tpl of MAIL_TEMPLATES) {
    for (const locale of ['en', 'tr'] as const) {
      it(`${tpl.id} (${locale}) uses only declared variables and renders clean`, () => {
        const b = MAIL[locale][tpl.id]
        const used = [...`${b.subject}\n${b.body}`.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
        for (const v of used) expect(tpl.vars, `${tpl.id} uses {${v}}`).toContain(v)
        const vars = Object.fromEntries(tpl.vars.map((v) => [v, SAMPLE[v] ?? v]))
        const r = renderMail(locale, tpl.id, vars)
        expect(r.subject).not.toMatch(/\{\w+\}/)
        expect(r.body).not.toMatch(/\{\w+\}/)
        expect(checkCopy(`${r.subject}\n${r.body}`).map((x) => x.rule)).toEqual([])
      })
    }
  }
})
